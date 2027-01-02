// @vitest-environment jsdom
import { createEmptyBuildPlan, type SupportedLocale } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

const TESTED_FAMILIES = new Set([
  "Cold Attunement",
  "Mastery",
  "Prolonged Duration",
  "Elemental Penetration",
  "Armour Explosion",
]);
const TESTED_SUPPORTS = POE2_SUPPORTS.filter(({ gemFamily }) =>
  TESTED_FAMILIES.has(gemFamily),
);

function renderWorkbench(
  skillId: string,
  locale: SupportedLocale,
  onUpdateSlotSupports: () => void = () => {},
) {
  const skill = POE2_SKILLS.find((entry) => entry.id === skillId)!;
  const build = createEmptyBuildPlan({
    id: "build",
    name: "Wolf",
    className: "Druid",
    skillSlots: [{ id: "slot", role: "utility", skillId, variants: [] }],
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={skill}
        skills={POE2_SKILLS}
        supports={TESTED_SUPPORTS}
        locale={locale}
        messages={getUiMessages(locale)}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={onUpdateSlotSupports}
      />,
    ),
  );
}

function search(query: string) {
  const input = container!.querySelector<HTMLInputElement>('input[type="search"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      input,
      query,
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function card(family: string) {
  return container!.querySelector<HTMLElement>(`[data-support-family="${family}"]`)!;
}

function scopeText(family: string) {
  return card(family).querySelector("[data-support-target-scope]")?.textContent;
}

describe("supports through secondary skills in the workbench (#230)", () => {
  it("names the affected skill on every Lunar Blessing card and sockets the support", () => {
    const onUpdate = vi.fn();
    renderWorkbench("WolfLunarBlessing", "de", onUpdate);

    search("Kälte-Einstimmung");
    expect(scopeText("Cold Attunement")).toContain(
      "Wirkt nur auf Mondstrahl, nicht auf Mondsegen selbst",
    );
    const button = [...card("Cold Attunement").querySelectorAll("button")].find(
      (entry) => entry.textContent?.includes(getUiMessages("de").supportExplorer.socketButton),
    )!;
    act(() => button.click());
    expect(JSON.stringify(onUpdate.mock.calls)).toContain("AddedColdDamageSupport");

    search("Kältebeherrschung");
    expect(scopeText("Mastery")).toContain("Wirkt auf Mondsegen und Mondstrahl");
    search("Verlängerte Dauer");
    expect(scopeText("Prolonged Duration")).toContain("Wirkt nur auf Mondsegen selbst");
  });

  it("uses a generic label when the secondary skill shares the gem's name", () => {
    renderWorkbench("FireTrap", "en");
    search("Elemental Penetration");
    expect(scopeText("Elemental Penetration")).toContain(
      "Only affects this gem's additional skill, not Fire Trap itself",
    );
  });

  it("shows no notice for skills without secondary skills", () => {
    renderWorkbench("LunarAssault", "en");
    search("Cold Attunement");
    expect(card("Cold Attunement")).not.toBeNull();
    expect(scopeText("Cold Attunement")).toBeUndefined();
  });

  it("shows the unproven self-trigger warning for Armour Explosion on Lunar Blessing's Moonbeam (#447)", () => {
    renderWorkbench("WolfLunarBlessing", "de");
    search("Rüstungsexplosion");
    expect(scopeText("Armour Explosion")).toContain(
      "Wirkt nur auf Mondstrahl, nicht auf Mondsegen selbst",
    );
    const reasonText = card("Armour Explosion").querySelector(
      '[data-testid="support-ranking-reason"]',
    )?.textContent;
    expect(reasonText).toContain("Mondstrahl");
    expect(reasonText).toContain("Rüstung selbst vollständig brechen");
  });
});
