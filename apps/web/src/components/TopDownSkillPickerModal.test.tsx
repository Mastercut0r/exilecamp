// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { getUiMessages } from "../i18n/messages";
import { GermanSkillTextsContext } from "./GameText";
import { TopDownSkillPickerModal } from "./TopDownSkillPickerModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

function renderPicker(props: {
  readonly existingSkillIds?: ReadonlySet<string>;
  readonly focusTags: readonly string[];
  readonly currentSkillId?: string;
  readonly mode?: "add" | "replace";
}) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <TopDownSkillPickerModal
        mode={props.mode ?? "add"}
        initialArchetypeId="spiritBuffs"
        currentSkillId={props.currentSkillId}
        existingSkillIds={props.existingSkillIds}
        focusTags={props.focusTags}
        skills={POE2_SKILLS}
        locale="en"
        messages={getUiMessages("en")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    ),
  );
}

function clickButtonByText(text: string) {
  const button = [...container!.querySelectorAll("button")].find((btn) =>
    btn.textContent?.includes(text),
  );
  if (!button) throw new Error(`Button containing "${text}" not found`);
  act(() => button.click());
}

it("shows the description and the weapons of a skill in German (#458)", () => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  const skill = POE2_SKILLS.find(({ id }) => id === "HollowForm")!;
  act(() =>
    root!.render(
      <GermanSkillTextsContext.Provider value={{ HollowForm: "Erzeugt flüchtige Abbilder." }}>
        <TopDownSkillPickerModal
          initialArchetypeId="all"
          focusTags={[]}
          skills={[skill]}
          locale="de"
          messages={getUiMessages("de")}
          onSelectSkill={() => {}}
          onClose={() => {}}
        />
      </GermanSkillTextsContext.Provider>,
    ),
  );
  expect(container.textContent).toContain("Erzeugt flüchtige Abbilder.");
  expect(container.textContent).toContain("Beliebige Nahkampfwaffe");
  expect(container.textContent).not.toContain("Any Melee");
});

describe("TopDownSkillPickerModal search field (#446)", () => {
  it.each(["wolf", " "])("offers one clear button for the text %j", (text) => {
    renderPicker({ focusTags: [] });
    const input = container!.querySelector<HTMLInputElement>('input[type="search"]')!;
    const findClearButtons = () =>
      [...container!.querySelectorAll("button")].filter((btn) => btn.textContent === "Clear");
    expect(findClearButtons()).toHaveLength(0);

    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(findClearButtons()).toHaveLength(1);

    act(() => findClearButtons()[0]!.click());
    expect(input.value).toBe("");
    expect(findClearButtons()).toHaveLength(0);
  });
});

describe("TopDownSkillPickerModal build-aware ranking (#448)", () => {
  it("puts Arctic Armour first, drops Matches Profile on Crossbow/Spell/Remnant mismatches, and moves In Build skills to the bottom", () => {
    renderPicker({
      focusTags: [
        "Shapeshift",
        "Physical",
        "Cold",
        "Freeze",
        "Wolf",
        "Armour",
        "Melee",
        "Energy Shield",
        "Life",
      ],
      existingSkillIds: new Set([
        "LunarAssault",
        "WolfShred",
        "WolfPounce",
        "WolfLunarBlessing",
        "HeraldOfIce",
      ]),
    });

    clickButtonByText("Spirit Reservation");
    clickButtonByText("Cold");

    const items = [...container!.querySelectorAll("ul li")];
    const titles = items.map(
      (li) => li.querySelector("span.font-semibold")?.textContent ?? "",
    );

    expect(titles[0]).toBe("Arctic Armour");
    expect(titles[titles.length - 1]).toBe("Herald of Ice");

    const shardLi = items.find((li) =>
      li.textContent?.includes("Shard Scavenger"),
    )!;
    expect(shardLi.textContent).not.toContain("Matches Profile");
    expect(shardLi.textContent).toContain("Crossbow");

    const heraldLi = items[items.length - 1]!;
    expect(heraldLi.textContent).toContain("In Build");
    expect(heraldLi.textContent).not.toContain("Matches Profile");
  });

  it("excludes the slot's current skill from weapon context when replacing the only skill", () => {
    const permafrost = POE2_SKILLS.find((s) => s.name === "Permafrost Bolts")!;
    renderPicker({
      mode: "replace",
      currentSkillId: permafrost.id,
      existingSkillIds: new Set([permafrost.id]),
      focusTags: ["Cold"],
    });

    clickButtonByText("Spirit Reservation");
    clickButtonByText("Cold");

    const items = [...container!.querySelectorAll("ul li")];
    const shardLi = items.find((li) =>
      li.textContent?.includes("Shard Scavenger"),
    )!;
    // Without another skill locking the weapon type, switching away is not penalized
    expect(shardLi.textContent).toContain("Matches Profile");
  });
});
