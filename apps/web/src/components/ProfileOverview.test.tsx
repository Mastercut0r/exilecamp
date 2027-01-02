// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  getFocusTagLabel,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { App } from "../App";
import { getUiMessages } from "../i18n/messages";
import { loadPersistedBuilds, savePersistedBuilds } from "../storage/build-storage";

const empty = createEmptyBuildPlan({ id: "wolf", name: "Winter", className: "Druid" });
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;

function start(locale: SupportedLocale, build: BuildPlan = empty) {
  history.replaceState(null, "", "#profile");
  localStorage.setItem("poe2-planner:locale:v1", locale);
  savePersistedBuilds({ activeBuildId: build.id, builds: [build] });
  document.body.append(host);
  root = createRoot(host);
  flushSync(() => root.render(<App />));
}

afterEach(() => {
  root.unmount();
  host.remove();
  localStorage.clear();
});

function click(label: string) {
  const button = [...host.querySelectorAll<HTMLButtonElement>("main button")].find(
    (b) => b.dataset.optionValue === label || b.textContent === label,
  );
  expect(button, label).toBeDefined();
  flushSync(() => button!.click());
}

function shortcut(key: string) {
  flushSync(() => window.dispatchEvent(new KeyboardEvent("keydown", { key })));
}

const saved = () => loadPersistedBuilds().builds[0]!;
const panel = () => host.querySelector("main")!;

it.each(["en", "de"] as const)("allows empty and wolf-only starts and a broad idea in %s", (locale) => {
  const ui = getUiMessages(locale);
  const m = ui.profile;
  start(locale);
  const meter = () => panel().querySelector('[role="meter"]')!;
  expect(meter().getAttribute("aria-valuenow")).toBe("0");
  expect(meter().getAttribute("aria-label")).toBe(m.overview.focus);
  expect(panel().textContent).toContain(m.orientation.open);
  click(ui.navigation.supportLabEmptyCta);
  expect(location.hash).toBe("#macro");
  expect(saved().focusTags).toEqual([]);
  shortcut("1");
  click(getFocusTagLabel("Wolf", locale));
  click(ui.navigation.supportLabEmptyCta);
  expect(location.hash).toBe("#macro");
  expect(saved().focusTags).toEqual(["Wolf"]);
  shortcut("1");
  click("damage");
  click(getFocusTagLabel("Cold", locale));
  expect(panel().textContent).toContain(m.orientation.focused);
  expect(meter().getAttribute("aria-valuenow")).toBe("5");
  for (const tag of ["Physical", "Fire", "Chaos", "Lightning"]) {
    click(getFocusTagLabel(tag, locale));
  }
  expect(panel().textContent).toContain(m.orientation.overloaded);
  expect(meter().getAttribute("aria-valuenow")).toBe("2");
  expect(meter().getAttribute("aria-valuetext")).toBe(m.orientation.overloaded);
  expect(panel().textContent).not.toContain(m.overview.spread.overloaded);
  expect(panel().textContent).not.toContain(m.overview.mechanics);
  expect(panel().textContent).not.toContain(m.coach.show);
  expect(panel().querySelector('[data-testid^="ingame-keyword-trigger"]')).toBeTruthy();
  expect(saved().skillSlots).toEqual([]);
});

it("updates board evidence while retaining the complete saved loadout on return", () => {
  const build = createEmptyBuildPlan({
    id: "full",
    name: "Winter",
    className: "Druid",
    focusTags: ["Wolf", "Melee", "Custom123"],
    profilePriorities: { primaryIdentity: "Wolf" },
    skillSlots: [
      {
        id: "attack", skillId: "LunarAssault", role: "clear", activeVariantId: "b",
        variants: [
          { id: "a", name: "A", supportIds: [] },
          { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
        ],
      },
      { id: "spirit", skillId: "HeraldOfIce", role: "payoff", variants: [] },
    ],
  });
  start("en", { ...build, meta: { ...build.meta, importedNodeIds: [42] } });
  const original = saved();
  shortcut("2");
  const board = () => panel().querySelector('[data-testid="board-assessment"]')!;
  expect(board().textContent).toContain("Evidenced 2");
  shortcut("1");
  click("damage");
  click("Cold");
  click("Go to Macro Board");
  expect(board().textContent).toContain("Evidenced 3");
  shortcut("1");
  expect(panel().textContent).toContain("Clear focus");
  expect(panel().textContent).not.toContain("Mechanical plausibility");
  expect(panel().textContent).not.toContain("Lunar Assault");
  expect(saved()).toEqual({ ...original, focusTags: [...original.focusTags, "Cold"] });
});

it("keeps the same orientation with catalog conversion, slots and either active variant", () => {
  const idea = { ...empty, focusTags: ["Wolf", "Melee", "Physical", "Cold"] };
  start("en", idea);
  const orientation = () => panel().querySelector('[aria-live="polite"]')!.textContent;
  const initial = orientation();
  expect(initial).toContain("Clear focus");
  for (const activeVariantId of ["a", "b"]) {
    root.unmount();
    start("en", {
      ...idea,
      skillSlots: [{
        id: "attack",
        skillId: "LightningArrow",
        role: "clear",
        activeVariantId,
        variants: [
          { id: "a", name: "A", supportIds: [] },
          { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
        ],
      }],
    });
    expect(orientation()).toBe(initial);
    expect(panel().textContent).not.toContain("Show alternatives");
    shortcut("2");
    expect(panel().querySelector('[data-testid="board-assessment"]')?.textContent).toContain("Conflict");
  }
});
