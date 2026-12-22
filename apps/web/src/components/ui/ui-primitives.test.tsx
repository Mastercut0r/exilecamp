import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  Callout,
  InfoTrigger,
  SectionPanel,
  SegmentedControl,
  Select,
  StatusBadge,
  SurfaceCard,
  TextInput,
  ToggleChip,
} from "./index";
import { UiKitShowcase } from "./UiKitShowcase";

interface AnyElementProps {
  readonly children?: ReactNode;
  readonly onClick?: () => void;
  readonly onChange?: (event: { target: { value: string } }) => void;
  readonly "data-option-value"?: string;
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

describe("UI Primitives — Wraeclast Brass & Smoked Umber", () => {
  describe("Button", () => {
    it("renders all variants, sizes, and disabled state without oval pills", () => {
      const html = renderToStaticMarkup(
        <div>
          <Button variant="primary" size="md">
            Optimize
          </Button>
          <Button variant="secondary" size="sm">
            Compare
          </Button>
          <Button variant="danger" size="md">
            Remove
          </Button>
          <Button variant="ghost" size="sm" fullWidth disabled>
            Cancel
          </Button>
        </div>,
      );

      expect(html).toContain('data-ui="button"');
      expect(html).toContain('data-variant="primary"');
      expect(html).toContain("ui-btn-primary");
      expect(html).toContain("ui-btn-secondary");
      expect(html).toContain("ui-btn-danger");
      expect(html).toContain("ui-btn-ghost");
      expect(html).toContain("active:translate-y-px");
      expect(html).toContain('type="button"');
      expect(html).toContain("w-full");
      expect(html).toContain("disabled");
      expect(html).not.toContain("rounded-full");
    });

    it("invokes onClick handler", () => {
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
  });

  describe("SegmentedControl", () => {
    it("renders group semantics, active aria-pressed, roman display font, and jade status dot", () => {
      const html = renderToStaticMarkup(
        <SegmentedControl
          ariaLabel="Gem stages"
          roman
          value="II"
          onChange={() => {}}
          options={[
            { value: "I", label: "I" },
            { value: "II", label: "II", indicator: "jade" },
            { value: "III", label: "III", disabled: true },
          ]}
        />,
      );

      expect(html).toContain('role="group"');
      expect(html).toContain('aria-label="Gem stages"');
      expect(html).toContain("ui-segmented-track");
      expect(html).toContain("font-display");
      expect(html).toContain('data-option-value="II"');
      expect(html).toContain('aria-pressed="true"');
      expect(html).toContain('data-indicator="jade"');
      expect(html).toContain("bg-accent-jade");
    });

    it("triggers onChange only when clicking an enabled inactive option", () => {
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

      // Clicking already active option "I" does nothing
      buttons[0]?.props.onClick?.();
      expect(handleChange).not.toHaveBeenCalled();

      // Clicking disabled option "III" does nothing
      buttons[2]?.props.onClick?.();
      expect(handleChange).not.toHaveBeenCalled();

      // Clicking inactive enabled option "II" emits "II"
      buttons[1]?.props.onClick?.();
      expect(handleChange).toHaveBeenCalledTimes(1);
      expect(handleChange).toHaveBeenCalledWith("II");
    });
  });

  describe("ToggleChip", () => {
    it("renders checkbox square with checkmark when selected and optional count", () => {
      const selectedHtml = renderToStaticMarkup(
        <ToggleChip selected count={14} onToggle={() => {}}>
          Shapeshift
        </ToggleChip>,
      );
      const unselectedHtml = renderToStaticMarkup(
        <ToggleChip selected={false} onToggle={() => {}}>
          Cold
        </ToggleChip>,
      );

      expect(selectedHtml).toContain('aria-pressed="true"');
      expect(selectedHtml).toContain("ui-toggle-chip");
      expect(selectedHtml).toContain("<svg");
      expect(selectedHtml).toContain("14");
      expect(selectedHtml).not.toContain("rounded-full");

      expect(unselectedHtml).toContain('aria-pressed="false"');
      expect(unselectedHtml).not.toContain("<svg");
    });

    it("calls onToggle when enabled and ignores clicks when disabled", () => {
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
  });

  describe("StatusBadge", () => {
    it("renders flat non-clickable spans for socketed, saved, meta, highlight, lineage, and spirit", () => {
      const html = renderToStaticMarkup(
        <div>
          <StatusBadge variant="socketed">Socketed</StatusBadge>
          <StatusBadge variant="saved">Saved locally</StatusBadge>
          <StatusBadge variant="meta" items={["Tier 1", "Schema v1"]} />
          <StatusBadge variant="highlight">Matches Profile</StatusBadge>
          <StatusBadge variant="lineage">Lineage</StatusBadge>
          <StatusBadge variant="spirit">60 Spirit reserved</StatusBadge>
        </div>,
      );

      expect(html).not.toContain("<button");
      expect(html).not.toContain("ui-btn");
      expect(html).toContain('data-variant="socketed"');
      expect(html).toContain('data-variant="saved"');
      expect(html).toContain('data-variant="spirit"');
      expect(html).toContain("bg-accent-jade");
      expect(html).toContain("bg-accent-frost");
      expect(html).toContain("60 Spirit reserved");
      expect(html).toContain("Tier 1");
      expect(html).toContain("·");
      expect(html).toContain("Schema v1");
      expect(html).toContain("✦");
      expect(html).toContain("Matches Profile");
      expect(html).toContain("text-accent-lineage");
    });
  });

  describe("InfoTrigger", () => {
    it("renders flat borderless 3px chips with dotted underline and cursor-help for all 5 tones", () => {
      const html = renderToStaticMarkup(
        <div>
          <InfoTrigger tone="neutral">Shapeshift</InfoTrigger>
          <InfoTrigger tone="jade">+35% more Damage</InfoTrigger>
          <InfoTrigger tone="brass">120% Mana</InfoTrigger>
          <InfoTrigger tone="crimson">-10% less Speed</InfoTrigger>
          <InfoTrigger tone="frost">Freeze</InfoTrigger>
        </div>,
      );

      expect(html).toContain("rounded-[var(--radius-chip)]");
      expect(html).toContain("border-0");
      expect(html).toContain("border-b border-dotted");
      expect(html).toContain("cursor-help");
      expect(html).not.toContain("rounded-full");
      expect(html).toContain('data-tone="neutral"');
      expect(html).toContain('data-tone="jade"');
      expect(html).toContain('data-tone="brass"');
      expect(html).toContain('data-tone="crimson"');
      expect(html).toContain('data-tone="frost"');
    });

    it("renders accessible popover with elevated brass frame when tooltipContent is provided", () => {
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
      expect(html).toContain("!bg-surface-elevated");
      expect(html).toContain("Multiplicative damage factor");
    });
  });

  describe("Callout", () => {
    it("renders left-accented borderless callouts across all 4 tones", () => {
      const html = renderToStaticMarkup(
        <div>
          <Callout tone="brass" title="Playstyle & Feel Note">
            Heavy swing cadence.
          </Callout>
          <Callout tone="crimson" title="Trade-offs" role="note">
            Higher mana cost.
          </Callout>
          <Callout tone="frost" title="Used in other slot">
            Active on Setup.
          </Callout>
          <Callout tone="jade" title="Closes Gap">
            Adds Armour Break.
          </Callout>
        </div>,
      );

      expect(html).toContain("border-0 border-l-2");
      expect(html).toContain("rounded-l-none");
      expect(html).toContain("border-l-accent-brass");
      expect(html).toContain("border-l-accent-crimson");
      expect(html).toContain("border-l-accent-frost");
      expect(html).toContain("border-l-accent-jade");
      expect(html).toContain("font-display");
      expect(html).toContain('role="note"');
    });
  });

  describe("SurfaceCard & SectionPanel", () => {
    it("renders SurfaceCard variants (default, socketed, empty) with 8px card radius", () => {
      const html = renderToStaticMarkup(
        <div>
          <SurfaceCard variant="default" as="article">
            Default
          </SurfaceCard>
          <SurfaceCard variant="socketed" padding="sm">
            Socketed
          </SurfaceCard>
          <SurfaceCard variant="empty">Empty Slot</SurfaceCard>
        </div>,
      );

      expect(html).toContain("<article");
      expect(html).toContain("rounded-[var(--radius-card)]");
      expect(html).toContain('data-variant="default"');
      expect(html).toContain("ui-card-socketed");
      expect(html).toContain("border-dashed");
    });

    it("renders SectionPanel with optional Smoked-Bronze header bar and display title", () => {
      const withHeader = renderToStaticMarkup(
        <SectionPanel
          title="Macro Role Board"
          subtitle="Plan all 5 roles"
          headerMeta={<StatusBadge variant="meta" items={["5 slots"]} />}
          headerAction={<Button size="sm">Add Slot</Button>}
        >
          Board content
        </SectionPanel>,
      );

      expect(withHeader).toContain("ui-panel-header");
      expect(withHeader).toContain("font-display");
      expect(withHeader).toContain("Macro Role Board");
      expect(withHeader).toContain("Plan all 5 roles");
      expect(withHeader).toContain("5 slots");
      expect(withHeader).toContain("Add Slot");

      const withoutHeader = renderToStaticMarkup(
        <SectionPanel>Plain panel content</SectionPanel>,
      );
      expect(withoutHeader).not.toContain("ui-panel-header");
      expect(withoutHeader).toContain("Plain panel content");
    });
  });

  describe("Select & TextInput", () => {
    it("renders recessed obsidian inputs and forwards change events", () => {
      const onInputChange = vi.fn();
      const onSelectChange = vi.fn();

      const inputHtml = renderToStaticMarkup(
        <TextInput
          aria-label="Search"
          placeholder="Filter..."
          size="sm"
          leadingIcon={<span>Q</span>}
          trailingElement={<span>X</span>}
          defaultValue="Heavy"
        />,
      );
      expect(inputHtml).toContain("ui-inset-field");
      expect(inputHtml).toContain('placeholder="Filter..."');
      expect(inputHtml).toContain("pl-8");
      expect(inputHtml).toContain("pr-8");

      const selectHtml = renderToStaticMarkup(
        <Select aria-label="Role" size="md" fullWidth defaultValue="payoff">
          <option value="setup">Setup</option>
          <option value="payoff">Payoff</option>
        </Select>,
      );
      expect(selectHtml).toContain("ui-inset-field");
      expect(selectHtml).toContain("appearance-none");
      expect(selectHtml).toContain("Payoff");

      const inputEl = TextInput({
        value: "",
        onChange: onInputChange,
      });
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

  describe("UiKitShowcase (dev-only route)", () => {
    it("renders all 4 affordance classes and interactive primitives cleanly", () => {
      const html = renderToStaticMarkup(<UiKitShowcase />);

      expect(html).toContain('data-testid="ui-kit-showcase"');
      expect(html).toContain("Wraeclast Brass &amp; Smoked Umber");
      expect(html).toContain("Class 1 · Action Buttons");
      expect(html).toContain("Class 2 · Controls, Toggles &amp; Inputs");
      expect(html).toContain("Class 3 · Status, Meta &amp; Callouts");
      expect(html).toContain("Class 4 · Hover / Focus / Tap Explanations");
      expect(html).toContain("Surfaces, Cards &amp; Mini-Composition");
      expect(html).toContain("Heavy Swing");
    });
  });
});
