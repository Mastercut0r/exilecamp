// @vitest-environment jsdom
import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { BUILDS_STORAGE_KEY } from "./storage/build-storage";

const loadPassiveTree = vi.hoisted(() => vi.fn(() => new Promise<never>(() => {})));
vi.mock("./state/passive-tree-loader", () => ({ loadPassiveTree }));

/** Bestial Rage: "Gain 1 Rage on Melee Hit". */
const BESTIAL_RAGE = 10873;
const LUNAR_BLESSING = "WolfLunarBlessing";
const LUNAR_ASSAULT = "LunarAssault";

let host: HTMLElement;
let root: Root;

async function start(skillIds: readonly string[], nodeIds: number[], tab: string) {
  const plan = createEmptyBuildPlan({
    id: "b-406",
    name: "Rage",
    className: "Druid",
    skillSlots: skillIds.map((skillId) => ({
      id: `slot-${skillId}`,
      role: skillId === LUNAR_BLESSING ? "utility" : "clear",
      skillId,
      variants: [],
    })),
  });
  const build = { ...plan, meta: { ...plan.meta, importedNodeIds: nodeIds } };
  localStorage.setItem(
    BUILDS_STORAGE_KEY,
    JSON.stringify({ schemaVersion: 1, activeBuildId: build.id, builds: [build] }),
  );
  localStorage.setItem("poe2-planner:locale:v1", "de");
  window.location.hash = tab;
  await act(async () => root.render(<App />));
}

const find = (testId: string) => host.querySelector(`[data-testid="${testId}"]`);
const open = (tab: string) =>
  act(async () => host.querySelector<HTMLElement>(`#workspace-tab-${tab}`)!.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  window.location.hash = "";
  vi.unstubAllGlobals();
});

describe("Rage from an allocated passive (#406)", () => {
  it("covers the need in header, combo loop, board and Support Lab, without the whole tree", async () => {
    await start([LUNAR_BLESSING, LUNAR_ASSAULT], [BESTIAL_RAGE], "#combos");

    expect(find("workspace-pulse-gaps")).toBeNull();
    expect(find("workspace-pulse-healthy")).not.toBeNull();
    expect(find("combo-gaps-section")).toBeNull();
    const source = find(`combo-flow-passive-Rage-${BESTIAL_RAGE}`);
    expect(source?.textContent).toContain("Bestialische Wut");
    expect(source?.textContent).toContain("Nahkampftreffer erzeugen Rausch.");
    expect(find(`combo-flow-consumer-Rage-slot-${LUNAR_BLESSING}`)).not.toBeNull();
    expect(loadPassiveTree).not.toHaveBeenCalled();

    await open("macro");
    expect(find("board-assessment")?.textContent).toContain("Bedingt 1");
    expect(find("board-assessment")?.textContent).not.toContain("Offen 1");
    expect(document.getElementById(`board-slot-slot-${LUNAR_BLESSING}`)?.textContent).toContain(
      "← Bestialische Wut",
    );

    await open("supports");
    expect(host.textContent).not.toContain("Offene Kombo-Lücken im Build:");
  });

  it.each([
    ["without the passive", [LUNAR_BLESSING, LUNAR_ASSAULT], []],
    ["without its trigger", [LUNAR_BLESSING], [BESTIAL_RAGE]],
  ])("stays an open gap %s", async (_, skillIds, nodeIds) => {
    await start(skillIds, nodeIds, "#combos");

    expect(find("workspace-pulse-gaps")?.textContent).toContain("1");
    expect(find("combo-gap-card-Rage")).not.toBeNull();
    expect(find("combo-flow-section")).toBeNull();

    await open("macro");
    expect(find("board-assessment")?.textContent).toContain("Offen 1");
  });
});
