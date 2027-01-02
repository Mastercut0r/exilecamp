// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  measureExtraPointsInSteps,
  planPassiveRouteInSteps,
  setPassiveMark,
  suggestRouteHintsInSteps,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import type { PassiveDiscovery } from "../state/passive-discovery";
import { PassivePlanner } from "./PassivePlanner";

vi.mock("./AscendancyPanel", () => ({ AscendancyPanel: () => null }));

vi.mock("../state/passive-discovery", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../state/passive-discovery")>();
  const cache = new Map<string, PassiveDiscovery>();
  return {
    ...original,
    discoverPassives: vi.fn((...args: Parameters<typeof original.discoverPassives>) => {
      const [, plan] = args;
      const key = JSON.stringify([
        plan.focusTags,
        plan.skillSlots,
        plan.profilePriorities,
        plan.meta.className,
        plan.meta.ascendancyName,
        plan.meta.importedNodeIds,
      ]);
      let cached = cache.get(key);
      if (!cached) {
        cached = original.discoverPassives(...args);
        cache.set(key, cached);
      }
      return cached;
    }),
  };
});

/** Whether the route calculation currently throws. */
const calculation = vi.hoisted(() => ({ broken: false }));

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
    // The real ones are slow and do not matter here.
    suggestRouteHintsInSteps: vi.fn(
      function* (): ReturnType<typeof suggestRouteHintsInSteps> {
        return [];
      },
    ),
    measureExtraPointsInSteps: vi.fn(function* ({
      nodeIds,
    }: Parameters<typeof measureExtraPointsInSteps>[0]) {
      return new Map(nodeIds.map((nodeId) => [nodeId, 7]));
    }),
  };
});

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = () => Promise.resolve(tree);
const idOf = (name: string) =>
  POE2_TREE.nodes.find((node) => node.name === name && !node.ascendancyName)!
    .id;
const WOLF = idOf("Spirit of the Wolf");
const CLAW = idOf("Swift Claw");
const FROZEN = idOf("Frozen Claw");
const mark = (plan: BuildPlan, ...nodeIds: number[]) =>
  nodeIds.reduce((next, nodeId) => setPassiveMark(next, nodeId, "must"), plan);
const PLAN = mark(REFERENCE_WOLF_BUILD, WOLF, CLAW);

let host: HTMLElement;
let root: Root;
let build: BuildPlan;
/** Whether the error was ever on the page. */
let errorSeen: boolean;
let observer: MutationObserver;

function Harness({ locale }: { readonly locale: SupportedLocale }) {
  return (
    <PassivePlanner
      build={build}
      skills={POE2_SKILLS}
      supports={POE2_SUPPORTS}
      passives={POE2_PASSIVES}
      locale={locale}
      onMark={(nodeId, priority) => {
        build = setPassiveMark(build, nodeId, priority);
        root.render(<Harness locale={locale} />);
      }}
      onUpdateBuild={() => {}}
      onPointLimit={() => {}}
      onGoToProfile={() => {}}
      onAdoptSkill={() => {}}
      onGoToMacroBoard={() => {}}
      loadTree={loadTree}
    />
  );
}

async function settle() {
  for (let step = 0; vi.getTimerCount() > 0; step += 1) {
    if (step === 200) throw new Error("The calculation does not end.");
    await act(async () => vi.runOnlyPendingTimers());
  }
}
async function render(plan: BuildPlan, locale: SupportedLocale = "de") {
  build = plan;
  await act(async () => root.render(<Harness locale={locale} />));
  await settle();
}
const find = (testId: string) =>
  host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const text = (testId: string) => find(testId)?.textContent ?? "";
const click = (testId: string) => act(async () => find(testId)!.click());
/** Like a click by keyboard, which keeps the focus on the button. */
async function retry() {
  const button = find("passive-route-retry")!;
  button.focus();
  await act(async () => button.click());
}
/** Advances past the 400 ms retry delay and drains any follow-up route timers. */
async function waitForRetry() {
  await act(async () => vi.advanceTimersByTime(450));
  await settle();
  expect(text("passive-route-error")).not.toContain("wird neu berechnet");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Missing in jsdom.
  Element.prototype.scrollIntoView = vi.fn();
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  calculation.broken = false;
  errorSeen = false;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  observer = new MutationObserver(() => {
    errorSeen ||= find("passive-route-error") !== null;
  });
  observer.observe(host, { childList: true, subtree: true });
});
afterEach(async () => {
  observer.disconnect();
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.mocked(console.error).mockRestore();
  vi.unstubAllGlobals();
});

describe("failed route calculation", () => {
  it.each([
    {
      locale: "de",
      calculating: "Route wird berechnet",
      title: "Route konnte nicht berechnet werden",
      action: "Erneut versuchen",
    },
    {
      locale: "en",
      calculating: "Calculating route",
      title: "The route could not be calculated",
      action: "Try again",
    },
  ] as const)(
    "replaces the loading text when the first one fails ($locale)",
    async ({ locale, calculating, title, action }) => {
      calculation.broken = true;
      await render(PLAN, locale);
      expect(text("passive-route-panel")).not.toContain(calculating);
      const error = find("passive-route-error")!;
      expect(error.getAttribute("role")).toBe("alert");
      expect(error.textContent).toContain(title);
      expect(text("passive-route-retry")).toBe(action);
      expect(planPassiveRouteInSteps).toHaveBeenCalledOnce();
    },
  );

  it("hides the outdated route when a later one fails", async () => {
    await render(PLAN);
    expect(find("passive-route-plan")).not.toBeNull();
    expect(text("passive-summary")).toContain("Punkte gesamt");

    calculation.broken = true;
    await render(mark(PLAN, FROZEN));
    expect(find("passive-route-error")).not.toBeNull();
    for (const testId of [
      "passive-route-plan",
      "passive-route-progress",
      "passive-route-map",
      "passive-limit-slider",
      "passive-route-hints-pending",
    ]) {
      expect(find(testId), testId).toBeNull();
    }
    expect(text("passive-summary")).toContain("3 gemerkt");
    expect(text("passive-summary")).not.toContain("Punkte gesamt");
  });

  it("keeps the marked notables and calculates anew after removing one", async () => {
    calculation.broken = true;
    await render(PLAN);
    const list = find("passive-route-marked")!;
    expect(list.querySelectorAll("li")).toHaveLength(2);

    await click(`passive-remove-${CLAW}`);
    await settle();
    expect(build.passivePlan!.marks.map(({ nodeId }) => nodeId)).toEqual([WOLF]);
    expect(planPassiveRouteInSteps).toHaveBeenCalledTimes(2);
    expect(find("passive-route-error")).not.toBeNull();

    calculation.broken = false;
    await render(mark(build, FROZEN));
    expect(find("passive-route-error")).toBeNull();
    expect(find("passive-route-marked")).toBeNull();
    expect(find(`passive-route-target-${FROZEN}`)).not.toBeNull();
  });

  it("shows the error again when the new attempt fails, without a loop", async () => {
    calculation.broken = true;
    await render(PLAN);
    await retry();
    expect(text("passive-route-error")).toContain("wird neu berechnet");
    // Impatient clicks do not start more calculations.
    await retry();
    await waitForRetry();
    await settle();
    expect(text("passive-route-error")).toContain("konnte nicht berechnet");
    expect(document.activeElement).toBe(find("passive-route-retry"));
    expect(planPassiveRouteInSteps).toHaveBeenCalledTimes(2);
  });

  it("shows the route and moves the focus to its heading when the new attempt works", async () => {
    calculation.broken = true;
    await render(PLAN);
    calculation.broken = false;
    await retry();
    await waitForRetry();
    expect(find("passive-route-error")).toBeNull();
    expect(find("passive-route-plan")).not.toBeNull();
    expect(document.activeElement!.textContent).toBe("Deine Route");
    expect(planPassiveRouteInSteps).toHaveBeenCalledTimes(2);
  });

  it("does not take the focus after a recovery the user did not ask for", async () => {
    calculation.broken = true;
    await render(PLAN);
    calculation.broken = false;
    await render(mark(PLAN, FROZEN));
    expect(find("passive-route-plan")).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("does not leave the points on the cards pending", async () => {
    const pointsOnCards = () =>
      [...host.querySelectorAll('[data-testid^="passive-points-"]')].map(
        (points) => points.textContent,
      );
    calculation.broken = true;
    await render(PLAN);
    expect(pointsOnCards().length).toBeGreaterThan(0);
    for (const points of pointsOnCards()) {
      expect(points).toContain("Punkte konnten nicht berechnet werden");
    }
    calculation.broken = false;
    await retry();
    await waitForRetry();
    await settle();
    expect(pointsOnCards()).toContain("+7 Punkte");
  });

  it("never shows the error while everything works", async () => {
    await render(PLAN);
    await render(mark(PLAN, FROZEN));
    expect(errorSeen).toBe(false);
  });
});
