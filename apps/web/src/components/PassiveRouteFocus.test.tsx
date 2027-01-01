// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  evaluateSurvivalCoverage,
  measureExtraPointsInSteps,
  planPassiveRouteInSteps,
  resetPassivePlan,
  setPassiveMark,
  suggestRouteHintsInSteps,
  type BuildPlan,
  type PassiveMark,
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

const calculation = vi.hoisted(() => ({
  broken: false,
  hints: [] as readonly unknown[],
}));

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    planPassiveRouteInSteps: vi.fn(function* (
      input: Parameters<typeof planPassiveRouteInSteps>[0],
    ) {
      if (calculation.broken) throw new Error("broken");
      return original.planPassiveRoute(input);
    }),
    // Like the real ones, never a hint for a notable that is already marked, or not yet.
    suggestRouteHintsInSteps: vi.fn(function* ({
      buildPlan,
    }: Parameters<typeof suggestRouteHintsInSteps>[0]) {
      return (calculation.hints as readonly PassiveRouteHint[]).filter(
        ({ kind, nodeId }) =>
          (kind === "saving") ===
          buildPlan.passivePlan!.marks.some((mark) => mark.nodeId === nodeId),
      );
    }),
    measureExtraPointsInSteps: vi.fn(function* ({
      nodeIds,
    }: Parameters<typeof measureExtraPointsInSteps>[0]) {
      return new Map(nodeIds.map((nodeId) => [nodeId, 7]));
    }),
  };
});

const tree = buildPassiveTreeIndex(POE2_TREE);
const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS };
const discovery = discoverPassives(tree, REFERENCE_WOLF_BUILD, catalog);
const SKILL_NAMES: ReadonlyMap<string, string> = new Map();
const NO_MARKS: readonly PassiveMark[] = [];
const nothingOnScreen = () => undefined;
const noop = () => {};
const idOf = (name: string) =>
  POE2_TREE.nodes.find((node) => node.name === name && !node.ascendancyName)!
    .id;
const [WOLF, CLAW, FROZEN, BLOOD, RAGE] = [
  "Spirit of the Wolf",
  "Swift Claw",
  "Frozen Claw",
  "Blood of the Wolf",
  "Primal Rage",
].map(idOf) as [number, number, number, number, number];
const ANOINT_ONLY = idOf("Kaom's Blessing");
const mark = (plan: BuildPlan, ...nodeIds: number[]) =>
  nodeIds.reduce((next, nodeId) => setPassiveMark(next, nodeId, "nice"), plan);
const cheap = (nodeId: number): PassiveRouteHint => ({
  kind: "cheapAddition",
  nodeId,
  extraPoints: 1,
});

let host: HTMLElement;
let root: Root;
let build: BuildPlan;

function Harness() {
  const marks = build.passivePlan?.marks ?? NO_MARKS;
  const { coverage, gap } = useMemo(() => {
    const marked = marks.map((m) => m.nodeId);
    const result = evaluateSurvivalCoverage(
      marked,
      discovery.survival,
      build.focusTags,
      discovery.fits,
      build.meta.importedNodeIds,
    );
    return {
      coverage: result,
      gap:
        marks.length > 0
          ? findSurvivalGap(result, discovery, tree, [
              ...marked,
              ...build.meta.importedNodeIds,
            ])
          : undefined,
    };
  }, [marks, build.focusTags, build.meta.importedNodeIds]);
  const routeView = usePassiveRoute(
    tree,
    build,
    discovery,
    coverage,
    gap?.candidateNodeIds ?? [],
    nothingOnScreen,
  );
  return (
    <PassiveRoutePanel
      build={build}
      tree={tree}
      discovery={discovery}
      coverage={coverage}
      gap={gap}
      routeView={routeView}
      damageGains={undefined}
      skillNameBySlotId={SKILL_NAMES}
      locale="de"
      onMark={(nodeId, priority) => {
        build = setPassiveMark(build, nodeId, priority);
        root.render(<Harness />);
      }}
      onPointLimit={noop}
      onReset={() => {
        build = resetPassivePlan(build);
        root.render(<Harness />);
      }}
      onGoToProfile={noop}
    />
  );
}

/**
 * Runs the pending calculation to its end. Each of its steps is a timer that schedules the next.
 * The timers are fake, so no step runs before this call, however slow the computer is.
 */
async function settle() {
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  for (let step = 0; vi.getTimerCount() > 0; step += 1) {
    if (step === 20) throw new Error("The calculation does not end.");
    await act(async () => vi.runOnlyPendingTimers());
  }
}
async function render(plan: BuildPlan) {
  build = plan;
  await act(async () => root.render(<Harness />));
  await settle();
}
const find = (testId: string) =>
  host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const openList = () => {
  (find("passive-route-list") as HTMLDetailsElement).open = true;
};
/** Like the keyboard: the button has the focus. Does not wait for the calculations. */
async function press(element: HTMLElement) {
  await act(async () => element.focus());
  await act(async () => element.click());
}
const focusedId = () =>
  (document.activeElement as HTMLElement).dataset.testid ?? "";
const focusedText = () => document.activeElement!.textContent;
const listedIds = () =>
  [
    ...find("passive-route-list")!.querySelectorAll<HTMLElement>(
      '[data-testid^="passive-remove-"]',
    ),
  ].map((button) => button.dataset.testid!);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Missing in jsdom.
  Element.prototype.scrollIntoView = vi.fn();
  calculation.broken = false;
  calculation.hints = [];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("focus after removing from the route", () => {
  it("moves to the next entry, then to the previous one, and stays there", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW, FROZEN));
    openList();
    const [first, second, third] = listedIds() as [string, string, string];
    await press(find(second)!);
    expect(focusedId()).toBe(third);
    await settle();
    expect(focusedId()).toBe(third);

    await press(find(third)!);
    expect(focusedId()).toBe(first);
    await settle();
    expect(focusedId()).toBe(first);
  });

  it("ends on the heading of the panel after the last notable", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW, FROZEN));
    openList();
    // Faster than the route is calculated.
    for (const testId of listedIds()) {
      expect(find(testId)).not.toBeNull();
      await press(find(testId)!);
    }
    await settle();
    expect(find("passive-route-empty")).not.toBeNull();
    expect(document.activeElement!.tagName).toBe("H2");
    expect(focusedText()).toBe("Deine Route");
  });

  it("falls back to a heading when its list disappears", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, ANOINT_ONLY));
    await press(find(`passive-remove-${ANOINT_ONLY}`)!);
    await settle();
    expect(find("passive-route-unreachable")).toBeNull();
    expect(focusedText()).toBe("Deine Route");
  });

  it("follows the same notable into the list shown after a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
    openList();
    const [first, second] = listedIds() as [string, string];
    calculation.broken = true;
    await press(find(first)!);
    await settle();
    expect(find("passive-route-marked")).not.toBeNull();
    expect(focusedId()).toBe(second);

    // The list is replaced by a collapsed one, whose buttons cannot take the focus.
    calculation.broken = false;
    await render(mark(build, FROZEN));
    expect(find("passive-route-marked")).toBeNull();
    expect(focusedText()).toBe("Deine Route");
    vi.mocked(console.error).mockRestore();
  });

  it("leaves the focus where the user has put it", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW, FROZEN));
    openList();
    const [first] = listedIds() as [string];
    await press(find(first)!);
    const input = find("passive-limit-input")!;
    await act(async () => input.focus());
    await settle();
    expect(document.activeElement).toBe(input);

    // Nor does it come back after a click on an empty spot.
    const [next] = listedIds() as [string];
    await act(async () => find(next)!.focus());
    await act(async () => find(next)!.blur());
    await act(async () => find(next)!.click());
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it("does not run through the list while Enter is held", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
    openList();
    const button = find(listedIds()[0]!)!;
    const send = (repeat: boolean) =>
      button.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          repeat,
          bubbles: true,
          cancelable: true,
        }),
      );
    expect(send(false)).toBe(true);
    expect(send(true)).toBe(false);
  });
});

describe("notable shown on the map", () => {
  const isShown = () => find(`passive-map-highlight-${CLAW}`) !== null;
  const show = () => press(find(`passive-route-target-${CLAW}`)!);

  it("keeps the focus at the map after clearing", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
    await show();
    await press(find("passive-map-clear")!);
    expect(focusedText()).toContain("Lage im echten Baum");
  });

  it("disappears when its mark is removed outside the panel", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
    await show();
    expect(isShown()).toBe(true);
    await render(setPassiveMark(build, CLAW, null));
    expect(isShown()).toBe(false);
  });

  it("does not scroll when the map comes back after a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Always outside the window.
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 5000, 100, 100));
    try {
      await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
      await show();
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
      // Otherwise the fallback for the lost focus would scroll.
      await act(async () => (document.activeElement as HTMLElement).blur());
      calculation.broken = true;
      await render(mark(build, FROZEN));
      expect(find("passive-route-map")).toBeNull();
      calculation.broken = false;
      await render(mark(build, BLOOD));
      expect(isShown()).toBe(true);
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
    } finally {
      rect.mockRestore();
      vi.mocked(console.error).mockRestore();
    }
  });
});

describe("focus after following a hint", () => {
  it("moves to the next hint and survives the new ones", async () => {
    calculation.hints = [cheap(CLAW), cheap(FROZEN), cheap(BLOOD)];
    await render(mark(REFERENCE_WOLF_BUILD, WOLF));
    await press(find(`passive-hint-action-${CLAW}`)!);
    expect(focusedId()).toBe(`passive-hint-action-${FROZEN}`);

    // The new hints no longer contain the focused one.
    calculation.hints = [cheap(RAGE), cheap(BLOOD)];
    await settle();
    expect(find(`passive-hint-action-${FROZEN}`)).toBeNull();
    expect(focusedId()).toBe(`passive-hint-action-${BLOOD}`);
  });

  it("moves to the nearest heading when no hint is left", async () => {
    calculation.hints = [{ kind: "saving", nodeId: CLAW, savedPoints: 3 }];
    await render(mark(REFERENCE_WOLF_BUILD, WOLF, CLAW));
    await press(find(`passive-hint-action-${CLAW}`)!);
    await settle();
    expect(find("passive-route-hints")).toBeNull();
    expect(focusedText()).toBe("Balance");
  });

  it("stays in the balance section while the next suggestion is calculated", async () => {
    await render(mark(REFERENCE_WOLF_BUILD, WOLF));
    const button = find("passive-route-suggestion")!.querySelector("button[data-ui]");
    await press(button as HTMLElement);
    expect(focusedText()).toBe("Balance");
    await settle();
    expect(focusedText()).toBe("Balance");
  });
});
