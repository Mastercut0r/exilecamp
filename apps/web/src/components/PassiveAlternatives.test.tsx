// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  measureExtraPointsInSteps,
  setPassiveMark,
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

const points = vi.hoisted(() => new Map<number, number>());

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    suggestRouteHintsInSteps: vi.fn(function* () {
      return [];
    }),
    measureExtraPointsInSteps: vi.fn(function* ({
      nodeIds,
    }: Parameters<typeof measureExtraPointsInSteps>[0]) {
      return new Map(nodeIds.map((nodeId) => [nodeId, points.get(nodeId) ?? 7]));
    }),
  };
});

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = () => Promise.resolve(tree);
const idOf = (name: string) =>
  POE2_TREE.nodes.find((node) => node.name === name && !node.ascendancyName)!.id;
/** Regenerates Life only while Surrounded. */
const WEAK = idOf("In the Thick of It");
const WEAK_QUERY = "in the thick of it";

let host: HTMLElement;
let root: Root;
let build: BuildPlan;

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

/** Runs all calculations. The timers are fake, so none of them runs before this call. */
async function settle() {
  for (let step = 0; vi.getTimerCount() > 0; step += 1) {
    if (step === 300) throw new Error("The calculation does not end.");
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
async function type(query: string) {
  const input = find("passive-search") as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      input,
      query,
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function search(query: string) {
  await type(query);
  await settle();
}
const box = () => find(`passive-alternatives-${WEAK}`);
const text = () => box()?.textContent?.replace(/\s+/g, " ") ?? "";
const shownIds = () =>
  [...(box()?.querySelectorAll<HTMLElement>("[data-alternative]") ?? [])].map(
    (row) => Number(row.dataset.alternative),
  );
const markButton = (nodeId: number) =>
  find(`passive-alternative-mark-${nodeId}`)!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.clearAllMocks();
  points.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("alternatives in the search", () => {
  it.each([
    ["de", "Für mehr Lebensrückgewinnung passen besser:", "(+7 Punkte)", "Merken"],
    ["en", "Better matches for more Life recovery:", "(+7 points)", "Mark"],
  ] as const)("names the shared purpose (%s)", async (locale, title, cost, label) => {
    await render(REFERENCE_WOLF_BUILD, locale);
    await search(WEAK_QUERY);
    expect(text()).toContain(title);
    expect(shownIds()).toHaveLength(2);
    for (const nodeId of shownIds()) {
      const row = box()!.querySelector(`[data-alternative="${nodeId}"]`)!;
      expect(row.textContent).toContain(cost);
      expect(row.querySelector("svg, img, [data-testid]")).not.toBeNull();
      expect(
        row.querySelector(`[data-testid="passive-notable-trigger-${nodeId}"]`),
      ).not.toBeNull();
      expect(markButton(nodeId).textContent).toBe(label);
    }
  });

  it("shows nothing next to good, general, and unknown verdicts", async () => {
    await render(REFERENCE_WOLF_BUILD);
    await search("st");
    const cards = host.querySelectorAll<HTMLElement>(
      '[data-testid="passive-search-results"] article',
    );
    expect(cards.length).toBeGreaterThan(3);
    for (const card of cards) {
      const verdict = card.querySelector<HTMLElement>("[data-verdict]")!.dataset.verdict!;
      if (["fits", "useful", "unknown"].includes(verdict)) {
        expect(card.querySelector('[data-testid^="passive-alternatives-"]')).toBeNull();
      }
    }
    // And none outside the search.
    await search("");
    expect(host.querySelector('[data-testid^="passive-alternatives-"]')).toBeNull();
  });

  it("replaces a marked one, and keeps the focus in the card", async () => {
    await render(REFERENCE_WOLF_BUILD);
    await search(WEAK_QUERY);
    const [first, second] = shownIds() as [number, number];
    await act(async () => markButton(first).click());
    expect(build.passivePlan?.marks).toEqual([{ nodeId: first, priority: "nice" }]);
    expect((document.activeElement as HTMLElement).dataset.nodeId).toBe(String(WEAK));
    // Not known yet for the new route: the other one stays, without its old points.
    expect(shownIds()).toEqual([second]);
    expect(text()).not.toContain("Punkte");
    await settle();
    expect(shownIds()).toHaveLength(2);
    expect(shownIds()).not.toContain(first);
  });

  it("changes only once all points are known", async () => {
    await render(REFERENCE_WOLF_BUILD);
    await search(WEAK_QUERY);
    const before = shownIds();
    // With another route, the second one is closer.
    points.set(before[1]!, 1);
    await act(async () => {
      build = setPassiveMark(build, idOf("Swift Claw"), "must");
      root.render(<Harness locale="de" />);
    });
    const seen: string[] = [];
    for (let step = 0; vi.getTimerCount() > 0 && step < 300; step += 1) {
      const ids = shownIds().join();
      if (seen.at(-1) !== ids) seen.push(ids);
      await act(async () => vi.runOnlyPendingTimers());
    }
    seen.push(shownIds().join());
    expect([...new Set(seen)]).toEqual([
      before.join(),
      [before[1], before[0]].join(),
    ]);
  });

  it("says that it compares until the first result is there", async () => {
    // With so many targets, every card costs a calculation of its own.
    const marks = [
      "Perpetual Freeze", "Swift Claw", "Spirit of the Wolf", "Frozen Claw",
      "Blood of the Wolf", "Insulating Hide", "Resilient Soul", "Heart Tissue",
      "Primal Rage", "Sharpened Claw",
    ];
    build = marks.reduce(
      (plan, name) => setPassiveMark(plan, idOf(name), "nice"),
      REFERENCE_WOLF_BUILD,
    );
    // Searched before any calculation has run, otherwise the suggestions have measured them.
    await act(async () => root.render(<Harness locale="de" />));
    await type(WEAK_QUERY);
    const texts: string[] = [];
    for (let step = 0; vi.getTimerCount() > 0 && step < 300; step += 1) {
      if (texts.at(-1) !== text()) texts.push(text());
      await act(async () => vi.runOnlyPendingTimers());
    }
    expect(texts.filter(Boolean)[0]).toBe("Passendere Alternativen werden verglichen …");
    expect(shownIds()).toHaveLength(2);
    // Only the hit and its candidates were measured, not the whole tree.
    const measured = vi
      .mocked(measureExtraPointsInSteps)
      .mock.calls.flatMap(([{ nodeIds }]) => nodeIds);
    expect(measured).toEqual(expect.arrayContaining([WEAK, ...shownIds()]));
    expect(measured.length).toBeLessThanOrEqual(4);
  });
});
