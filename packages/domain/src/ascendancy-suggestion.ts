import {
  assessAscendancyNodes,
  type AscendancyNodeFit,
  type AssessAscendancyInput,
} from "./ascendancy-fit.js";
import { MAX_ASCENDANCY_POINTS, planAscendancyPoints } from "./ascendancy-points.js";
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
   * Only for comparing ascendancies of one build. Per allocated notable: 2 if it fits, 1 if it fits
   * partly, 0 if not or if it is open. One less if it works against a goal of the profile.
   */
  readonly score: number;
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
  /** No ascendancy has a notable that the planner knows to suit the build. */
  | { readonly kind: "nothingFits"; readonly manyOpenNodes: readonly string[] }
  | {
      readonly kind: "suggested";
      /** More than one if they are equal. */
      readonly ascendancyNames: readonly string[];
      /** Only a first suggestion, because the build has few skills. */
      readonly isPreliminary: boolean;
      /** One entry per name if several are equal, otherwise empty. */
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

function getValue({ status, survival }: AscendancyNodeFit): number {
  const base = status === "fits" ? 2 : status === "partial" ? 1 : 0;
  return base - (survival.conflictsWithGoals.length > 0 ? 1 : 0);
}

interface Selection {
  readonly fits: readonly AscendancyNodeFit[];
  readonly cost: number;
  readonly score: number;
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
  nodes: readonly AscendancyNodeFit[],
): Selection {
  // The sort is stable, so equal notables stay in the order of the tree data.
  const candidates = nodes
    .filter((fit) => getValue(fit) > 0)
    .sort((a, b) => getValue(b) - getValue(a));
  const isFree = candidates.map(
    ({ nodeId }) => tree.getNodeById(nodeId)?.freeAllocate === true,
  );

  /** Rates everything that is allocated, also a notable that is only on the way. */
  const evaluate = (picked: readonly AscendancyNodeFit[]): Selection | undefined => {
    const plan = planAscendancyPoints({ tree, ascendancyName, picks: picked.map(toPick) });
    if (plan.steps.some(({ status }) => status !== "planned")) return undefined;
    const allocated = new Set(plan.nodes.map(({ nodeId }) => nodeId));
    const fits = nodes.filter(
      ({ nodeId, choiceId }) =>
        allocated.has(nodeId) &&
        (choiceId === undefined || plan.choiceIds.get(nodeId) === choiceId),
    );
    return {
      fits: [
        ...picked,
        ...fits.filter((fit) => !picked.includes(fit) && getValue(fit) !== 0),
      ],
      cost: plan.cost,
      score: fits.reduce((sum, fit) => sum + getValue(fit), 0),
    };
  };

  let best: Selection = { fits: [], cost: 0, score: 0 };
  const visit = (index: number, current: Selection, picked: readonly AscendancyNodeFit[]) => {
    if (current.score > best.score) best = current;
    let bound = current.score;
    let points = MAX_ASCENDANCY_POINTS - current.cost;
    for (let i = index; i < candidates.length; i += 1) {
      if (!isFree[i]) {
        if (points === 0) continue;
        points -= 1;
      }
      bound += getValue(candidates[i]!);
    }
    if (index >= candidates.length || bound <= best.score) return;

    const candidate = candidates[index]!;
    if (!picked.some(({ nodeId }) => nodeId === candidate.nodeId)) {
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
  const helpful = fits.filter(({ status }) => status === "fits" || status === "partial");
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
  const { fits, cost, score } = selectNotables(input.tree, ascendancyName, nodes);
  const nodeIds = unique(nodes.map(({ nodeId }) => nodeId));
  const openNodeIds = nodeIds.filter((id) =>
    nodes.every(({ nodeId, status }) => nodeId !== id || status === "open"),
  );
  return {
    ascendancyName,
    nodes,
    selection: fits.map(toPick),
    cost,
    score,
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
  const fights = (skillTypes: readonly string[]) =>
    !skillTypes.includes("Offering") &&
    skillTypes.some((type) => /^Creates.*(?:Minion|Companion)$/.test(type));
  return {
    count: new Set(slots.map(({ skill }) => skill.id)).size,
    hasDamage: slots.some((slot) =>
      [slot, ...slot.secondaryEffects].some(
        ({ isDamaging, skillTypes }) => isDamaging || fights(skillTypes),
      ),
    ),
  };
}

/** Whether a skill of the build deals damage. Works without the passive tree. */
export function hasDamageSkill(buildPlan: BuildPlan, catalog: ComboCatalog): boolean {
  return readSkills({ buildPlan, catalog }).hasDamage;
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
  const highest = Math.max(...ascendancies.map(({ score }) => score));
  if (highest <= 0) {
    return { ascendancies, suggestion: { kind: "nothingFits", manyOpenNodes } };
  }
  const best = ascendancies.filter(({ score }) => score === highest);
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
