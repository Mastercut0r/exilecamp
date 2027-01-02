// @vitest-environment jsdom
import {
  buildPassiveTreeIndex,
  parseBuildPlanJson,
  serializeBuildPlanJson,
  setPassiveMark,
  type BuildPlan,
  type PassiveTreeIndex,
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
import {
  discoverPassives,
  type PassiveDiscovery,
} from "../state/passive-discovery";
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

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = () => Promise.resolve(tree);
const idOf = (name: string) =>
  POE2_TREE.nodes.find((node) => node.name === name)!.id;
const SPIRIT_OF_THE_WOLF = idOf("Spirit of the Wolf");

let host: HTMLElement;
let root: Root;
let build: BuildPlan;
const onGoToProfile = vi.fn();
const onGoToMacroBoard = vi.fn();
const onReload = vi.fn();

interface RenderOptions {
  readonly locale?: SupportedLocale;
  readonly load?: () => Promise<PassiveTreeIndex>;
}

function Harness({ locale = "de", load = loadTree }: RenderOptions) {
  return (
    <PassivePlanner
      build={build}
      skills={POE2_SKILLS}
      supports={POE2_SUPPORTS}
      passives={POE2_PASSIVES}
      locale={locale}
      onMark={(nodeId, priority) => {
        build = setPassiveMark(build, nodeId, priority);
        root.render(<Harness locale={locale} load={load} />);
      }}
      onUpdateBuild={() => {}}
      onPointLimit={() => {}}
      onGoToProfile={onGoToProfile}
      onAdoptSkill={() => {}}
      onGoToMacroBoard={onGoToMacroBoard}
      loadTree={load}
      onReload={onReload}
    />
  );
}

/** Lets the tree promise and the deferred route tasks finish. */
async function settle() {
  for (let step = 0; vi.getTimerCount() > 0; step += 1) {
    if (step === 200) throw new Error("The calculation does not end.");
    await act(async () => vi.runOnlyPendingTimers());
  }
}

async function render(options: RenderOptions = {}) {
  await act(async () => root.render(<Harness {...options} />));
  await settle();
}

const find = (testId: string) =>
  host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const cardsIn = (testId: string) =>
  find(testId)?.querySelectorAll("article").length;
const buttonIn = (scope: ParentNode, label: string) =>
  [...scope.querySelectorAll("button")].find(
    (button) => button.textContent === label,
  )!;
async function click(element: HTMLElement) {
  await act(async () => element.click());
  await settle();
}

const searchInput = () => find("passive-search") as HTMLInputElement;
async function search(query: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      searchInput(),
      query,
    );
    searchInput().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
const hitIds = () =>
  [
    ...(find("passive-search-results")?.querySelectorAll<HTMLElement>(
      "[data-node-id]",
    ) ?? []),
  ].map((card) => Number(card.dataset.nodeId));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  build = REFERENCE_WOLF_BUILD;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PassivePlanner", () => {
  it("shows a loading state and offers a page reload after an error", async () => {
    let fail: (error: Error) => void = () => {};
    const load = () =>
      new Promise<PassiveTreeIndex>((_, reject) => (fail = reject));
    await render({ load });
    expect(host.textContent).toContain("wird geladen");

    await act(async () => fail(new Error("offline")));
    const alert = host.querySelector<HTMLElement>('[role="alert"]')!;
    await click(buttonIn(alert, "Seite neu laden"));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it("shows six cards per group first and more on request", async () => {
    await render();
    expect(cardsIn("passive-group-multiSkill")).toBe(6);
    expect(cardsIn("passive-group-survival")).toBe(6);
    await click(find("passive-more-multiSkill")!);
    expect(cardsIn("passive-group-multiSkill")).toBe(18);
    expect(cardsIn("passive-group-survival")).toBe(6);
  });

  it("shows survival before damage with one group and level per goal", async () => {
    await render();
    const survival = find("passive-group-survival")!;
    const offense = find("passive-offense")!;
    expect(
      survival.compareDocumentPosition(offense) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(offense.contains(find("passive-skill-filter"))).toBe(true);
    expect(survival.contains(find("passive-skill-filter"))).toBe(false);
    expect(cardsIn("passive-group-survival-Life")).toBe(3);
    expect(cardsIn("passive-group-survival-Armour")).toBe(3);
    expect(cardsIn("passive-group-survival-general")).toBe(0);

    const life = () => find("passive-group-survival-Life")!;
    const ids = () =>
      [...life().querySelectorAll<HTMLElement>("[data-node-id]")].map(
        (card) => card.dataset.nodeId,
      );
    const before = ids();
    expect(life().querySelector('[data-level="open"]')).not.toBeNull();
    await click(buttonIn(life().querySelector("article")!, "Muss"));
    expect(life().querySelector('[data-level="thin"]')).not.toBeNull();
    expect(ids()).toEqual(before);
  });

  it.each([
    ["de", "noch dünn (1 geskillt)", "gut abgedeckt (1 geskillt, 1 gemerkt)", "Überleben: 1 gemerkt"],
    ["en", "still thin (1 allocated)", "well covered (1 allocated, 1 marked)", "Survival: 1 marked"],
  ] as const)(
    "tells allocated and marked notables of a goal apart (%s, #366)",
    async (locale, allocated, both, marked) => {
      const { meta } = REFERENCE_WOLF_BUILD;
      build = {
        ...REFERENCE_WOLF_BUILD,
        meta: { ...meta, importedNodeIds: [idOf("Devoted Protector")] },
      };
      await render({ locale });
      const armour = () => find("passive-group-survival-Armour")!.textContent;
      expect(armour()).toContain(allocated);

      build = setPassiveMark(build, idOf("Insulating Hide"), "must");
      await render({ locale });
      expect(armour()).toContain(both);
      expect(find("passive-route-balance")!.textContent).toContain(both);
      expect(find("passive-route-balance")!.textContent).toContain(marked);

      build = { ...build, meta: { ...meta, importedNodeIds: [] } };
      await render({ locale });
      expect(armour()).toContain(allocated.split(" (")[0]);
      expect(armour()).not.toContain(" (1 ");
    },
  );

  it.each([
    ["de", "Defensivziel aus deinem Build-Profil", "Allgemein nützlich"],
    ["en", "Defensive goal from your build profile", "Generally useful"],
  ] as const)(
    "describes each survival group on its own (%s)",
    async (locale, goalSubtitle, general) => {
      const header = () =>
        find("passive-group-survival")!.querySelector("header")!.textContent;
      await render({ locale });
      const title = header();
      expect(find("passive-group-survival-Life")!.textContent).toContain(goalSubtitle);
      expect(find("passive-group-survival-Armour")!.textContent).toContain(goalSubtitle);
      expect(find("passive-group-survival-general")!.textContent).not.toContain(goalSubtitle);

      build = { ...REFERENCE_WOLF_BUILD, focusTags: [] };
      await render({ locale });
      expect(header()).toBe(title);
      expect(header()).not.toContain(general);
      expect(host.textContent).not.toContain(goalSubtitle);
    },
  );

  it("opens and closes the generally useful group next to goals", async () => {
    await render();
    const general = () =>
      find("passive-group-survival-general") as HTMLDetailsElement;
    const summary = () => general().querySelector("summary")!;
    expect(general().open).toBe(false);
    expect(summary().textContent).toMatch(/^Allgemein nützlich \(\d+\)$/);

    await click(summary());
    expect(general().open).toBe(true);
    expect(cardsIn("passive-group-survival-general")).toBe(6);
    await click(find("passive-more-survival-general")!);
    expect(cardsIn("passive-group-survival-general")).toBe(18);

    await click(summary());
    expect(general().open).toBe(false);
    expect(cardsIn("passive-group-survival-general")).toBe(0);
  });

  it("follows the goals until the user toggles the generally useful group", async () => {
    build = { ...REFERENCE_WOLF_BUILD, focusTags: [] };
    await render();
    const general = () =>
      find("passive-group-survival-general") as HTMLDetailsElement;
    expect(general().open).toBe(true);
    expect(cardsIn("passive-group-survival-general")).toBe(6);

    build = REFERENCE_WOLF_BUILD;
    await render();
    expect(general().open).toBe(false);
  });

  it("marks, changes the level, and removes a mark without rating again", async () => {
    await render();
    const card = () => find(`passive-card-${SPIRIT_OF_THE_WOLF}`)!;
    const points = () =>
      find(`passive-points-${SPIRIT_OF_THE_WOLF}`)!.textContent;
    const startPoints = points();
    expect(startPoints).toMatch(/^\+\d+ Punkte$/);

    await click(buttonIn(card(), "Muss"));
    expect(build.passivePlan?.marks).toEqual([
      { nodeId: SPIRIT_OF_THE_WOLF, priority: "must" },
    ]);
    expect(points()).toBe("Auf deiner Route");
    expect(find("passive-summary")!.textContent).toContain("1 gemerkt");
    expect(find("passive-summary")!.textContent).toContain(
      startPoints!.slice(1),
    );

    await click(buttonIn(card(), "Wäre schön"));
    expect(build.passivePlan?.marks[0]?.priority).toBe("nice");

    await click(buttonIn(card(), "Wäre schön"));
    expect(build.passivePlan?.marks ?? []).toEqual([]);
    expect(points()).toBe(startPoints);
    expect(discoverPassives).toHaveBeenCalledTimes(1);
  });

  it("restores marks after an export and import", async () => {
    const marked = setPassiveMark(build, SPIRIT_OF_THE_WOLF, "nice");
    const parsed = parseBuildPlanJson(serializeBuildPlanJson(marked));
    if (!parsed.ok) throw new Error("round trip failed");
    build = parsed.buildPlan;
    await render();
    expect(
      buttonIn(
        find(`passive-card-${SPIRIT_OF_THE_WOLF}`)!,
        "Wäre schön",
      ).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("filters by skill and always keeps survival", async () => {
    await render();
    const filter = find("passive-skill-filter")!;
    await click(filter.querySelectorAll("button")[3]!);
    expect(find("passive-group-skill-slot-shred")).not.toBeNull();
    expect(find("passive-group-skill-slot-pounce")).toBeNull();
    expect(cardsIn("passive-group-survival")).toBe(6);
  });

  it("explains missing conditions, harmed goals, and anoint-only notables", async () => {
    await render();
    const details = find("passive-would-fit")!;
    await act(async () => {
      (details as HTMLDetailsElement).open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    await settle();
    expect(
      find(`passive-card-${idOf("Hidden Forms")}`)!.textContent,
    ).toContain("Nur mit der Aszendenz Oracle.");

    await search("Grace of the Ancestors");
    const card = find(`passive-card-${idOf("Grace of the Ancestors")}`)!;
    expect(card.textContent).toContain("Nur per Salbung");
    expect(card.textContent).toContain("Melancholy · Envy · Fear");
    expect(
      card.querySelector('[data-testid^="passive-points-"]'),
    ).toBeNull();

    await search("Chaos Inoculation");
    expect(host.textContent).toContain("Senkt dein");
  });

  it("guides an empty build to skills and goals and still suggests survival", async () => {
    build = {
      ...REFERENCE_WOLF_BUILD,
      focusTags: [],
      profilePriorities: undefined,
      skillSlots: [],
    };
    await render({ locale: "en" });
    expect(find("passive-skill-filter")).toBeNull();
    await click(buttonIn(find("passive-no-skills")!, "Go to Macro Board"));
    await click(buttonIn(find("passive-no-goals")!, "Pick a defensive goal"));
    expect(onGoToMacroBoard).toHaveBeenCalledOnce();
    expect(onGoToProfile).toHaveBeenCalledOnce();
    expect(cardsIn("passive-group-survival")).toBe(6);
  });
});

describe("PassivePlanner search", () => {
  it("replaces the suggestions with judged hits and restores them exactly", async () => {
    await render();
    await click(find("passive-more-multiSkill")!);
    await click(find("passive-group-survival-general")!.querySelector("summary")!);
    const filter = find("passive-skill-filter")!;
    await click(filter.querySelectorAll("button")[1]!);
    const suggestions = () =>
      [...host.querySelectorAll<HTMLElement>("[data-node-id]")].map(
        (card) => card.dataset.nodeId,
      );
    const before = suggestions();

    await search("Spirit of the Wolf");
    expect(find("passive-offense")).toBeNull();
    expect(find("passive-group-survival")).toBeNull();
    expect(hitIds()).toEqual([SPIRIT_OF_THE_WOLF]);
    const card = find(`passive-card-${SPIRIT_OF_THE_WOLF}`)!;
    expect(card.querySelector('[data-verdict="fits"]')!.textContent).toContain(
      "Passt gut",
    );
    expect(card.textContent).toContain("Stärkt ");
    expect(find(`passive-points-${SPIRIT_OF_THE_WOLF}`)!.textContent).toMatch(
      /^\+\d+ Punkte$/,
    );

    await click(host.querySelector<HTMLElement>('[aria-label="Suche leeren"]')!);
    expect(searchInput().value).toBe("");
    expect(document.activeElement).toBe(searchInput());
    expect(suggestions()).toEqual(before);
  });

  it("explains in suggestions and search when a bonus only works on some enemies", async () => {
    await render();
    const texts = () =>
      [...host.querySelectorAll('[data-testid="passive-enemy-state"]')].map(
        (element) => element.textContent,
      );
    expect(texts().length).toBeGreaterThan(0);

    await search("Spirit of the Bear");
    expect(texts()).toEqual([
      "◐ „50% erhöhter Schaden gegen immobilisierte Gegner, während Ihr verwandelt seid“ wirkt nur bei immobilisierten Gegnern. Dafür sorgen Mondangriff und Arktisches Geheul (Einfrieren).",
    ]);
  });

  it("shows in the tooltip what more increased damage adds, once there is a route (#279)", async () => {
    const bear = idOf("Spirit of the Bear");
    const readGains = async () => {
      const trigger = find(`passive-notable-trigger-${bear}`)!;
      await act(async () => trigger.focus());
      const tooltip = document.querySelector(
        `[data-testid="passive-notable-tooltip-${bear}"]`,
      )!;
      expect(tooltip.textContent).toContain("Betäubungsaufbau");
      const text = tooltip.querySelector(
        '[data-testid="passive-damage-gains"]',
      )?.textContent;
      await act(async () => trigger.blur());
      return text;
    };
    await render();
    await search("Spirit of the Bear");
    expect(await readGains()).toBeUndefined();

    build = setPassiveMark(build, SPIRIT_OF_THE_WOLF, "must");
    await render();
    const gains = await readGains();
    expect(gains).toMatch(
      /Zerfetzen.*: höchstens rund \d+ % mehr Schaden bei immobilisierten Gegnern\. Deine Route gibt dafür/,
    );
    expect(gains).toContain("Weitere Boni");
    // The card itself stays short.
    expect(find(`passive-card-${bear}`)!.textContent).not.toContain("höchstens");
  });

  it("does not search for blank input", async () => {
    await render();
    await search("   ");
    expect(find("passive-search-results")).toBeNull();
    expect(find("passive-offense")).not.toBeNull();
    expect(find("passive-search-count")!.textContent).toBe("");
  });

  it("shows six hits first, announces the count, and moves the focus on", async () => {
    await render();
    await search("st");
    const count = Number.parseInt(find("passive-search-count")!.textContent!, 10);
    expect(count).toBeGreaterThan(18);
    expect(find("passive-search-count")!.getAttribute("role")).toBe("status");
    expect(hitIds()).toHaveLength(6);
    await click(find("passive-more-search")!);
    expect(hitIds()).toHaveLength(18);
    expect((document.activeElement as HTMLElement).dataset.nodeId).toBe(
      String(hitIds()[6]),
    );
    await search("str");
    expect(hitIds()).toHaveLength(6);
  });

  it.each([
    ["de", "Keine Treffer", "Durchsucht werden nur Namen"],
    ["en", "No results", "Only names are searched"],
  ] as const)("explains an empty result (%s)", async (locale, count, hint) => {
    await render({ locale });
    await search("xyzzy");
    expect(find("passive-search-count")!.textContent).toBe(count);
    expect(find("passive-search-results")!.textContent).toContain(hint);
    expect(find("passive-search-results")!.textContent).toContain("xyzzy");
  });

  it.each([
    ["de", "Allgemein nützlich", "Verbessert Mana."],
    ["en", "Generally useful", "Improves Mana."],
  ] as const)("only finds generally useful passives by name (#271, %s)", async (locale, label, reason) => {
    const refocus = idOf("Refocus");
    await render({ locale });
    expect(find(`passive-card-${refocus}`)).toBeNull();
    await search("refocus");
    const card = find(`passive-card-${refocus}`)!;
    expect(card.querySelector('[data-verdict="useful"]')!.textContent).toContain(label);
    expect(card.textContent).toContain(reason);
  });

  it("marks a hit with a bad verdict without moving it or losing the focus", async () => {
    await render();
    await search("st");
    const before = hitIds();
    const nodeId = before[3]!;
    const button = buttonIn(find(`passive-card-${nodeId}`)!, "Muss");
    button.focus();
    await click(button);
    expect(build.passivePlan?.marks).toEqual([{ nodeId, priority: "must" }]);
    expect(find(`passive-card-${nodeId}`)!.dataset.marked).toBe("must");
    expect(hitIds()).toEqual(before);
    expect(document.activeElement).toBe(button);
    await click(button);
    expect(build.passivePlan?.marks ?? []).toEqual([]);
    expect(hitIds()).toEqual(before);
    expect(document.activeElement).toBe(button);
  });

  it("names drawbacks and harmed goals and recognizes allocated passives", async () => {
    const inoculation = idOf("Chaos Inoculation");
    build = {
      ...REFERENCE_WOLF_BUILD,
      meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds: [inoculation] },
    };
    await render();
    await search("chaos inoculation");
    expect(find(`passive-card-${inoculation}`)!.textContent).toContain(
      "Senkt dein Leben",
    );
    expect(find(`passive-points-${inoculation}`)!.textContent).toBe(
      "Schon geskillt",
    );
    await search("mind over matter");
    expect(find("passive-search-results")!.textContent).toContain("Nachteil: Schaden kostet");
  });

  it.each([
    ["de", "Würde passen, wenn …", "Passt, wenn: Deine Ausrüstung", "Nachteil: Du weichst"],
    ["en", "Would fit if …", "Fits if: Your equipment", "Drawback: You no longer evade"],
  ] as const)(
    "explains passives that change a rule (%s, #272)",
    async (locale, verdict, fitsWhen, drawback) => {
      await render({ locale });
      await search("iron reflexes");
      const text = find("passive-search-results")!.textContent;
      for (const part of [verdict, fitsWhen, drawback]) expect(text).toContain(part);
      expect(text).not.toMatch(/deuten|cannot interpret/);
    },
  );

  it("points to the macro board instead of rejecting without skills", async () => {
    build = { ...REFERENCE_WOLF_BUILD, skillSlots: [] };
    await render();
    await search("st");
    expect(host.querySelector('[data-verdict="noFit"]')).toBeNull();
    await click(find("passive-search-no-skills")!.querySelector("button")!);
    expect(onGoToMacroBoard).toHaveBeenCalledOnce();
  });
});
