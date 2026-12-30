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
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { discoverPassives } from "../state/passive-discovery";
import { PassivePlanner } from "./PassivePlanner";

vi.mock("../state/passive-discovery", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../state/passive-discovery")>();
  return { ...original, discoverPassives: vi.fn(original.discoverPassives) };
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
      locale={locale}
      onMark={(nodeId, priority) => {
        build = setPassiveMark(build, nodeId, priority);
        root.render(<Harness locale={locale} load={load} />);
      }}
      onPointLimit={() => {}}
      onGoToProfile={onGoToProfile}
      onGoToMacroBoard={onGoToMacroBoard}
      loadTree={load}
      onReload={onReload}
    />
  );
}

/** Lets the tree promise and the deferred route tasks finish. */
async function settle() {
  for (let i = 0; i < 4; i += 1) {
    await act(() => new Promise((done) => setTimeout(done, 5)));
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

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  build = REFERENCE_WOLF_BUILD;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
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

    const kaomsBlessing = `passive-card-${idOf("Kaom's Blessing")}`;
    const isShown = () =>
      find(kaomsBlessing) !== null &&
      host.textContent!.includes("Senkt dein");
    for (let more = 0; more < 60 && !isShown(); more += 1) {
      const button = host.querySelector<HTMLElement>(
        '[data-testid^="passive-more-"]',
      );
      if (!button) break;
      await act(async () => button.click());
    }
    expect(host.textContent).toContain("Senkt dein");
    const blessing = find(kaomsBlessing)!;
    expect(blessing.textContent).toContain("Nur per Salbung");
    expect(blessing.textContent).toContain("Ferocity · Fear · Isolation");
    expect(
      blessing.querySelector('[data-testid^="passive-points-"]'),
    ).toBeNull();
  }, 30_000);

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
