import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  InfoTrigger,
  SegmentedControl,
  Select,
  StatusBadge,
  TextInput,
  ToggleChip,
} from "./index";

interface AnyElementProps {
  readonly children?: ReactNode;
  readonly onClick?: () => void;
  readonly onChange?: (event: { target: { value: string } }) => void;
}

function collectElements(
  node: ReactNode,
  predicate: (el: ReactElement<AnyElementProps>) => boolean,
  acc: Array<ReactElement<AnyElementProps>> = [],
): Array<ReactElement<AnyElementProps>> {
  if (Array.isArray(node)) {
    for (const child of node) {
      collectElements(child, predicate, acc);
    }
    return acc;
  }
  if (!isValidElement(node)) {
    return acc;
  }
  const el = node as ReactElement<AnyElementProps>;
  if (predicate(el)) {
    acc.push(el);
  }
  if (el.props.children !== undefined) {
    collectElements(el.props.children, predicate, acc);
  }
  return acc;
}

describe("UI Primitives — behavior & accessibility", () => {
  it("Button defaults to type=button, respects disabled, and invokes onClick", () => {
    const html = renderToStaticMarkup(
      <Button variant="ghost" disabled>
        Cancel
      </Button>,
    );
    expect(html).toContain('type="button"');
    expect(html).toContain("disabled");

    const handleClick = vi.fn();
    const element = Button({
      variant: "primary",
      onClick: handleClick,
      children: "Socket",
    });
    const buttons = collectElements(element, (el) => el.type === "button");
    expect(buttons).toHaveLength(1);
    buttons[0]?.props.onClick?.();
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("SegmentedControl exposes group/aria-pressed semantics and only emits for enabled inactive options", () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        ariaLabel="Gem stages"
        value="II"
        onChange={() => {}}
        options={[
          { value: "I", label: "I" },
          { value: "II", label: "II" },
          { value: "III", label: "III", disabled: true },
        ]}
      />,
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Gem stages"');
    expect(html).toContain('aria-pressed="true"');

    const handleChange = vi.fn();
    const element = SegmentedControl({
      ariaLabel: "Stages",
      value: "I",
      onChange: handleChange,
      options: [
        { value: "I", label: "I" },
        { value: "II", label: "II" },
        { value: "III", label: "III", disabled: true },
      ],
    });
    const buttons = collectElements(element, (el) => el.type === "button");
    expect(buttons).toHaveLength(3);

    buttons[0]?.props.onClick?.();
    buttons[2]?.props.onClick?.();
    expect(handleChange).not.toHaveBeenCalled();

    buttons[1]?.props.onClick?.();
    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange).toHaveBeenCalledWith("II");
  });

  it("ToggleChip exposes aria-pressed and ignores clicks when disabled", () => {
    expect(
      renderToStaticMarkup(
        <ToggleChip selected onToggle={() => {}}>
          Shapeshift
        </ToggleChip>,
      ),
    ).toContain('aria-pressed="true"');

    const onToggle = vi.fn();
    const enabledEl = ToggleChip({
      selected: false,
      onToggle,
      children: "Cold",
    });
    collectElements(enabledEl, (el) => el.type === "button")[0]?.props.onClick?.();
    expect(onToggle).toHaveBeenCalledTimes(1);

    const disabledToggle = vi.fn();
    const disabledEl = ToggleChip({
      selected: false,
      disabled: true,
      onToggle: disabledToggle,
      children: "Locked",
    });
    collectElements(disabledEl, (el) => el.type === "button")[0]?.props.onClick?.();
    expect(disabledToggle).not.toHaveBeenCalled();
  });

  it("StatusBadge renders strictly non-clickable spans (never a button)", () => {
    const html = renderToStaticMarkup(
      <div>
        <StatusBadge variant="socketed">Socketed</StatusBadge>
        <StatusBadge variant="saved">Saved locally</StatusBadge>
        <StatusBadge variant="unsaved">Not saved</StatusBadge>
        <StatusBadge variant="meta" items={["Tier 1", "Schema v1"]} />
        <StatusBadge variant="spirit">60 Spirit reserved</StatusBadge>
      </div>,
    );
    expect(html).not.toContain("<button");
    expect(html).toContain("Tier 1");
    expect(html).toContain("Schema v1");
    expect(html).toContain("60 Spirit reserved");
  });

  it("InfoTrigger renders an accessible tooltip wired via aria-describedby", () => {
    const html = renderToStaticMarkup(
      <InfoTrigger
        tone="jade"
        defaultOpen
        dataTestId="trigger-more"
        tooltipTestId="popover-more"
        tooltipContent={<span>Multiplicative damage factor</span>}
      >
        +35% more Damage
      </InfoTrigger>,
    );
    expect(html).toContain('data-testid="trigger-more"');
    expect(html).toContain('data-testid="popover-more"');
    expect(html).toContain('role="tooltip"');
    expect(html).toContain("aria-describedby=");
    expect(html).toContain("Multiplicative damage factor");
  });

  it("TextInput hides the clear icon of the browser, with and without an own clear button (#446)", () => {
    for (const trailingElement of [undefined, <Button key="clear">Clear</Button>]) {
      const html = renderToStaticMarkup(
        <TextInput type="search" defaultValue="wolf" trailingElement={trailingElement} />,
      );
      expect(html).toContain("[&amp;::-webkit-search-cancel-button]:hidden");
    }
  });

  it("TextInput and Select forward onChange events", () => {
    const onInputChange = vi.fn();
    const onSelectChange = vi.fn();

    const inputEl = TextInput({ value: "", onChange: onInputChange });
    collectElements(inputEl, (el) => el.type === "input")[0]?.props.onChange?.({
      target: { value: "Brutality" },
    });
    expect(onInputChange).toHaveBeenCalledTimes(1);

    const selectEl = Select({
      value: "setup",
      onChange: onSelectChange,
      children: <option value="payoff">Payoff</option>,
    });
    collectElements(selectEl, (el) => el.type === "select")[0]?.props.onChange?.({
      target: { value: "payoff" },
    });
    expect(onSelectChange).toHaveBeenCalledTimes(1);
  });
});
