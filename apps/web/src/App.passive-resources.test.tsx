// @vitest-environment jsdom
import { createEmptyBuildPlan, type AscendancyPick } from "@poe2-planner/domain";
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

async function start(
  skillIds: readonly string[],
  nodeIds: number[],
  tab: string,
  ascendancy?: { name: string; picks: readonly AscendancyPick[] },
) {
  const plan = createEmptyBuildPlan({
    id: "b-406",
    name: "Rage",
    className: "Druid",
    ...(ascendancy ? { ascendancyName: ascendancy.name } : {}),
    skillSlots: skillIds.map((skillId) => ({
      id: `slot-${skillId}`,
      role: skillId === LUNAR_BLESSING ? "utility" : "clear",
      skillId,
      variants: [],
    })),
  });
  const build = { ...plan, meta: { ...plan.meta, importedNodeIds: nodeIds }, ...(ascendancy ? { ascendancyPlan: { picks: ascendancy.picks } } : {}) };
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
  loadPassiveTree.mockClear();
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

describe("Charges with an allocated keystone (#440)", () => {
  const CONDUIT = 33979;
  const RESONANCE = 25520;
  const note = () => find("charge-notes")?.textContent;

  it.each([
    [CONDUIT, "CullTheWeak", "Conduit gibt deine Ladungen deinen Verbündeten."],
    [RESONANCE, "CullTheWeak", "Mit Resonance erhältst du Energie-Ladungen statt Raserei-Ladungen"],
  ])("opens the same gap everywhere and says why (%i)", async (keystone, source, reason) => {
    await start([source, "EchoingStrikes"], [keystone], "#combos");
    expect(find("workspace-pulse-gaps")).not.toBeNull();
    expect(find("combo-gap-card-FrenzyCharge")?.textContent).toContain(reason);
    await open("macro");
    expect(find("board-assessment")?.textContent).toContain("Offen 1");
    expect(note()).toContain(reason);
  });

  it("covers the need with the swapped charge", async () => {
    await start(["Boneshatter", "EchoingStrikes"], [RESONANCE], "#combos");
    expect(find("workspace-pulse-gaps")).toBeNull();
    expect(find("combo-flow-group-FrenzyCharge")?.textContent).toContain(
      "Mit Resonance erhältst du Raserei-Ladungen statt Widerstands-Ladungen.",
    );
  });
});

describe("Resources from a planned ascendancy (#441)", () => {
  it.each([
    [LUNAR_BLESSING, "Rage", "Shaman", { nodeId: 35762 }, "Quelle des Zorns", "Dein Rausch regeneriert sich von selbst.", "Erfüllt 1"],
    ["EchoingStrikes", "FrenzyCharge", "Master at Arms", { nodeId: 57008, choiceId: 25284 }, "Falscher Köder", "Du wendest einen Treffer ab", "Bedingt 1"],
  ])("covers the need of %s and names the ascendancy", async (skillId, mechanic, name, pick, source, reason, status) => {
    await start([skillId], [], "#combos", { name, picks: [pick] });
    expect(find("workspace-pulse-gaps")).toBeNull();
    const node = find(`combo-flow-passive-${mechanic}-${pick.nodeId}`)?.textContent;
    for (const text of [source, "Geplante Aszendenz", reason]) expect(node).toContain(text);
    expect(loadPassiveTree).not.toHaveBeenCalled();

    await open("macro");
    const board = find("board-assessment")?.textContent;
    expect(board).toContain(`Geplante Aszendenz · ${source}`);
    for (const label of ["Erfüllt 1", "Bedingt 1"])
      expect(board?.includes(label)).toBe(label === status);
    expect(board).not.toContain("Im importierten Baum");
    expect(board).not.toContain("Offen 1");

    await open("supports");
    expect(host.textContent).not.toContain("Offene Kombo-Lücken im Build:");
  });

  it("stays an open gap with another option", async () => {
    await start(["EchoingStrikes"], [], "#combos", {
      name: "Master at Arms",
      picks: [{ nodeId: 57008, choiceId: 14514 }],
    });
    expect(find("combo-gap-card-FrenzyCharge")).not.toBeNull();
  });
});
