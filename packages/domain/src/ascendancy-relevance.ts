import {
  assessAscendancyNodes,
  type AscendancyNodeFit,
  type AssessAscendancyInput,
} from "./ascendancy-fit.js";
import type { ComboCatalog } from "./combo-types.js";
import type { GeneratedTreeDataset, MechanicTag, SkillDefinition } from "./data-types.js";
import { buildSlotProfiles, type ResolvedSlotProfile } from "./passive-fit.js";
import { skillMatchesFocusTag } from "./skill-discovery.js";

/**
 * How much a notable is made for this build (#334). Two questions decide:
 *
 * 1. How much of the build gains from it? Main skills weigh twice as much as the others.
 * 2. How targeted is it? What helps 90 % of all skills in the game says little about this build,
 *    so only the remaining 10 % count.
 *
 * Both follow from the plan and the skill catalog. Nothing here is tuned to sample builds
 * (docs/BUILD_AUDIT.md).
 */

/** Helps only at times or in part. The same half as between "fits" and "fits partly". */
const PARTLY = 0.5;

/** A notable that most skills could use is no reason for one ascendancy. */
const TARGETED_BELOW = 0.5;

const FIGHTING_CREATURE_RE = /^Creates.*(?:Minion|Companion)$/;

/** Deals damage itself, through a further skill of the gem, or through a creature. */
export const dealsDamage = (slot: ResolvedSlotProfile): boolean =>
  [slot, ...slot.secondaryEffects].some(
    ({ isDamaging, skillTypes }) =>
      isDamaging ||
      (!skillTypes.includes("Offering") &&
        skillTypes.some((type) => FIGHTING_CREATURE_RE.test(type))),
  );

// ---------------------------------------------------------------------------
// The whole catalog, to tell what is targeted
// ---------------------------------------------------------------------------

interface CatalogSkills {
  /** A plan with every skill that deals damage. */
  readonly input: AssessAscendancyInput;
  readonly skills: readonly SkillDefinition[];
  readonly shares: Map<string, ReadonlyMap<number, number>>;
}

const CATALOG_SKILLS = new WeakMap<
  GeneratedTreeDataset,
  WeakMap<ComboCatalog["skills"], CatalogSkills>
>();

function getCatalogSkills({ tree, buildPlan, catalog }: AssessAscendancyInput): CatalogSkills {
  let byCatalog = CATALOG_SKILLS.get(tree.dataset);
  if (!byCatalog) {
    byCatalog = new WeakMap();
    CATALOG_SKILLS.set(tree.dataset, byCatalog);
  }
  let entry = byCatalog.get(catalog.skills);
  if (!entry) {
    const { ascendancyName: _chosen, ...meta } = buildPlan.meta;
    const makePlan = (skills: readonly SkillDefinition[]) => ({
      ...buildPlan,
      meta: { ...meta, importedNodeIds: [] },
      focusTags: [],
      skillSlots: skills.map(({ id }) => ({
        id,
        role: "payoff" as const,
        skillId: id,
        variants: [],
      })),
    });
    const skills = buildSlotProfiles(makePlan(catalog.skills), catalog, tree)
      .slots.filter(dealsDamage)
      .map(({ skill }) => skill);
    entry = {
      input: { tree, catalog, buildPlan: makePlan(skills) },
      skills,
      shares: new Map(),
    };
    byCatalog.set(catalog.skills, entry);
  }
  return entry;
}

const isActive = (status: string) => status === "fits" || status === "situational";

/** Per notable the share of all damage skills that gain from it, if the build meets its conditions. */
function getReachedShares(all: CatalogSkills, ascendancyName: string) {
  let shares = all.shares.get(ascendancyName);
  if (!shares) {
    // Every build can pick the option that suits it. So the options count as one.
    const reached = new Map<number, Set<string>>();
    for (const { nodeId, offense } of assessAscendancyNodes(all.input, ascendancyName)) {
      const skillIds = reached.get(nodeId) ?? new Set();
      reached.set(nodeId, skillIds);
      if (!isActive(offense.status)) continue;
      for (const { skillId } of offense.benefits) skillIds.add(skillId);
    }
    shares = new Map(
      [...reached].map(([nodeId, { size }]) => [nodeId, size / Math.max(1, all.skills.length)]),
    );
    all.shares.set(ascendancyName, shares);
  }
  return shares;
}

// ---------------------------------------------------------------------------
// Relevance
// ---------------------------------------------------------------------------

export interface NotableRelevance {
  /** From 0 (nothing) to 1 (made for every skill of the build). Goals and conflicts move it further. */
  readonly value: number;
  /** The part of `value` that each skill brings. */
  readonly bySkill: ReadonlyMap<string, number>;
  /** Helps the build with something that fewer than half of all damage skills could use. */
  readonly isTargeted: boolean;
}

const NOT_RELEVANT = { value: 0, bySkill: new Map(), isTargeted: false } as const;

/** Different skills of the build with their weights. Two weapon sets often hold the same skill. */
export function weighSkills(slots: readonly ResolvedSlotProfile[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const { skill, weight } of slots) {
    weights.set(skill.id, Math.max(weight, weights.get(skill.id) ?? 0));
  }
  return weights;
}

/** Rates the notables of one ascendancy for one build. */
export function createRelevanceRating(
  input: AssessAscendancyInput,
  ascendancyName: string,
): (fit: AscendancyNodeFit) => NotableRelevance {
  const slots = buildSlotProfiles(input.buildPlan, input.catalog, input.tree).slots;
  const weights = weighSkills(slots);
  if (weights.size === 0) return () => NOT_RELEVANT;
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);

  const all = getCatalogSkills(input);
  const reachedShares = getReachedShares(all, ascendancyName);
  const shareOfCatalog = (matches: (skill: SkillDefinition) => boolean) =>
    all.skills.filter(matches).length / Math.max(1, all.skills.length);
  const goalCount = Math.max(1, input.buildPlan.focusTags.length);

  return (fit) => {
    const { nodeId, offense, survival, grantedSkills, status } = fit;
    const own = grantedSkills.flatMap(({ skillId, slotIds }) =>
      skillId !== undefined && slotIds.length > 0 ? [skillId] : [],
    );
    // The build already plans with a skill of this notable, so nothing is more important.
    if (own[0] !== undefined) {
      return { value: 1, bySkill: new Map([[own[0], 1]]), isTargeted: true };
    }
    const conflicts = survival.conflictsWithGoals.length;
    if (status === "wouldFit") return { ...NOT_RELEVANT, value: -conflicts / goalCount };

    let isTargeted = false;
    const bySkill = new Map<string, number>();
    /** `share` of all damage skills could gain in the same way. */
    const add = (skillId: string, strength: number, share: number) => {
      const gain = (strength * (1 - share) * (weights.get(skillId) ?? 0)) / total;
      if (gain <= 0) return;
      bySkill.set(skillId, Math.max(gain, bySkill.get(skillId) ?? 0));
      isTargeted ||= share < TARGETED_BELOW;
    };

    const helps = isActive(offense.status);
    if (helps) {
      const strength = offense.status === "fits" ? 1 : PARTLY;
      const share = reachedShares.get(nodeId) ?? 0;
      for (const { skillId } of offense.benefits) add(skillId, strength, share);
    }
    // A granted skill only supports the others if they work together. That both are spells is no help.
    const addMechanics = (mechanics: readonly MechanicTag[], side: "consumes" | "produces") => {
      for (const mechanic of mechanics) {
        const share = shareOfCatalog((skill) => skill[side].includes(mechanic));
        for (const slot of slots) {
          if (slot[side].has(mechanic)) add(slot.skill.id, PARTLY, share);
        }
      }
    };
    for (const { isUseful, formHint, enables, usesFromBuild } of grantedSkills) {
      // In animal form it interrupts the other skills, or nobody knows whether it works at all.
      if (!isUseful || formHint === "leavesForm" || formHint === "unverified") continue;
      addMechanics(enables, "consumes");
      addMechanics(usesFromBuild, "produces");
    }

    let goals = 0;
    if (helps && offense.benefits.length === 0) {
      // It serves the goal by itself, e.g. "Minion" with a creature of its own.
      for (const goal of offense.matchedGoals) {
        const share = shareOfCatalog((skill) => skillMatchesFocusTag(skill, goal));
        goals += PARTLY * (1 - share);
        isTargeted ||= share < TARGETED_BELOW;
      }
    }
    if (isActive(survival.status)) {
      goals += survival.matchedGoals.length * (survival.status === "fits" ? 1 : PARTLY);
    }
    goals -= conflicts;

    return {
      value: [...bySkill.values()].reduce((sum, gain) => sum + gain, 0) + goals / goalCount,
      bySkill,
      isTargeted,
    };
  };
}
