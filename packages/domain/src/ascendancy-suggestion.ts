import {
  assessAscendancyNodes,
  type AscendancyNodeFit,
  type AssessAscendancyInput,
} from "./ascendancy-fit.js";
import { MAX_ASCENDANCY_POINTS, planAscendancyPoints } from "./ascendancy-points.js";
import {
  createRelevanceRating,
  dealsDamage,
  weighSkills,
  type NotableRelevance,
} from "./ascendancy-relevance.js";
import type { AscendancyPick, BuildPlan } from "./build-plan-types.js";
import { resolveSlotMechanics } from "./combo-graph.js";
import type { ComboCatalog } from "./combo-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import { buildSlotProfiles } from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import type { SurvivalPillar } from "./passive-survival.js";

// ---------------------------------------------------------------------------
// Public Contract (#319)
// ---------------------------------------------------------------------------

/** With fewer different skills, the suggestion is only a first one. The reason is in the PR of #319. */
export const MIN_SKILLS_FOR_SETTLED_SUGGESTION = 4;

/** As in `buildSlotProfiles`: main skills have 2. */
const SIDE_SKILL_WEIGHT = 1;

/** From this share of open notables on, the suggestion says so. */
const MANY_OPEN_SHARE = 0.5;

/** What the selected notables of an ascendancy do for the build. */
export interface AscendancySupport {
  readonly slotIds: readonly string[];
  /** Goals of the profile. */
  readonly goals: readonly string[];
  readonly pillars: readonly SurvivalPillar[];
  /** Granted skills from the catalog that suit the build. */
  readonly grantedSkillIds: readonly string[];
}

export interface AscendancyFit {
  readonly ascendancyName: string;
  /** Every notable, and every option of it. */
  readonly nodes: readonly AscendancyNodeFit[];
  /** Notables that suit the build best and can be reached together. No recommended order. */
  readonly selection: readonly AscendancyPick[];
  /** Points of the selection, including the way to it. */
  readonly cost: number;
  /**
   * Only for comparing ascendancies of one build. How much the allocated notables are made for its
   * skills and goals (`ascendancy-relevance.ts`). Open notables add nothing.
   */
  readonly score: number;
  /** The part of the score that each skill of the build brings, by skill ID. */
  readonly scoreBySkill: ReadonlyMap<string, number>;
  /** At least one selected notable is made for skills or goals like those of the build. */
  readonly isTargeted: boolean;
  readonly support: AscendancySupport;
  readonly notableCount: number;
  /** Notables that the planner cannot judge in any option. They do not lower the score. */
  readonly openNodeIds: readonly number[];
  readonly hasManyOpenNodes: boolean;
}

/** What only this one of several equal ascendancies offers. */
export interface AscendancyDifference {
  readonly ascendancyName: string;
  readonly support: AscendancySupport;
  /**
   * Notables of the selection that the others do not have. If the selections are the same, all
   * notables that differ, e.g. between Lich and Abyssal Lich.
   */
  readonly picks: readonly AscendancyPick[];
}

export type AscendancySuggestion =
  | { readonly kind: "unknownClass" }
  /** The player has decided, so there is no other suggestion. */
  | { readonly kind: "chosen"; readonly ascendancyName: string }
  | { readonly kind: "needsDamageSkill"; readonly hasSkills: boolean }
  /**
   * The planner cannot justify a suggestion (#334).
   * - `nothingTargeted`: The notables it understands help nearly every build, or not this one.
   * - `tooClose`: One side skill more or less could make any ascendancy of the class the best one.
   */
  | {
      readonly kind: "notEnoughBasis";
      readonly reason: "nothingTargeted" | "tooClose";
      readonly manyOpenNodes: readonly string[];
    }
  | {
      readonly kind: "suggested";
      /** The best one first. More than one if a single side skill could decide between them. */
      readonly ascendancyNames: readonly string[];
      /** Only a first suggestion, because the build has few skills. */
      readonly isPreliminary: boolean;
      /** One entry per name if there are several, otherwise empty. */
      readonly differences: readonly AscendancyDifference[];
      /** Ascendancies of the class with many open notables, suggested or not. */
      readonly manyOpenNodes: readonly string[];
    };

export interface AssessAscendanciesResult {
  /** All ascendancies of the class in the order of the tree data, also if one is chosen. */
  readonly ascendancies: readonly AscendancyFit[];
  readonly suggestion: AscendancySuggestion;
}

// ---------------------------------------------------------------------------
// Best notables within the points
// ---------------------------------------------------------------------------

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** Below this, scores only differ by rounding. */
const EPSILON = 1e-9;

/**
 * What helps nearly every build, such as more life, only decides between notables that are equally
 * relevant. It is too small to outweigh a skill.
 */
const GENERAL_BONUS = 1e-4;

interface RatedNotable {
  readonly fit: AscendancyNodeFit;
  readonly relevance: NotableRelevance;
  /** Order for the selection. */
  readonly value: number;
}

function rateNotable(fit: AscendancyNodeFit, relevance: NotableRelevance): RatedNotable {
  const { status, survival } = fit;
  const general =
    (status === "fits" ? 2 : status === "partial" || status === "useful" ? 1 : 0) -
    (survival.conflictsWithGoals.length > 0 ? 1 : 0);
  return { fit, relevance, value: relevance.value + general * GENERAL_BONUS };
}

interface Selection {
  readonly notables: readonly RatedNotable[];
  readonly cost: number;
  readonly value: number;
}

const toPick = ({ nodeId, choiceId }: AscendancyNodeFit): AscendancyPick => ({
  nodeId,
  ...(choiceId !== undefined ? { choiceId } : {}),
});

/**
 * Tries all combinations of notables that help. A branch ends as soon as even the best remaining
 * notables, at one point each, could not beat the best selection so far.
 */
function selectNotables(
  tree: PassiveTreeIndex,
  ascendancyName: string,
  notables: readonly RatedNotable[],
): Selection {
  // The sort is stable, so equal notables stay in the order of the tree data.
  const candidates = notables
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value);
  const isFree = candidates.map(
    ({ fit }) => tree.getNodeById(fit.nodeId)?.freeAllocate === true,
  );

  /** Rates everything that is allocated, also a notable that is only on the way. */
  const evaluate = (picked: readonly RatedNotable[]): Selection | undefined => {
    const plan = planAscendancyPoints({
      tree,
      ascendancyName,
      picks: picked.map(({ fit }) => toPick(fit)),
    });
    if (plan.steps.some(({ status }) => status !== "planned")) return undefined;
    const allocatedIds = new Set(plan.nodes.map(({ nodeId }) => nodeId));
    const allocated = notables.filter(
      ({ fit: { nodeId, choiceId } }) =>
        allocatedIds.has(nodeId) &&
        (choiceId === undefined || plan.choiceIds.get(nodeId) === choiceId),
    );
    return {
      notables: [
        ...picked,
        ...allocated.filter((notable) => !picked.includes(notable) && notable.value !== 0),
      ],
      cost: plan.cost,
      value: allocated.reduce((sum, { value }) => sum + value, 0),
    };
  };

  let best: Selection = { notables: [], cost: 0, value: 0 };
  const visit = (index: number, current: Selection, picked: readonly RatedNotable[]) => {
    if (current.value > best.value + EPSILON) best = current;
    let bound = current.value;
    let points = MAX_ASCENDANCY_POINTS - current.cost;
    for (let i = index; i < candidates.length; i += 1) {
      if (!isFree[i]) {
        if (points === 0) continue;
        points -= 1;
      }
      bound += candidates[i]!.value;
    }
    if (index >= candidates.length || bound <= best.value + EPSILON) return;

    const candidate = candidates[index]!;
    if (!picked.some(({ fit }) => fit.nodeId === candidate.fit.nodeId)) {
      const next = evaluate([...picked, candidate]);
      if (next) visit(index + 1, next, [...picked, candidate]);
    }
    visit(index + 1, current, picked);
  };
  visit(0, best, []);
  return best;
}

// ---------------------------------------------------------------------------
// Ascendancies
// ---------------------------------------------------------------------------

function collectSupport(fits: readonly AscendancyNodeFit[]): AscendancySupport {
  const helpful = fits.filter(
    ({ status }) => status === "fits" || status === "useful" || status === "partial",
  );
  const isActive = ({ status }: { readonly status: string }) =>
    status === "fits" || status === "situational";
  const offense = helpful.map((fit) => fit.offense).filter(isActive);
  const survival = helpful.map((fit) => fit.survival).filter(isActive);
  const skills = helpful
    .flatMap(({ grantedSkills }) => grantedSkills)
    .filter(({ isUseful }) => isUseful);
  return {
    slotIds: unique([
      ...offense.flatMap(({ benefits }) => benefits.map(({ slotId }) => slotId)),
      ...skills.flatMap(({ slotIds }) => slotIds),
    ]),
    goals: unique([
      ...offense.flatMap(({ matchedGoals }) => matchedGoals),
      ...survival.flatMap(({ matchedGoals }) => matchedGoals),
      ...skills.flatMap(({ matchedGoals }) => matchedGoals),
    ]),
    pillars: unique(survival.flatMap(({ pillars }) => pillars)),
    grantedSkillIds: unique(skills.flatMap(({ skillId }) => skillId ?? [])),
  };
}

/** Rates one ascendancy, no matter which one the build has. */
export function assessAscendancy(
  input: AssessAscendancyInput,
  ascendancyName: string,
): AscendancyFit {
  const nodes = assessAscendancyNodes(input, ascendancyName);
  const getRelevance = createRelevanceRating(input, ascendancyName);
  const { notables, cost } = selectNotables(
    input.tree,
    ascendancyName,
    nodes.map((fit) => rateNotable(fit, getRelevance(fit))),
  );
  const fits = notables.map(({ fit }) => fit);
  const scoreBySkill = new Map<string, number>();
  for (const { relevance } of notables) {
    for (const [skillId, gain] of relevance.bySkill) {
      scoreBySkill.set(skillId, (scoreBySkill.get(skillId) ?? 0) + gain);
    }
  }
  const nodeIds = unique(nodes.map(({ nodeId }) => nodeId));
  const openNodeIds = nodeIds.filter((id) =>
    nodes.every(({ nodeId, status }) => nodeId !== id || status === "open"),
  );
  return {
    ascendancyName,
    nodes,
    selection: fits.map(toPick),
    cost,
    score: notables.reduce((sum, { relevance }) => sum + relevance.value, 0),
    scoreBySkill,
    isTargeted: notables.some(({ relevance }) => relevance.isTargeted),
    support: collectSupport(fits),
    notableCount: nodeIds.length,
    openNodeIds,
    hasManyOpenNodes: openNodeIds.length >= nodeIds.length * MANY_OPEN_SHARE,
  };
}

function findDifferences(
  { getNodeById }: PassiveTreeIndex,
  equal: readonly AscendancyFit[],
): AscendancyDifference[] {
  if (equal.length < 2) return [];
  /** The text decides: Abyssal Lich has the node IDs of Lich, but not always the same effect. */
  const describe = (ascendancyName: string, { nodeId, choiceId }: AscendancyPick) => {
    const node = resolvePassiveNodeForClass(getNodeById(nodeId)!, ascendancyName);
    const { name, stats } = node.choices?.find(({ id }) => id === choiceId) ?? node;
    return [nodeId, name, ...stats].join("\n");
  };
  return equal.map((fit): AscendancyDifference => {
    const others = equal.filter((other) => other !== fit);
    const without = <T>(own: readonly T[], pick: (support: AscendancySupport) => readonly T[]) =>
      own.filter((value) => !others.some(({ support }) => pick(support).includes(value)));
    const differing = (listPicks: (of: AscendancyFit) => readonly AscendancyPick[]) => {
      const known = new Set(
        others.flatMap((other) =>
          listPicks(other).map((pick) => describe(other.ascendancyName, pick)),
        ),
      );
      return listPicks(fit).filter((pick) => !known.has(describe(fit.ascendancyName, pick)));
    };
    const selected = differing(({ selection }) => selection);
    return {
      ascendancyName: fit.ascendancyName,
      support: {
        slotIds: without(fit.support.slotIds, (s) => s.slotIds),
        goals: without(fit.support.goals, (s) => s.goals),
        pillars: without(fit.support.pillars, (s) => s.pillars),
        grantedSkillIds: without(fit.support.grantedSkillIds, (s) => s.grantedSkillIds),
      },
      picks: selected.length > 0 ? selected : differing(({ nodes }) => nodes.map(toPick)),
    };
  });
}

// ---------------------------------------------------------------------------
// Suggestion
// ---------------------------------------------------------------------------

/** Skills that deal damage themselves, through a creature, or through a socketed skill. */
function readSkills({ buildPlan, catalog }: Pick<AssessAscendancyInput, "buildPlan" | "catalog">) {
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]));
  const supportsById = new Map(catalog.supports.map((support) => [support.id, support]));
  const socketed = buildPlan.skillSlots.flatMap((slot) =>
    (resolveSlotMechanics(slot, skillsById, supportsById)?.activeSocketedSkills ?? []).map(
      ({ id }, index) => ({
        id: `${slot.id}:${index}`,
        role: slot.role,
        skillId: id,
        variants: [],
      }),
    ),
  );
  const { slots } = buildSlotProfiles(
    { ...buildPlan, skillSlots: [...buildPlan.skillSlots, ...socketed] },
    catalog,
    undefined,
  );
  // The notables are rated for the slots of the plan, not for socketed skills.
  const weights = weighSkills(
    slots.filter(({ slot }) => buildPlan.skillSlots.some(({ id }) => id === slot.id)),
  );
  return {
    count: new Set(slots.map(({ skill }) => skill.id)).size,
    hasDamage: slots.some(dealsDamage),
    totalWeight: [...weights.values()].reduce((sum, weight) => sum + weight, 0),
    sideSkillIds: [...weights].filter(([, weight]) => weight <= SIDE_SKILL_WEIGHT).map(([id]) => id),
  };
}

/** Whether a skill of the build deals damage. Works without the passive tree. */
export function hasDamageSkill(buildPlan: BuildPlan, catalog: ComboCatalog): boolean {
  return readSkills({ buildPlan, catalog }).hasDamage;
}

/**
 * The best ascendancy, and all others that one side skill more or less could put level with it:
 * without one of the build's side skills, or with another one that gains fully from one notable.
 * Which utility a player adds must not decide such a choice. A main skill may.
 */
function findBest(
  ascendancies: readonly AscendancyFit[],
  { sideSkillIds, totalWeight }: ReturnType<typeof readSkills>,
): AscendancyFit[] {
  const ordered = [...ascendancies].sort((a, b) => b.score - a.score);
  const [best] = ordered;
  if (!best) return [];
  return ordered.filter((other) => {
    const lead = best.score - other.score;
    const oneSideSkill = Math.max(
      SIDE_SKILL_WEIGHT / totalWeight,
      ...sideSkillIds.map(
        (id) => (best.scoreBySkill.get(id) ?? 0) - (other.scoreBySkill.get(id) ?? 0),
      ),
    );
    return lead <= oneSideSkill + EPSILON;
  });
}

/**
 * Rates all ascendancies of the build's class and suggests the one whose notables suit it best. An
 * ascendancy that the class does not have counts as none.
 */
export function assessAscendancies(input: AssessAscendancyInput): AssessAscendanciesResult {
  const { className, ascendancyName: chosen } = input.buildPlan.meta;
  const isSame = (a: string, b: string | undefined) =>
    a.trim().toLowerCase() === b?.trim().toLowerCase();
  const names =
    input.tree.dataset.classes.find(({ name }) => isSame(name, className))?.ascendancies ?? [];
  if (names.length === 0) {
    return { ascendancies: [], suggestion: { kind: "unknownClass" } };
  }

  const ascendancies = names.map((name) => assessAscendancy(input, name));
  const chosenName = names.find((name) => isSame(name, chosen));
  if (chosenName) {
    return { ascendancies, suggestion: { kind: "chosen", ascendancyName: chosenName } };
  }

  const skills = readSkills(input);
  if (!skills.hasDamage) {
    return {
      ascendancies,
      suggestion: { kind: "needsDamageSkill", hasSkills: skills.count > 0 },
    };
  }

  const manyOpenNodes = ascendancies
    .filter(({ hasManyOpenNodes }) => hasManyOpenNodes)
    .map(({ ascendancyName }) => ascendancyName);
  const best = findBest(ascendancies, skills);
  const reason = !best[0]?.isTargeted
    ? "nothingTargeted"
    : best.length === ascendancies.length && best.length > 1
      ? "tooClose"
      : undefined;
  if (reason) {
    return { ascendancies, suggestion: { kind: "notEnoughBasis", reason, manyOpenNodes } };
  }
  return {
    ascendancies,
    suggestion: {
      kind: "suggested",
      ascendancyNames: best.map(({ ascendancyName }) => ascendancyName),
      isPreliminary: skills.count < MIN_SKILLS_FOR_SETTLED_SUGGESTION,
      differences: findDifferences(input.tree, best),
      manyOpenNodes,
    },
  };
}
