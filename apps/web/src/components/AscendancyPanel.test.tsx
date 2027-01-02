// @vitest-environment jsdom
import {
  adoptGrantedSkill,
  assessAscendancies,
  buildPassiveTreeIndex,
  createProfilePlausibilityCatalogIndex,
  setAscendancyPick,
  stripStatTextMarks,
  updateBuildPlanMeta,
  type BuildPlan,
  type PassiveTreeIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_CLASSES, POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { getUiMessages } from "../i18n/messages";
import { AscendancyPanel } from "./AscendancyPanel";
import { BuildProfileCard } from "./BuildProfileCard";
import { SkillNamesProvider } from "./GameText";

vi.mock("@poe2-planner/domain", async (importOriginal) => {
  const original = await importOriginal<typeof import("@poe2-planner/domain")>();
  return {
    ...original,
    assessAscendancies: vi.fn(original.assessAscendancies),
    assessAscendancy: vi.fn(original.assessAscendancy),
  };
});

const tree = buildPassiveTreeIndex(POE2_TREE);
const idOf = (name: string, ascendancyName: string) =>
  POE2_TREE.nodes.find(
    (node) => node.name === name && node.ascendancyName === ascendancyName,
  )!.id;
const PATHS = idOf("Converging Paths", "Oracle");
const EXIT = POE2_TREE.nodes.find(
  (node) =>
    node.ascendancyName === "Oracle" && node.localizedName?.de === "Erzwungener Ausgang",
)!.id;

const withoutAscendancy = updateBuildPlanMeta(REFERENCE_WOLF_BUILD, { ascendancyName: null });
const oracle = updateBuildPlanMeta(REFERENCE_WOLF_BUILD, { ascendancyName: "Oracle" });

let host: HTMLElement;
let root: Root;
let build: BuildPlan;

const find = (testId: string) => host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const buttonWith = (label: string, scope: ParentNode = host) =>
  [...scope.querySelectorAll("button")].find(
    (button) => (button.getAttribute("aria-label") ?? button.textContent) === label,
  )!;
async function settle() {
  await act(() => new Promise((done) => setTimeout(done, 5)));
}
async function click(element: HTMLElement) {
  await act(async () => {
    element.focus();
    element.click();
  });
  await settle();
}

function Panel({ locale }: { readonly locale: SupportedLocale }) {
  return (
    <AscendancyPanel
      build={build}
      tree={tree}
      skills={POE2_SKILLS}
      supports={POE2_SUPPORTS}
      passives={POE2_PASSIVES}
      skillNameBySlotId={
        new Map(
          build.skillSlots.map((slot) => [
            slot.id,
            POE2_SKILLS.find(({ id }) => id === slot.skillId)!.name,
          ]),
        )
      }
      locale={locale}
      onUpdateBuild={(update) => {
        build = update(build);
        root.render(<Panel locale={locale} />);
      }}
      onAdoptSkill={(skill) => {
        build = adoptGrantedSkill(build, "granted", skill);
        root.render(<Panel locale={locale} />);
      }}
      onGoToMacroBoard={() => {}}
    />
  );
}
async function renderPanel(plan: BuildPlan, locale: SupportedLocale = "de") {
  build = plan;
  await act(async () => root.render(<Panel locale={locale} />));
}
const HEIST = idOf("The Grand Heist", "Infiltrator");
const PERFECTION = 15108;
const nodeOrder = () =>
  [...host.querySelectorAll<HTMLElement>("[data-testid^='ascendancy-node-']")].map(
    (node) => node.dataset.testid,
  );
const pickedNames = () =>
  [...find("ascendancy-picks")!.children].map((item) => item.getAttribute("data-focus-item"));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  Element.prototype.scrollIntoView ??= () => {};
  window.scrollTo = (() => {}) as typeof window.scrollTo;
  host = document.body.appendChild(document.createElement("div"));
  const reactRoot = createRoot(host);
  root = {
    render: (children) =>
      reactRoot.render(<SkillNamesProvider skills={POE2_SKILLS}>{children}</SkillNamesProvider>),
    unmount: () => reactRoot.unmount(),
  };
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("comparison of ascendancies (#321)", () => {
  it.each(["de", "en"] as const)("shows neither suggestion nor score (%s)", async (locale) => {
    const warrior: BuildPlan = {
      ...updateBuildPlanMeta(withoutAscendancy, { className: "Warrior" }),
      focusTags: ["Melee", "Physical", "Fire", "Armour", "Life"],
      skillSlots: ["MoltenBlast", "Earthquake", "Sunder", "InfernallCry"].map((skillId) => ({
        id: skillId,
        skillId,
        role: "payoff",
        variants: [],
      })),
    };
    const { suggestion, ascendancies } = assessAscendancies({
      tree,
      buildPlan: warrior,
      catalog: { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
    });
    // The domain does have an opinion about this build.
    expect(suggestion.kind).toBe("suggested");
    vi.clearAllMocks();

    await renderPanel(warrior, locale);
    expect(assessAscendancies).not.toHaveBeenCalled();
    const text = host.textContent!;
    expect(text).not.toMatch(
      /vorschlag|vorgeschlagen|empf(ehl|ohl)|punktzahl|suggest|recommend|score|\bbest\b|beste/i,
    );
    for (const { score } of ascendancies) {
      if (!Number.isInteger(score)) expect(text).not.toContain(String(score));
    }
    // No count of fitting nodes.
    expect(text).not.toMatch(/\d+ (von \d+ )?(passende|Knoten|fitting|nodes)/i);
    // All cards look the same and stand in the order of the game data.
    const cards = [...host.querySelectorAll("article")];
    expect(cards.map(({ dataset }) => dataset.testid)).toEqual(
      POE2_CLASSES.find(({ name }) => name === "Warrior")!.ascendancies.map(
        (name) => `ascendancy-card-${name}`,
      ),
    );
    expect(new Set(cards.map(({ className }) => className)).size).toBe(1);
    expect(
      new Set([...host.querySelectorAll("[data-choose]")].map((b) => b.className)).size,
    ).toBe(1);
  });

  it("keeps ascendancies and nodes in an order that ignores the build", async () => {
    await renderPanel(withoutAscendancy);
    const cardsOf = () =>
      [...host.querySelectorAll("article")].map(({ dataset }) => dataset.testid);
    const cards = cardsOf();
    const order = nodeOrder();
    await renderPanel({
      ...withoutAscendancy,
      focusTags: ["Fire", "Spell", "Totem", "EnergyShield"],
      profilePriorities: undefined,
      skillSlots: [{ id: "a", skillId: "FrostBomb", role: "payoff", variants: [] }],
    } as BuildPlan);
    expect(cardsOf()).toEqual(cards);
    // Useful nodes stand before the others, but each group keeps the order.
    expect(new Set(nodeOrder())).toEqual(new Set(order));
    for (const list of host.querySelectorAll("article ul")) {
      const points = [
        ...list.querySelectorAll<HTMLElement>(":scope > li > [data-testid^='ascendancy-node-']"),
      ].map((node) => Number(/(\d) Punkte/.exec(node.textContent!)![1]));
      expect(points).toEqual([...points].sort((a, b) => a - b));
    }
  });

  it("shows reasons, granted skills, ways, and the original text of nodes without a use", async () => {
    await renderPanel(withoutAscendancy);
    const shaman = find("ascendancy-card-Shaman")!;
    expect(shaman.textContent).toContain("Stärkt ");
    expect(shaman.textContent).toContain("Gibt dir den Skill Apokalypse");
    expect(shaman.textContent).toContain("Der Weg führt über");

    // Turning of the Seasons only helps skills that deal damage.
    await renderPanel({
      ...withoutAscendancy,
      skillSlots: [{ id: "a", skillId: "Despair", role: "payoff", variants: [] }],
    } as BuildPlan);
    const others = find("ascendancy-card-Shaman")!.querySelector('[data-testid="ascendancy-other-nodes"]')!;
    expect(others.querySelector("summary")!.textContent).toBe("Ohne Nutzen für deinen Build");
    const unused = others.querySelector('[data-status="noFit"]')!;
    expect(unused.querySelector("ul")!.textContent!.length).toBeGreaterThan(5);
    expect(unused.querySelector("details")).toBeNull();
  });

  it("explains a granted skill wherever its stat line stands (#382)", async () => {
    await renderPanel(withoutAscendancy);
    const node = find(`ascendancy-node-${idOf("Bringer of the Apocalypse", "Shaman")}`)!;
    const tooltips = () => document.querySelectorAll("[data-testid='skill-name-tooltip-Apocalypse']");
    const expectExplained = async (trigger: HTMLElement) => {
      await click(trigger);
      expect(tooltips()).toHaveLength(1);
      const text = tooltips()[0]!.textContent!;
      expect(text).toContain("Apokalypse");
      expect(text).toContain("Build Glory by Hitting enemies");
      expect(text).toContain("Dauer der Apokalypse beträgt 12 Sekunden");
      await click(trigger);
      await act(async () => trigger.blur());
      expect(tooltips()).toHaveLength(0);
    };
    const triggerIn = (scope: ParentNode) =>
      scope.querySelector<HTMLElement>("[data-testid='skill-name-trigger-Apocalypse']")!;

    const line = [...node.querySelectorAll("li")].find(
      ({ textContent }) => textContent === "Gewährt Fertigkeit: Apokalypse",
    )!;
    await expectExplained(triggerIn(line));
    await expectExplained(triggerIn(node.querySelector("[data-testid='ascendancy-granted-skill']")!));

    await click(node.querySelector<HTMLElement>("[data-testid^='passive-notable-trigger-']")!);
    const card = document.querySelector("[data-testid^='passive-notable-tooltip-']")!;
    expect(card.textContent).toContain("Gewährt Fertigkeit: Apokalypse");
    await click(triggerIn(card));
    expect(tooltips()).toHaveLength(1);
    expect(card.isConnected).toBe(true);
  });

  it("only leaves skills without data unexplained (#382)", async () => {
    const plain = new Set<string>();
    for (const { name, ascendancies } of POE2_CLASSES) {
      if (ascendancies.length === 0) continue;
      await renderPanel(
        updateBuildPlanMeta(withoutAscendancy, { className: name, ascendancyName: null }),
      );
      for (const line of host.querySelectorAll('[data-testid^="ascendancy-node-"] ul > li')) {
        // Skills without data keep their English name.
        const name = /^Gewährt Fertigkeit: (.+)$/.exec(line.textContent!)?.[1];
        if (name && !line.querySelector("button")) plain.add(`Grants Skill: ${name}`);
      }
    }
    expect([...plain].filter((line) => POE2_TREE.grantedSkills![line])).toEqual([]);
    expect(plain.size).toBeGreaterThan(0);
    expect(plain.size).toBeLessThan(10);
  });

  it("gives every node a clear answer (#375)", async () => {
    await renderPanel(withoutAscendancy);
    for (const name of ["Shaman", "Oracle"]) {
      const card = find(`ascendancy-card-${name}`)!;
      expect(card.querySelector('[data-status="open"]')).toBeNull();
      expect(card.textContent).not.toMatch(/Wirkung offen|Planer|keines deiner Defensivziele/);
    }
    expect(find("ascendancy-node-61983")!.textContent).toContain("Allgemein nützlich");
    const sacredFlow = find("ascendancy-node-16204")!.textContent!;
    expect(sacredFlow).toMatch(/Schafft Willen für \S/);
    expect(sacredFlow).toContain("Leere Phiolen-Plätze");
  });

  it("explains an option that grants an item instead of stat lines (#341)", async () => {
    const infiltrator = updateBuildPlanMeta(withoutAscendancy, {
      className: "Shadow",
      ascendancyName: "Infiltrator",
    });
    await renderPanel({
      ...infiltrator,
      skillSlots: [{ id: "a", skillId: "WhirlingBlades", role: "payoff", variants: [] }],
    });
    const node = find(`ascendancy-node-${HEIST}-${PERFECTION}`)!;
    expect(node.dataset.status).toBe("partial");
    expect(node.textContent).toContain("Du spießt Gegner oft auf.");
    // There is no original text to unfold.
    expect(node.querySelector("details")).toBeNull();
  });

  it("says that the notes only follow the goals while there are no skills", async () => {
    await renderPanel({ ...withoutAscendancy, skillSlots: [], focusTags: ["Cold"] });
    expect(find("ascendancy-no-skills")!.textContent).toContain(
      "richten sich bisher nur nach deinem Ziel Kälte",
    );
    expect(host.querySelectorAll("[data-choose]")).toHaveLength(2);
    await renderPanel(withoutAscendancy);
    expect(find("ascendancy-no-skills")).toBeNull();
  });

  it("chooses only on click and writes the field of the profile", async () => {
    await renderPanel(withoutAscendancy);
    expect(build.meta.ascendancyName).toBeUndefined();
    await click(buttonWith("Oracle wählen"));
    expect(build.meta.ascendancyName).toBe("Oracle");
    expect(find("ascendancy-points")!.textContent).toBe("0 von 8 Punkten geplant");
  });

  it("names lost nodes before a change and changes only after a yes", async () => {
    await renderPanel(setAscendancyPick(oracle, PATHS));
    await click(buttonWith("Aszendenzen vergleichen"));
    await click(buttonWith("Shaman wählen"));
    expect(find("ascendancy-lost-nodes")!.textContent).toContain("Konvergierende Wege");
    expect(build.meta.ascendancyName).toBe("Oracle");

    await click(buttonWith("Nicht wechseln"));
    expect(find("ascendancy-change-notice")).toBeNull();
    expect(build.meta.ascendancyName).toBe("Oracle");
    expect(document.activeElement).toBe(buttonWith("Shaman wählen"));

    await click(buttonWith("Shaman wählen"));
    await click(buttonWith("Wechseln"));
    expect(build.meta.ascendancyName).toBe("Shaman");
    // Saved for changing back, but not part of this plan.
    expect(build.ascendancyPlan!.picks).toEqual([{ nodeId: PATHS }]);
    expect(pickedNames()).toEqual([]);
  });
});

describe("plan of ascendancy points (#321)", () => {
  it("marks, orders, and removes nodes and shows the state after 2, 4, 6, and 8 points", async () => {
    await renderPanel(oracle);
    await click(buttonWith("Erzwungener Ausgang merken, 4 Punkte"));
    await click(buttonWith("Konvergierende Wege merken, 2 Punkte"));
    expect(find("ascendancy-points")!.textContent).toBe("6 von 8 Punkten geplant");
    const stage = (points: number) => find(`ascendancy-stage-${points}`)!.textContent!;
    expect(stage(4)).toContain("Erzwungener Ausgang");
    expect(stage(6)).toContain("Konvergierende Wege");
    expect(stage(8)).toContain("Noch frei");
    expect(find(`ascendancy-node-${idOf("The Lesser Harm", "Oracle")}`)!.textContent).toContain(
      "Liegt schon auf deinem Weg",
    );

    await click(buttonWith("Konvergierende Wege früher nehmen"));
    expect(pickedNames()).toEqual([String(PATHS), String(EXIT)]);
    expect(stage(2)).toContain("Konvergierende Wege");
    // Already first, so the focus moves to the other arrow.
    expect(document.activeElement).toBe(buttonWith("Konvergierende Wege später nehmen"));

    await click(buttonWith("Erzwungener Ausgang entfernen", find("ascendancy-picks")!));
    expect(build.ascendancyPlan!.picks).toEqual([{ nodeId: PATHS }]);
    expect(stage(4)).toContain("Noch frei");
  });

  it("offers no node that costs more than the points left", async () => {
    await renderPanel(oracle);
    for (;;) {
      const next = [...host.querySelectorAll("button")].find((button) =>
        button.textContent!.startsWith("Merken"),
      );
      if (!next) break;
      await click(next);
    }
    expect(find("ascendancy-points")!.textContent).toBe("8 von 8 Punkten geplant");
    expect(host.textContent).toContain("So viele hast du nicht mehr frei.");
    expect(
      [...find("ascendancy-picks")!.children].every(
        (item) => (item as HTMLElement).dataset.status === "planned",
      ),
    ).toBe(true);
  });

  it("switches between options of the same notable", async () => {
    const duelist = updateBuildPlanMeta(withoutAscendancy, {
      className: "Duelist",
      ascendancyName: "Master at Arms",
    });
    await renderPanel(duelist, "en");
    const options = () =>
      [...host.querySelectorAll("button")].filter((button) =>
        /^Mark Pit Fighter|^Mark Blackguard|^Switch to the option/.test(
          button.getAttribute("aria-label") ?? "",
        ),
      );
    await click(options()[0]!);
    const [pick] = build.ascendancyPlan!.picks;
    expect(pick!.choiceId).toBeDefined();
    await click(
      options().find((button) => button.getAttribute("aria-label")!.startsWith("Switch"))!,
    );
    expect(build.ascendancyPlan!.picks).toHaveLength(1);
    expect(build.ascendancyPlan!.picks[0]).toMatchObject({ nodeId: pick!.nodeId });
    expect(build.ascendancyPlan!.picks[0]!.choiceId).not.toBe(pick!.choiceId);
  });
});

describe("skills granted by planned nodes (#324)", () => {
  const BRINGER = idOf("Bringer of the Apocalypse", "Shaman");
  const ADOPT = "Apokalypse ins Makro-Board übernehmen";
  const isOnBoard = () => build.skillSlots.some(({ skillId }) => skillId === "Apocalypse");
  const ungranted = () => find("ascendancy-ungranted-skills");

  it("offers the skill only at a planned node, and only once", async () => {
    await renderPanel(REFERENCE_WOLF_BUILD);
    expect(buttonWith(ADOPT)).toBeUndefined();
    await renderPanel(setAscendancyPick(REFERENCE_WOLF_BUILD, BRINGER));
    expect(isOnBoard()).toBe(false);

    await click(buttonWith(ADOPT));
    expect(isOnBoard()).toBe(true);
    expect(buttonWith(ADOPT)).toBeUndefined();
    expect(find(`ascendancy-node-${BRINGER}`)!.textContent).toContain(
      "Du hast ihn schon eingeplant.",
    );
    // The clicked button is gone, the node keeps the focus.
    expect(find(`ascendancy-node-${BRINGER}`)!.contains(document.activeElement)).toBe(true);
    expect(ungranted()).toBeNull();
  });

  it("points out the skill when its node leaves the plan, and keeps it", async () => {
    await renderPanel(setAscendancyPick(REFERENCE_WOLF_BUILD, BRINGER));
    await click(buttonWith(ADOPT));
    await click(
      find("ascendancy-picks")!.querySelector<HTMLElement>("[data-focus-item] button:last-child")!,
    );
    expect(ungranted()!.textContent).toContain("Apokalypse");
    expect(isOnBoard()).toBe(true);
  });

  it("names the skill before the ascendancy changes", async () => {
    await renderPanel(setAscendancyPick(REFERENCE_WOLF_BUILD, BRINGER));
    await click(buttonWith(ADOPT));
    await click(buttonWith("Aszendenzen vergleichen"));
    await click(buttonWith("Oracle wählen"));
    expect(find("ascendancy-ungranted-after")!.textContent).toContain("bleibt Apokalypse");
    await click(buttonWith("Wechseln"));
    expect(ungranted()).not.toBeNull();
    expect(isOnBoard()).toBe(true);
  });

  it("does not offer a skill that the catalog lacks", async () => {
    const ritualist = updateBuildPlanMeta(REFERENCE_WOLF_BUILD, {
      className: "Huntress",
      ascendancyName: "Ritualist",
    });
    const node = idOf("Devotion to the King", "Ritualist");
    await renderPanel(setAscendancyPick(ritualist, node));
    expect(find(`ascendancy-node-${node}`)!.textContent).toContain("Queen's Procession");
    expect(find(`ascendancy-node-${node}`)!.textContent).not.toContain("Skill ins Makro-Board");
    // A node on the way is planned as well.
    const onPath = idOf("As the Whispers Demand", "Ritualist");
    expect(find(`ascendancy-node-${onPath}`)!.textContent).toContain("Skill ins Makro-Board");
  });
});

describe("change of class or ascendancy in the profile (#321)", () => {
  const catalog = createProfilePlausibilityCatalogIndex({
    skills: POE2_SKILLS,
    supports: POE2_SUPPORTS,
  });
  const noop = () => {};
  async function renderProfile(
    plan: BuildPlan,
    loadTree: () => Promise<PassiveTreeIndex> = () => Promise.resolve(tree),
  ) {
    build = plan;
    const draw = () =>
      root.render(
        <BuildProfileCard
          build={build}
          isSaved
          catalog={catalog}
          classes={POE2_CLASSES}
          locale="de"
          messages={getUiMessages("de")}
          loadTree={loadTree}
          onGoToBoard={noop}
          onGoToAscendancies={noop}
          onUpdateMeta={(patch) => {
            build = updateBuildPlanMeta(build, patch);
            draw();
          }}
          onUpdateProfile={noop}
          onDuplicateBuild={noop}
          onExportBuild={noop}
          onDeleteBuild={noop}
        />,
      );
    await act(async () => draw());
  }
  async function select(id: string, value: string) {
    const field = host.querySelector<HTMLSelectElement>(`#${id}`)!;
    await act(async () => {
      field.value = value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    return field;
  }

  it("offers to decide later and points to the comparison without promising a suggestion", async () => {
    await renderProfile(withoutAscendancy);
    expect(host.querySelector("#profile-build-ascendancy")!.textContent).toContain(
      "Später entscheiden",
    );
    const hint = host.querySelector("#profile-ascendancy-hint")!.textContent!;
    expect(hint).toContain("Passiver Baum");
    expect(hint).not.toMatch(/vorschl|empf/i);
  });

  it("changes at once without planned nodes", async () => {
    const loadTree = vi.fn(() => Promise.resolve(tree));
    await renderProfile(oracle, loadTree);
    await select("profile-build-ascendancy", "Shaman");
    expect(build.meta.ascendancyName).toBe("Shaman");
    expect(loadTree).not.toHaveBeenCalled();
  });

  it("shows the lines of the planned nodes in German (#207)", async () => {
    const { id, stats } = tree.dataset.nodes.find(
      (node) =>
        node.ascendancyName === "Oracle" &&
        node.ascendancyNotable &&
        !node.choices &&
        stripStatTextMarks(tree.dataset.germanStatTexts?.[node.stats[0]!] ?? "") !== "",
    )!;
    await renderProfile(setAscendancyPick(oracle, id));
    await select("profile-build-ascendancy", "Shaman");
    await click(find(`passive-notable-trigger-${id}`)!);
    const tooltip = document.querySelector(`[data-testid="passive-notable-tooltip-${id}"]`)!;
    expect(tooltip.textContent).toContain(
      stripStatTextMarks(tree.dataset.germanStatTexts![stats[0]!]!),
    );
  });

  it("asks before planned nodes drop out, for ascendancy and class", async () => {
    await renderProfile(setAscendancyPick(oracle, PATHS));
    const field = await select("profile-build-ascendancy", "Shaman");
    expect(find("ascendancy-lost-nodes")!.textContent).toContain("Konvergierende Wege");
    expect(field.value).toBe("Oracle");
    // The notice explains granted skills as well.
    await click(find(`passive-notable-trigger-${PATHS}`)!);
    expect(
      document.querySelector("[data-testid^='skill-name-trigger-']")!.textContent,
    ).toBe("Moment der Verwundbarkeit");
    await click(buttonWith("Nicht wechseln"));
    expect(document.activeElement).toBe(field);
    expect(build.meta.ascendancyName).toBe("Oracle");

    await select("profile-build-class", "Witch");
    expect(find("ascendancy-change-notice")!.textContent).toContain("Zur Klasse Witch wechseln?");
    await click(buttonWith("Wechseln"));
    expect(build.meta).toMatchObject({ className: "Witch" });
    expect(build.meta.ascendancyName).toBeUndefined();
  });

  it("names nodes that only change their effect", async () => {
    const node = POE2_TREE.nodes.find(
      ({ ascendancyName, ascendancyNotable, classVariants }) =>
        ascendancyName === "Lich" && ascendancyNotable && classVariants?.["Abyssal Lich"],
    )!;
    const lich = updateBuildPlanMeta(withoutAscendancy, {
      className: "Witch",
      ascendancyName: "Lich",
    });
    await renderProfile(setAscendancyPick(lich, node.id));
    await select("profile-build-ascendancy", "Abyssal Lich");
    expect(find("ascendancy-changed-nodes")).not.toBeNull();
    expect(find("ascendancy-lost-nodes")).toBeNull();
  });

  it("asks as well if the tree cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(noop);
    await renderProfile(setAscendancyPick(oracle, PATHS), () =>
      Promise.reject(new Error("offline")),
    );
    await select("profile-build-ascendancy", "Shaman");
    expect(find("ascendancy-change-notice")!.textContent).toContain("konnte der Planer nicht laden");
    expect(build.meta.ascendancyName).toBe("Oracle");
  });

  it("does not change another build that was opened while the tree was loading", async () => {
    let finish: (loaded: PassiveTreeIndex) => void = () => {};
    const loadTree = () => new Promise<PassiveTreeIndex>((done) => (finish = done));
    const shamanPick = idOf("Reactive Growth", "Shaman");
    // Nothing would drop out, so the change needs no question.
    await renderProfile(setAscendancyPick(oracle, shamanPick), loadTree);
    await select("profile-build-ascendancy", "Shaman");
    await renderProfile({ ...oracle, id: "other" }, loadTree);
    await act(async () => finish(tree));
    await settle();
    expect(build).toMatchObject({ id: "other", meta: { ascendancyName: "Oracle" } });
    expect(find("ascendancy-change-notice")).toBeNull();
  });
});
