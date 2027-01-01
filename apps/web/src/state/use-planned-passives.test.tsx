// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  setAscendancyPick,
  setPassiveMark,
  setPassivePointLimit,
  type BuildPlan,
  type PlannedPassiveBonuses,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { usePlannedPassives } from "./use-planned-passives";

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = vi.fn(() => Promise.resolve(tree));
const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS };
const idOf = (name: string) => POE2_TREE.nodes.find((node) => node.name === name)!.id;
const FROZEN_CLAW = idOf("Frozen Claw");
const withClaw = setPassiveMark(REFERENCE_WOLF_BUILD, FROZEN_CLAW, "must");

let host: HTMLElement;
let root: Root;
let result: PlannedPassiveBonuses | undefined;
/** Results of all renders since the start of the test. */
let results: (PlannedPassiveBonuses | undefined)[];
let taskCount: number;
let openTasks: number;

function Harness({ build, isNeeded }: { readonly build: BuildPlan; readonly isNeeded: boolean }) {
  result = usePlannedPassives(build, catalog, isNeeded, loadTree);
  results.push(result);
  return null;
}
async function render(build: BuildPlan, isNeeded = true) {
  await act(async () => root.render(<Harness build={build} isNeeded={isNeeded} />));
  await act(async () => {
    do await new Promise((done) => setTimeout(done, 1));
    while (openTasks > 0);
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  loadTree.mockClear();
  results = [];
  taskCount = 0;
  openTasks = 0;
  vi.stubGlobal("scheduler", {
    postTask: (task: () => unknown, { signal }: { signal: AbortSignal }) => {
      taskCount++;
      openTasks++;
      return new Promise<void>((resolve) =>
        setTimeout(async () => {
          if (!signal.aborted) await task();
          openTasks--;
          resolve();
        }),
      );
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("usePlannedPassives (#287)", () => {
  it("loads the tree only for must-have notables that matter, and only when needed", async () => {
    await render(REFERENCE_WOLF_BUILD);
    await render(setPassiveMark(REFERENCE_WOLF_BUILD, FROZEN_CLAW, "nice"));
    await render(setPassiveMark(REFERENCE_WOLF_BUILD, idOf("Swift Claw"), "must"));
    await render(withClaw, false);
    expect(loadTree).not.toHaveBeenCalled();
    expect(result).toBeUndefined();

    await render(withClaw);
    expect(loadTree).toHaveBeenCalledOnce();
    expect(result?.gains).toMatchObject([{ percent: 8, gainedType: "Cold" }]);
  });

  it("loads the tree for allocated notables that matter, without any mark (#366)", async () => {
    const withTree = (name: string): BuildPlan => ({
      ...REFERENCE_WOLF_BUILD,
      meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds: [idOf(name)] },
    });
    await render(withTree("Swift Claw"));
    expect(loadTree).not.toHaveBeenCalled();
    await render(withTree("Frozen Claw"));
    expect(result?.gains).toMatchObject([{ percent: 8, gainedType: "Cold" }]);
  });

  it("also loads the tree for uptime and for states of enemies (#288)", async () => {
    await render(setPassiveMark(REFERENCE_WOLF_BUILD, idOf("Temporal Mastery"), "must"));
    expect(result?.uptime).toMatchObject([{ kind: "cooldownRecovery", percent: 16 }]);
    await render(setPassiveMark(REFERENCE_WOLF_BUILD, idOf("Perpetual Freeze"), "must"));
    expect(result?.mechanicUses[0]?.notable.en).toBe("Perpetual Freeze");
  });

  it("loads the tree for planned ascendancy nodes, not for the ascendancy alone (#322)", async () => {
    expect(REFERENCE_WOLF_BUILD.meta.ascendancyName).toBe("Shaman");
    await render(REFERENCE_WOLF_BUILD);
    expect(loadTree).not.toHaveBeenCalled();

    const planned = setAscendancyPick(REFERENCE_WOLF_BUILD, idOf("Turning of the Seasons"));
    await render(planned);
    expect(result?.gains).toMatchObject([
      { percent: 10, ascendancyNode: { en: "Turning of the Seasons" } },
    ]);
    const { ascendancyName: _none, ...meta } = planned.meta;
    await render({ ...planned, meta });
    expect(result).toBeUndefined();
  });

  it("keeps an equal result and follows the point limit", async () => {
    await render(withClaw);
    const first = result;
    await render({ ...withClaw, focusTags: [...withClaw.focusTags] });
    expect(result).toBe(first);

    await render(setPassivePointLimit(withClaw, 1));
    expect(result?.gains).toEqual([]);
    await render(setPassiveMark(withClaw, FROZEN_CLAW, null));
    expect(result).toBeUndefined();
  });

  it("calculates in several tasks and keeps the last result meanwhile (#423)", async () => {
    await render(withClaw);
    expect(taskCount).toBeGreaterThan(2);
    const first = result;
    results = [];
    await render(setPassiveMark(withClaw, idOf("Temporal Mastery"), "must"));
    expect(result?.uptime).toHaveLength(1);
    // Never a state without bonuses in between.
    expect(new Set(results)).toEqual(new Set([first, result]));
  });

  it("never shows the result of another build (#423)", async () => {
    const other = {
      ...setPassiveMark(REFERENCE_WOLF_BUILD, idOf("Temporal Mastery"), "must"),
      id: "other",
    };
    await render(withClaw);
    results = [];
    await render(other);
    expect(results[0]).toBeUndefined();
    expect(results.every((entry) => !entry || entry.gains.length === 0)).toBe(true);
    expect(result?.uptime).toHaveLength(1);

    // Switch while the calculation is still running.
    await act(async () =>
      root.render(<Harness build={setPassivePointLimit(other, 1)} isNeeded />),
    );
    results = [];
    await render(withClaw);
    expect(results.every((entry) => !entry || entry.uptime.length === 0)).toBe(true);
    expect(result?.gains).toHaveLength(1);
  });

  it("rates without the tree when it cannot be loaded", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await render(withClaw);
    expect(result).toBeDefined();
    loadTree.mockRejectedValueOnce(new Error("offline"));
    await render(setPassivePointLimit(withClaw, 200));
    expect(result).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
