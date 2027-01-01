// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  evaluateSurvivalCoverage,
  measureExtraPointsInSteps,
  planPassiveRouteInSteps,
  setPassiveMark,
  suggestRouteHintsInSteps,
  type BuildPlan,
  type PassiveRouteHint,
} from "@poe2-planner/domain";
import { act, useMemo } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { discoverPassives, findSurvivalGap } from "../state/passive-discovery";
import { usePassiveRoute } from "../state/use-passive-route";
import { PassiveRoutePanel } from "./PassiveRoutePanel";

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    // In a single step, so that waiting for it takes the same number of tasks everywhere.
    planPassiveRouteInSteps: vi.fn(function* (
      input: Parameters<typeof planPassiveRouteInSteps>[0],
    ) {
      return original.planPassiveRoute(input);
    }),
    suggestRouteHintsInSteps: vi.fn(original.suggestRouteHintsInSteps),
    measureExtraPointsInSteps: vi.fn(original.measureExtraPointsInSteps),
  };
});

// Armour is the only defensive goal, so it stays open until one of these is marked.
const BUILD: BuildPlan = {
  ...REFERENCE_WOLF_BUILD,
  focusTags: ["Wolf", "Physical", "Cold", "Armour"],
};
const tree = buildPassiveTreeIndex(POE2_TREE);
const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS };
const discovery = discoverPassives(tree, BUILD, catalog);
const discoveryByTags = new Map([[BUILD.focusTags.join(","), discovery]]);
function discoverForTags(focusTags: readonly string[]) {
  const key = focusTags.join(",");
  let cached = discoveryByTags.get(key);
  if (!cached) {
    cached = discoverPassives(tree, { ...BUILD, focusTags }, catalog);
    discoveryByTags.set(key, cached);
  }
  return cached;
}
const armour = discovery.survivalNodeIds.filter((nodeId) => {
  const fit = discovery.survival.get(nodeId)!;
  return (
    fit.matchedGoals.includes("Armour") &&
    fit.conflictsWithGoals.length === 0 &&
    !tree.getNodeById(nodeId)!.anointOnly
  );
});
const [FIRST, CHEAPEST, HINTED] = armour as [number, number, number];
const offense = discovery.groups
  .flatMap((group) => group.nodeIds)
  .filter((nodeId) => !discovery.survival.get(nodeId)?.matchedGoals.length);

function withMarks(nodeIds: readonly number[], base = BUILD): BuildPlan {
  return nodeIds.reduce<BuildPlan>(
    (plan, nodeId) => setPassiveMark(plan, nodeId, "nice"),
    base,
  );
}
const hintFor = (nodeId: number, extraPoints = 2): PassiveRouteHint => ({
  kind: "cheapAddition",
  nodeId,
  extraPoints,
  forGoal: "Armour",
});

const SKILL_NAMES: ReadonlyMap<string, string> = new Map();
const nothingOnScreen = () => undefined;
const noop = () => {};

/** The route section of the planner without its many cards, which would only slow this down. */
function RouteSection({ build }: { readonly build: BuildPlan }) {
  const { focusTags } = build;
  const marks = build.passivePlan!.marks;
  const shown = useMemo(() => discoverForTags(focusTags), [focusTags]);
  const { coverage, gap } = useMemo(() => {
    const marked = marks.map((mark) => mark.nodeId);
    const result = evaluateSurvivalCoverage(
      marked,
      shown.survival,
      focusTags,
      shown.fits,
    );
    return {
      coverage: result,
      gap: findSurvivalGap(result, shown, tree, marked),
    };
  }, [marks, shown, focusTags]);
  const routeView = usePassiveRoute(
    tree,
    build,
    shown,
    coverage,
    gap?.candidateNodeIds ?? [],
    nothingOnScreen,
  );
  return (
    <PassiveRoutePanel
      {...{ build, tree, coverage, gap, routeView }}
      discovery={shown}
      damageGains={undefined}
      skillNameBySlotId={SKILL_NAMES}
      locale="de"
      onMark={noop}
      onPointLimit={noop}
      onReset={noop}
      onGoToProfile={noop}
    />
  );
}

let host: HTMLElement;
let root: Root;
/** Order in which the calculations finished. */
let order: string[];
/** Every suggestion that was ever on the page: a node ID, "–" for a line without one. */
let seen: string[];
/** Every text the line with the suggestion ever had. */
let texts: string[];
let hints: readonly PassiveRouteHint[];
let observer: MutationObserver;

const readSuggestion = () => {
  const gap = host.querySelector('[data-testid="passive-route-gap"]');
  if (!gap) return "no gap";
  const action = gap.querySelector<HTMLElement>(
    '[data-testid^="passive-hint-action-"]',
  );
  return action?.dataset.testid!.replace("passive-hint-action-", "") ?? "–";
};
const readText = () =>
  host.querySelector('[data-testid="passive-route-suggestion"]')?.textContent ??
  "";
const record = () => {
  const suggestion = readSuggestion();
  if (seen.at(-1) !== suggestion) seen.push(suggestion);
  const text = readText();
  if (texts.at(-1) !== text) texts.push(text);
};

async function show(build: BuildPlan) {
  await act(async () => root.render(<RouteSection build={build} />));
}
/** Runs all calculations, one task at a time. */
async function settle() {
  for (let quiet = 0; quiet < 4; ) {
    const before = order.length;
    await act(() => new Promise((done) => setTimeout(done, 2)));
    quiet = order.length === before ? quiet + 1 : 0;
  }
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  order = [];
  seen = [];
  texts = [];
  hints = [];
  vi.mocked(measureExtraPointsInSteps).mockImplementation(function* ({ nodeIds }) {
    order.push("points");
    return new Map(
      nodeIds.map((nodeId) => [nodeId, nodeId === CHEAPEST ? 3 : 9]),
    );
  });
  vi.mocked(suggestRouteHintsInSteps).mockImplementation(function* () {
    order.push("hints");
    return hints;
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  observer = new MutationObserver(record);
  observer.observe(host, { childList: true, subtree: true, attributes: true });
});
afterEach(async () => {
  observer.disconnect();
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// No card is on screen. Small lists measure all points first, long ones the hints.
describe.each([
  { firstTask: "points", count: 2 },
  { firstTask: "hints", count: 10 },
])("suggestion for an open goal, $firstTask first", ({ firstTask, count }) => {
  const before = withMarks(offense.slice(0, count));
  const after = withMarks([offense[count]!], before);

  it("appears once, with the final result", async () => {
    hints = [hintFor(HINTED)];
    await show(before);
    await settle();
    expect(order[0]).toBe(firstTask);
    expect(seen.filter((entry) => entry !== "no gap")).toEqual([
      "–",
      String(HINTED),
    ]);
  });

  it("falls back to the cheapest candidate when no hint fits", async () => {
    await show(before);
    await settle();
    expect(seen.filter((entry) => entry !== "no gap")).toEqual([
      "–",
      String(CHEAPEST),
    ]);
  });

  it("changes once from the last to the new suggestion", async () => {
    await show(before);
    await settle();
    seen = [];
    order = [];
    hints = [hintFor(HINTED)];
    await show(after);
    await settle();
    expect(order[0]).toBe(firstTask);
    expect(seen).toEqual([String(CHEAPEST), String(HINTED)]);
  });
});

describe("last suggestion while calculating", () => {
  const before = withMarks(offense.slice(0, 2));

  it("is dropped once it is marked, and never comes back", async () => {
    // Marked but too little: the overall share stays low, so there is still a gap.
    const plan = withMarks(offense.slice(0, 7));
    await show(plan);
    await settle();
    expect(readSuggestion()).toBe(String(CHEAPEST));
    seen = [];
    await show(withMarks([CHEAPEST], plan));
    await settle();
    expect(seen).toEqual(["–", String(FIRST)]);
  });

  it("is dropped when the open goal changes", async () => {
    await show(before);
    await settle();
    seen = [];
    await show({ ...before, focusTags: ["Wolf", "Evasion"] });
    await settle();
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe("–");
    expect(seen[1]).not.toBe("–");
  });

  it("survives quick changes in a row and is replaced once", async () => {
    await show(before);
    await settle();
    seen = [];
    hints = [hintFor(HINTED)];
    for (let i = 3; i < 6; i += 1) await show(withMarks(offense.slice(0, i)));
    await settle();
    expect(seen).toEqual([String(CHEAPEST), String(HINTED)]);
  });

  it("does not show outdated points", async () => {
    hints = [hintFor(HINTED, 2)];
    await show(before);
    await settle();
    texts = [];
    hints = [hintFor(HINTED, 4)];
    await show(withMarks(offense.slice(0, 3)));
    await settle();
    expect(texts).toHaveLength(2);
    expect(texts[0]).not.toContain("Punkte)");
    expect(texts[1]).toContain("+4 Punkte)");
  });

  it("does not disappear when the route fails and recovers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    hints = [hintFor(HINTED)];
    await show(before);
    await settle();
    seen = [];
    texts = [];
    vi.mocked(planPassiveRouteInSteps).mockImplementationOnce(function* () {
      throw new Error("broken");
    });
    await show(withMarks(offense.slice(0, 3)));
    await settle();
    // Points of the outdated route are gone.
    expect(texts.at(-1)).not.toContain("Punkte)");
    await show(withMarks(offense.slice(0, 4)));
    await settle();
    expect(seen).toEqual([String(HINTED), String(FIRST), String(HINTED)]);
  });
});

describe("hints calculated in several steps", () => {
  // Every step takes longer than a time slice, so each one runs in a task of its own.
  const slowly = (steps: number, result: readonly PassiveRouteHint[]) =>
    function* () {
      for (let i = 1; i <= steps; i += 1) {
        const end = performance.now() + 12;
        while (performance.now() < end);
        order.push(`step ${i}`);
        yield;
      }
      order.push("hints");
      return result;
    };
  const plan = withMarks(offense.slice(0, 10));

  it("keep the last hints until the new ones are complete", async () => {
    hints = [hintFor(HINTED)];
    await show(plan);
    await settle();
    seen = [];
    order = [];
    vi.mocked(suggestRouteHintsInSteps).mockImplementation(
      slowly(3, [hintFor(FIRST)]),
    );
    await show(withMarks([offense[10]!], plan));
    for (let i = 0; !order.includes("step 2"); i += 1) {
      if (i === 200) throw new Error("The calculation does not start.");
      await act(() => new Promise((done) => setTimeout(done, 1)));
    }
    if (!order.includes("hints")) expect(readSuggestion()).toBe(String(HINTED));
    await settle();
    expect(order.slice(0, 4)).toEqual(["step 1", "step 2", "step 3", "hints"]);
    expect(seen).toEqual([String(HINTED), String(FIRST)]);
  });

  it("never continue or show up once they are outdated", async () => {
    await show(plan);
    await settle();
    seen = [];
    order = [];
    vi.mocked(suggestRouteHintsInSteps)
      .mockImplementationOnce(slowly(50, [hintFor(FIRST)]))
      .mockImplementationOnce(slowly(2, [hintFor(HINTED)]));
    await show(withMarks([offense[10]!], plan));
    for (let i = 0; !order.includes("step 3"); i += 1) {
      if (i === 200) throw new Error("The calculation does not start.");
      await act(() => new Promise((done) => setTimeout(done, 1)));
    }
    order = [];
    await show(withMarks([offense[11]!], plan));
    await settle();
    expect(order.slice(0, 3)).toEqual(["step 1", "step 2", "hints"]);
    expect(order.filter((entry) => entry === "hints")).toHaveLength(1);
    expect(seen).not.toContain(String(FIRST));
    expect(readSuggestion()).toBe(String(HINTED));
  });
});

describe("route and points calculated in several steps", () => {
  // Every step takes longer than a time slice, so each one runs in a task of its own.
  const pause = () => {
    const end = performance.now() + 12;
    while (performance.now() < end);
  };
  const plan = withMarks(offense.slice(0, 2));
  const waitFor = async (entry: string) => {
    for (let i = 0; !order.includes(entry); i += 1) {
      if (i === 200) throw new Error("The calculation does not start.");
      await act(() => new Promise((done) => setTimeout(done, 1)));
    }
  };

  it("an outdated route never continues or shows up", async () => {
    const { planPassiveRoute: calculate } = await vi.importActual<
      typeof import("@poe2-planner/domain")
    >("@poe2-planner/domain");
    const plannedFor: number[] = [];
    vi.mocked(planPassiveRouteInSteps).mockImplementation(function* (input) {
      const { length } = input.buildPlan.passivePlan!.marks;
      for (let i = 1; i <= 6; i += 1) {
        pause();
        order.push(`route ${length} step ${i}`);
        yield;
      }
      plannedFor.push(length);
      return calculate(input);
    });
    await show(plan);
    await waitFor("route 2 step 2");
    await show(withMarks(offense.slice(0, 3)));
    order = [];
    await settle();
    expect(plannedFor).toEqual([3]);
    expect(order.slice(0, 2)).toEqual(["route 3 step 1", "route 3 step 2"]);
    expect(order.some((entry) => entry.startsWith("route 2"))).toBe(false);
  });

  it("outdated points never continue or show up", async () => {
    vi.mocked(measureExtraPointsInSteps).mockImplementation(function* ({
      nodeIds,
      route,
    }) {
      const count = route.steps.length;
      for (let i = 1; i <= 6; i += 1) {
        pause();
        order.push(`points ${count} step ${i}`);
        yield;
      }
      order.push(`points ${count}`);
      return new Map(nodeIds.map((nodeId) => [nodeId, count]));
    });
    await show(plan);
    await waitFor("points 2 step 2");
    await show(withMarks(offense.slice(0, 3)));
    order = [];
    await settle();
    expect(order.some((entry) => entry.startsWith("points 2"))).toBe(false);
    expect(order.filter((entry) => entry === "points 3")).toHaveLength(1);
    expect(texts.join()).not.toContain("+2 Punkte");
    expect(readText()).toContain("+3 Punkte");
  });
});

describe("calculation without a usable result", () => {
  const plan = withMarks(offense.slice(0, 2));
  it("says so when nothing can be suggested", async () => {
    vi.mocked(measureExtraPointsInSteps).mockImplementation(function* () {
      return new Map();
    });
    await show(plan);
    await settle();
    expect(texts.filter(Boolean)).toEqual([
      "Passendes Notable wird gesucht …",
      "Im Moment gibt es keinen passenden Vorschlag.",
    ]);
  });
  it.each([
    { name: "hints", expected: CHEAPEST },
    { name: "points", expected: FIRST },
    { name: "route", expected: FIRST },
  ])("still ends with a suggestion when the $name fail", async ({ name, expected }) => {
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    // Fails while calculating, like the real ones, not when it is set up.
    const fail = function* (): Generator<void, never> {
      throw new Error("broken");
    };
    if (name === "hints") {
      vi.mocked(suggestRouteHintsInSteps).mockImplementation(fail);
    }
    if (name === "points") vi.mocked(measureExtraPointsInSteps).mockImplementation(fail);
    if (name === "route") {
      // Without any route there is no balance section, so only a later one can fail here.
      hints = [hintFor(HINTED)];
      await show(plan);
      await settle();
      vi.mocked(planPassiveRouteInSteps).mockImplementationOnce(fail);
    }
    await show(withMarks(offense.slice(0, 3)));
    await settle();
    expect(readSuggestion()).toBe(String(expected));
    expect(report).toHaveBeenCalledOnce();
  });
});
