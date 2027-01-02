// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  evaluateSurvivalCoverage,
  getDisplayName,
  planPassiveRoute,
  planPassiveRouteInSteps,
  resetPassivePlan,
  suggestRouteHintsInSteps,
  measureExtraPointsInSteps,
  setPassiveMark,
  setPassivePointLimit,
  type BuildPlan,
  type PassiveMark,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { act, useMemo } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import {
  discoverPassives,
  findSurvivalGap,
  type PassiveDiscovery,
} from "../state/passive-discovery";
import { usePassiveRoute } from "../state/use-passive-route";
import { GermanStatTextsContext } from "./GameText";
import { PassivePlanner } from "./PassivePlanner";
import { buildMapSection, groupMapMarkers } from "./PassiveRouteMap";
import { PassiveRoutePanel } from "./PassiveRoutePanel";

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

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    // In a single step each, so a fixed number of timers is enough to wait for them.
    planPassiveRouteInSteps: vi.fn(function* (
      input: Parameters<typeof planPassiveRouteInSteps>[0],
    ) {
      return original.planPassiveRoute(input);
    }),
    suggestRouteHintsInSteps: vi.fn(function* (
      input: Parameters<typeof suggestRouteHintsInSteps>[0],
    ) {
      return original.suggestRouteHints(input);
    }),
    measureExtraPointsInSteps: vi.fn(function* (
      input: Parameters<typeof measureExtraPointsInSteps>[0],
    ) {
      return original.measureExtraPoints(input);
    }),
  };
});

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = () => Promise.resolve(tree);
const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS };
const NO_MARKS: readonly PassiveMark[] = [];
const nothingOnScreen = () => undefined;
const skillNamesFor = (plan: BuildPlan, locale: SupportedLocale) => {
  const skillsById = new Map(POE2_SKILLS.map((skill) => [skill.id, skill]));
  return new Map(
    plan.skillSlots.flatMap((slot) => {
      const skill = slot.skillId ? skillsById.get(slot.skillId) : undefined;
      return skill ? [[slot.id, getDisplayName(skill, locale)] as const] : [];
    }),
  );
};
const idOf = (name: string) =>
  POE2_TREE.nodes.find((node) => node.name === name && !node.ascendancyName)!
    .id;
const MUST = [
  "Perpetual Freeze",
  "Resilient Soul",
  "Swift Claw",
  "Spirit of the Wolf",
];
const NICE = [
  "Frozen Claw",
  "Blood of the Wolf",
  "Insulating Hide",
  "Heart Tissue",
];

function withMarks(must: readonly string[], nice: readonly string[] = []) {
  let plan: BuildPlan = REFERENCE_WOLF_BUILD;
  for (const name of must) plan = setPassiveMark(plan, idOf(name), "must");
  for (const name of nice) plan = setPassiveMark(plan, idOf(name), "nice");
  return plan;
}

let host: HTMLElement;
let root: Root;
let build: BuildPlan;
const onGoToProfile = vi.fn();

function RouteHarness({ locale }: { readonly locale: SupportedLocale }) {
  const update = (next: BuildPlan) => {
    build = next;
    root.render(<RouteHarness locale={locale} />);
  };
  const discovery = useMemo(
    () => discoverPassives(tree, build, catalog),
    [
      build.focusTags,
      build.skillSlots,
      build.profilePriorities,
      build.meta.className,
      build.meta.ascendancyName,
      build.meta.importedNodeIds,
    ],
  );
  const skillNameBySlotId = useMemo(
    () => skillNamesFor(build, locale),
    [build.skillSlots, locale],
  );
  const marks = build.passivePlan?.marks ?? NO_MARKS;
  const { coverage, gap } = useMemo(() => {
    const marked = marks.map((mark) => mark.nodeId);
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
  }, [marks, discovery, build.focusTags, build.meta.importedNodeIds]);
  const routeView = usePassiveRoute(
    tree,
    build,
    discovery,
    coverage,
    gap?.candidateNodeIds ?? [],
    nothingOnScreen,
  );
  return (
    <GermanStatTextsContext.Provider value={tree.dataset.germanStatTexts}>
      <PassiveRoutePanel
        build={build}
        tree={tree}
        discovery={discovery}
        coverage={coverage}
        gap={gap}
        routeView={routeView}
        damageGains={undefined}
        skillNameBySlotId={skillNameBySlotId}
        locale={locale}
        onMark={(nodeId, priority) =>
          update(setPassiveMark(build, nodeId, priority))
        }
        onPointLimit={(limit) => update(setPassivePointLimit(build, limit))}
        onReset={() => update(resetPassivePlan(build))}
        onGoToProfile={onGoToProfile}
      />
    </GermanStatTextsContext.Provider>
  );
}

function PlannerHarness({ locale }: { readonly locale: SupportedLocale }) {
  const update = (next: BuildPlan) => {
    build = next;
    root.render(<PlannerHarness locale={locale} />);
  };
  return (
    <PassivePlanner
      build={build}
      skills={POE2_SKILLS}
      supports={POE2_SUPPORTS}
      passives={POE2_PASSIVES}
      locale={locale}
      onMark={(nodeId, priority) =>
        update(setPassiveMark(build, nodeId, priority))
      }
      onUpdateBuild={(change) => update(change(build))}
      onPointLimit={(limit) => update(setPassivePointLimit(build, limit))}
      onGoToProfile={onGoToProfile}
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
  await act(async () => root.render(<RouteHarness locale={locale} />));
  await settle();
}
async function renderPlanner(plan: BuildPlan, locale: SupportedLocale = "de") {
  build = plan;
  await act(async () => root.render(<PlannerHarness locale={locale} />));
  await settle();
}
const find = (testId: string) =>
  host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const text = (testId: string) =>
  find(testId)?.textContent?.replace(/\s+/g, " ") ?? "";
async function click(element: HTMLElement) {
  await act(async () => element.click());
  await settle();
}
async function enter(testId: string, value: string) {
  const input = find(testId) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PassiveRoutePanel", () => {
  it("shows a short note instead of an empty plan", async () => {
    await render(REFERENCE_WOLF_BUILD);
    expect(text("passive-route-empty")).toContain("Noch nichts gemerkt");
    expect(find("passive-route-plan")).toBeNull();
    expect(find("passive-route-balance")).toBeNull();
  });

  it("resets marks and limit only after confirmation", async () => {
    // jsdom has no layout, so it cannot scroll.
    HTMLElement.prototype.scrollIntoView ??= () => {};
    await render(REFERENCE_WOLF_BUILD);
    expect(find("passive-reset")).toBeNull();

    const marked = setPassivePointLimit(withMarks(MUST, NICE), 24);
    await render(marked);
    await click(find("passive-reset")!);
    expect(text("passive-reset-question")).toContain(
      "Alle 8 gemerkten Notables und dein Punktelimit entfernen?",
    );
    expect(document.activeElement).toBe(find("passive-reset-cancel"));

    await click(find("passive-reset-cancel")!);
    expect(build).toBe(marked);
    expect(document.activeElement).toBe(find("passive-reset"));

    await click(find("passive-reset")!);
    await act(async () =>
      find("passive-reset-cancel")!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(build).toBe(marked);
    expect(find("passive-reset-question")).toBeNull();

    await click(find("passive-reset")!);
    await click(find("passive-reset-confirm")!);
    expect(build.passivePlan).toBeUndefined();
    expect(find("passive-route-empty")).not.toBeNull();
    expect(find("passive-reset")).toBeNull();
    expect(document.activeElement?.hasAttribute("data-focus-heading")).toBe(true);
  });

  it("matches the reference case with a limit of 24 points", async () => {
    await render(setPassivePointLimit(withMarks(MUST, NICE), 24));
    expect(text("passive-summary")).toContain("8 gemerkt");
    expect(text("passive-summary")).toContain("48 Punkte gesamt");
    const progress = text("passive-route-progress");
    expect(progress).toContain("Damit erreichst du 3 von 8.");
    expect(progress).toContain("noch 12 Punkte.");
    expect(
      find("passive-route-progress")!.querySelector(
        `[data-testid="passive-notable-trigger-${idOf("Spirit of the Wolf")}"]`,
      ),
    ).not.toBeNull();
    // Points left after the third target already go into the path to the next one.
    expect(
      find("passive-route-map")!.querySelectorAll(
        "line.stroke-accent-brass-bright",
      ),
    ).toHaveLength(24);
    const balance = text("passive-route-balance");
    expect(balance).toContain("Angriff: 4 Notables");
    expect(balance).toContain("Überleben: 4 Notables");
    expect(balance).toMatch(/Leben: ✓ gut abgedeckt/);
    expect(balance).toMatch(/Rüstung: ◐ noch dünn/);
    expect(
      find("passive-route-hints")!.querySelectorAll("[data-hint]").length,
    ).toBeLessThanOrEqual(3);
  });

  it("offers focusable stops with a tooltip in the plan and on the map", async () => {
    await render(withMarks(MUST));
    const wolf = idOf("Spirit of the Wolf");
    for (const testId of [
      `passive-route-target-${wolf}`,
      `passive-map-target-${wolf}`,
    ]) {
      const stop = find(testId)!;
      expect(stop.tagName).toBe("BUTTON");
      expect(stop.getAttribute("aria-label")).toContain("erreicht");
      await act(async () => stop.focus());
      expect(
        document.querySelector(
          `[data-testid="passive-notable-tooltip-${wolf}"]`,
        )?.textContent,
      ).toContain("durchdringt 12%");
      await act(async () => stop.blur());
    }
    await render(withMarks(MUST, ["Frozen Claw"]));
    const priorityOf = (name: string) =>
      find(`passive-route-target-${idOf(name)}`)!.querySelector<HTMLElement>(
        "[data-priority]",
      )!.className;
    expect(priorityOf("Swift Claw")).toContain("border-solid");
    expect(priorityOf("Frozen Claw")).toContain("border-dashed");
    expect(
      find(`passive-route-way-${idOf("Sharpened Claw")}`),
    ).not.toBeNull();
    expect(find("passive-route-list")!.querySelectorAll("ol > li")).toHaveLength(
      5,
    );
  });

  it.each([
    { locale: "de", names: ["Geist des Wolfs", "Gefrorene Klaue", "Blut des Wolfs"], count: "3 Notables an dieser Stelle", nice: "Wäre schön, noch nicht erreicht" },
    { locale: "en", names: ["Spirit of the Wolf", "Frozen Claw", "Blood of the Wolf"], count: "3 notables at this spot", nice: "Nice to have, not reached yet" },
  ] as const)(
    "combines overlapping map markers into one that names them all ($locale)",
    async ({ locale, names, count, nice }) => {
      await render(setPassivePointLimit(withMarks(MUST, NICE), 24), locale);
      const groups = [
        ...find("passive-route-map")!.querySelectorAll<HTMLElement>("button"),
      ].filter((marker) => names.some((name) => marker.ariaLabel!.includes(name)));
      expect(groups).toHaveLength(1);
      const label = groups[0]!.getAttribute("aria-label")!;
      expect(label).toContain(count);
      expect(label).toContain(nice);
      expect(groups[0]!.querySelectorAll(".border-solid")).toHaveLength(1);
      expect(groups[0]!.querySelectorAll(".border-dashed")).toHaveLength(2);
      await act(async () => groups[0]!.focus());
      const tooltip = document.querySelector(
        '[data-testid="passive-notable-group-tooltip"]',
      )!;
      for (const name of names) expect(tooltip.textContent).toContain(name);
    },
  );

  it("shows a clicked notable on the map until it is cleared or removed", async () => {
    await render(withMarks(MUST));
    const [wolf, claw] = [idOf("Spirit of the Wolf"), idOf("Swift Claw")];
    const highlights = () =>
      [
        ...host.querySelectorAll<HTMLElement>(
          '[data-testid^="passive-map-highlight-"]',
        ),
      ].map((element) => Number(element.dataset.testid!.split("-").pop()));
    expect(highlights()).toEqual([]);

    await click(find(`passive-route-target-${wolf}`)!);
    expect(highlights()).toEqual([wolf]);
    const list = find("passive-route-list")!;
    expect(list.querySelector("[aria-current]")?.textContent).toContain(
      "Geist des Wolfs",
    );

    await click(
      list.querySelector<HTMLElement>(
        `[data-testid="passive-notable-trigger-${claw}"]`,
      )!,
    );
    expect(highlights()).toEqual([claw]);
    await click(find("passive-map-clear")!);
    expect(highlights()).toEqual([]);

    await click(find(`passive-route-target-${claw}`)!);
    await click(find(`passive-remove-${claw}`)!);
    expect(highlights()).toEqual([]);
  });

  it("hides the notable and its tooltip when it is clicked again", async () => {
    await render(withMarks(MUST));
    const wolf = idOf("Spirit of the Wolf");
    const shown = () => find(`passive-map-highlight-${wolf}`) !== null;
    const tooltip = () =>
      document.querySelector(`[data-testid="passive-notable-tooltip-${wolf}"]`);
    const stop = find(`passive-route-target-${wolf}`)!;
    const row = find("passive-route-list")!.querySelector<HTMLElement>(
      `[data-testid="passive-notable-trigger-${wolf}"]`,
    )!;

    await click(stop);
    expect(shown()).toBe(true);
    expect(tooltip()).not.toBeNull();
    await click(stop);
    expect(shown()).toBe(false);
    expect(tooltip()).toBeNull();

    // Also after the tooltip was closed, and from another place.
    for (const second of [stop, row]) {
      await click(stop);
      await act(async () => {
        document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      });
      expect(shown()).toBe(true);
      expect(tooltip()).toBeNull();
      await click(second);
      expect(shown()).toBe(false);
      expect(tooltip()).toBeNull();
    }
    expect(find("passive-route-list")!.querySelector("[aria-current]")).toBeNull();

    // With the keyboard, nothing closes the first tooltip in between.
    await click(stop);
    expect(tooltip()).not.toBeNull();
    await click(row);
    expect(shown()).toBe(false);
    expect(tooltip()).toBeNull();
  });

  it("changes the limit without recalculating the route or its hints", async () => {
    await render(withMarks(MUST));
    vi.mocked(planPassiveRouteInSteps).mockClear();
    vi.mocked(suggestRouteHintsInSteps).mockClear();
    const slider = () => find("passive-limit-slider") as HTMLInputElement;
    const input = () => find("passive-limit-input") as HTMLInputElement;
    expect(slider().getAttribute("aria-valuetext")).toBe("Ohne Limit");
    expect(input().value).toBe("");

    await enter("passive-limit-slider", "24");
    await settle();
    expect(build.passivePlan?.pointLimit).toBe(24);
    expect(input().value).toBe("24");
    expect(text("passive-route-progress")).toContain("3 von 4");

    await enter("passive-limit-input", "500");
    expect(build.passivePlan?.pointLimit).toBe(200);
    await enter("passive-limit-input", "");
    expect(build.passivePlan?.pointLimit).toBeUndefined();

    await enter("passive-limit-slider", "10");
    await click(find("passive-limit-clear")!);
    expect(build.passivePlan?.pointLimit).toBeUndefined();
    expect(text("passive-route-progress")).toContain("alle 4");
    expect(planPassiveRouteInSteps).not.toHaveBeenCalled();
    expect(suggestRouteHintsInSteps).not.toHaveBeenCalled();
  });

  it("lists every mark without a path with its reason and removes it", async () => {
    let plan = withMarks(["Kaom's Blessing", "Hidden Forms", "Swift Claw"]);
    plan = setPassiveMark(plan, 999_999, "nice");
    // An owned mark, and one that does not fit this build at all.
    plan = setPassiveMark(plan, 61525, "nice");
    await render(plan);
    const unreachable = text("passive-route-unreachable");
    expect(unreachable).toContain("Nur per Salbung erreichbar.");
    expect(unreachable).toContain("Gesperrt.");
    expect(unreachable).toContain("Unbekannter Knoten 999999");
    expect(find("passive-route-owned")).not.toBeNull();

    for (const { nodeId } of plan.passivePlan!.marks) {
      await click(find(`passive-remove-${nodeId}`)!);
    }
    expect(build.passivePlan).toBeUndefined();
    expect(find("passive-route-empty")).not.toBeNull();
  });

  it("suggests a match for an open goal and marks it", async () => {
    await render(withMarks(["Swift Claw"]), "en");
    const gap = find("passive-route-gap")!;
    expect(gap.textContent).toContain("Nothing is marked for your");
    expect(gap.textContent).not.toMatch(/weak|safe/i);
    await click(
      gap.querySelector<HTMLElement>('[data-testid^="passive-hint-action-"]')!,
    );
    expect(build.passivePlan?.marks).toHaveLength(2);
  });

  it("points to the profile instead of a gap without a defensive goal", async () => {
    await render({
      ...withMarks(["Swift Claw", "Frozen Claw", "Perpetual Freeze"]),
      focusTags: ["Wolf"],
    });
    expect(find("passive-route-gap")).toBeNull();
    await click(find("passive-route-no-goals")!.querySelector("button")!);
    expect(onGoToProfile).toHaveBeenCalledOnce();
  });

  it("names the start after the imported tree and says when it is approximate", async () => {
    await render(withMarks(MUST));
    expect(text("passive-route-start")).toBe("Start Druid");
    expect(find("passive-route-approximate")).toBeNull();

    const plan = withMarks(MUST, [...NICE, "Primal Rage", "Sharpened Claw"]);
    await render({
      ...plan,
      meta: { ...plan.meta, importedNodeIds: [61525] },
    });
    expect(text("passive-route-start")).toBe("Dein Baum");
    expect(text("passive-route-approximate")).toContain(
      "Weg näherungsweise berechnet",
    );
  }, 30_000);
});

describe("order of calculations beyond the exact range", () => {
  it("measures cards on screen first, then the hints, then all other cards", async () => {
    const order: string[] = [];
    vi.mocked(measureExtraPointsInSteps).mockImplementation(function* ({
      nodeIds,
    }) {
      order.push(...nodeIds.map(String));
      return new Map(nodeIds.map((nodeId) => [nodeId, 1]));
    });
    vi.mocked(suggestRouteHintsInSteps).mockImplementation(function* () {
      order.push("hints");
      return [];
    });
    // Only the survival cards are on screen.
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const top = this.closest('[data-testid="passive-group-survival"]')
          ? 100
          : 5000;
        return new DOMRect(0, top, 100, 100);
      });
    try {
      await renderPlanner(
        withMarks(MUST, [...NICE, "Primal Rage", "Sharpened Claw"]),
      );
      // Until no task adds anything anymore.
      for (let done = -1; done !== order.length; ) {
        done = order.length;
        await settle();
      }
      const onScreen = [
        ...find("passive-group-survival")!.querySelectorAll<HTMLElement>(
          "[data-node-id]",
        ),
      ].map((card) => card.dataset.nodeId);
      expect(order.slice(0, onScreen.length)).toEqual(onScreen);
      expect(order[onScreen.length]).toBe("hints");
      expect(order.length).toBeGreaterThan(onScreen.length + 1);
      expect(new Set(order).size).toBe(order.length);
    } finally {
      rect.mockRestore();
      vi.mocked(measureExtraPointsInSteps).mockReset();
      vi.mocked(suggestRouteHintsInSteps).mockReset();
    }
  }, 30_000);
});

describe("buildMapSection", () => {
  it("contains the whole route but no decorative or ascendancy nodes", () => {
    const route = planPassiveRoute({
      tree,
      buildPlan: withMarks(MUST, NICE),
      fits: new Map(),
      survival: new Map(),
    });
    const section = buildMapSection(tree, route)!;
    const shown = new Set(section.nodes.map((node) => node.id));
    for (const nodeId of route.nodeIds) expect(shown.has(nodeId)).toBe(true);
    for (const nodeId of shown) {
      const node = tree.getNodeById(nodeId)!;
      expect(node.decorative || node.ascendancyName).toBeFalsy();
    }
  });

  it("grows to include a notable outside the route", () => {
    const route = planPassiveRoute({
      tree,
      buildPlan: withMarks(["Swift Claw"]),
      fits: new Map(),
      survival: new Map(),
    });
    const { left, width } = buildMapSection(tree, route)!;
    const far = POE2_TREE.nodes.find(
      (node) =>
        node.kind === "notable" &&
        !node.ascendancyName &&
        !node.anointOnly &&
        (node.x < left || node.x > left + width),
    )!;
    const { nodes } = buildMapSection(tree, route, far.id)!;
    expect(nodes.map((node) => node.id)).toContain(far.id);
  });
});

describe("groupMapMarkers", () => {
  const section = { left: 0, top: 0, width: 2400, height: 1800, nodes: [], edges: [] };
  const at = (positions: readonly (readonly [number, number])[]) => {
    const nodes = positions.map(([x, y], id) => ({ id, x, y }));
    return groupMapMarkers(
      { getNodeById: (id: number) => nodes[id] } as unknown as typeof tree,
      section,
      nodes.map(({ id }) => id),
    );
  };
  const idsAt = (...positions: (readonly [number, number])[]) =>
    at(positions).map(({ nodeIds }) => nodeIds);

  // One marker is a tenth of the map wide: 240 units.
  it("keeps markers that only touch apart and combines overlapping ones", () => {
    expect(idsAt([600, 600], [840, 600])).toEqual([[0], [1]]);
    expect(idsAt([600, 600], [830, 600])).toEqual([[0, 1]]);
  });

  it("takes in markers that only the larger group would cover", () => {
    // 2 is apart from both 0 and 1, but not from the group.
    expect(idsAt([600, 600], [600, 800], [850, 700], [2000, 600])).toEqual([
      [0, 1, 2],
      [3],
    ]);
  });

  it("keeps groups inside the frame", () => {
    const [group] = at([[0, 0], [10, 0], [20, 0], [30, 0]]);
    expect(group).toMatchObject({ columns: 3, nodeIds: [0, 1, 2, 3] });
    expect(group!.x * 240).toBeCloseTo(28);
    expect(group!.y * 180).toBeCloseTo(20);
  });
});
