import type { GeneratedTreeDataset } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import type { PassiveFit, PassiveFitReason, ResolvedSlotProfile } from "./passive-fit.js";
import {
  canUseAny,
  type BuildTraits,
  type TopicGroup,
} from "./passive-reach.js";
import {
  getSelectedSurvivalGoals,
  getSurvivalGoalOfPillar,
  type SurvivalFit,
  type SurvivalPillar,
} from "./passive-survival.js";
import type { PassiveVerdict, PassiveVerdictKind } from "./passive-verdict.js";

// ---------------------------------------------------------------------------
// Public Contract (#323)
// ---------------------------------------------------------------------------

/** What a person wrote about a passive. */
export interface CuratedPassiveNotes {
  /** When the passive suits a build. */
  readonly fitsWhen: LocalizedText;
  /** What it needs. */
  readonly needs?: LocalizedText;
  readonly drawback?: LocalizedText;
  /** Where rules come from that the text of the passive does not state. */
  readonly sources?: readonly string[];
}

/** An entry of `data/curated/passives.yaml`. It goes before the automatic rating. */
export interface CuratedPassive extends CuratedPassiveNotes {
  readonly nodeId: number;
  /** English name of the node, of a class variant, or of an option of the node. */
  readonly name: string;
  /** Only for options that share their name with another one. */
  readonly choiceId?: number;
  /**
   * The stat lines that the entry explains, word for word. The others stay open. Empty only if the
   * data has none, e.g. for an option that grants an item.
   */
  readonly lines: readonly string[];
  /** The build needs one topic of each group. */
  readonly requires?: readonly TopicGroup[];
  /** Without it the planner cannot tell whether the passive helps, so it stays open. */
  readonly helps?: {
    /** Skills with any of these topics gain from the passive. */
    readonly skills?: TopicGroup;
    readonly pillars?: readonly SurvivalPillar[];
    /** Goals of the profile that the passive serves by itself, e.g. with a creature of its own. */
    readonly goals?: readonly string[];
    /** Not always, e.g. only after a dodge roll. */
    readonly atTimes?: true;
  };
}

// ---------------------------------------------------------------------------
// Rating
// ---------------------------------------------------------------------------

const ENTRIES = new WeakMap<GeneratedTreeDataset, ReadonlyMap<string, CuratedPassive>>();

export const curatedPassiveKey = ({
  nodeId,
  name,
  choiceId,
}: Pick<CuratedPassive, "nodeId" | "name" | "choiceId">) =>
  [nodeId, name, ...(choiceId !== undefined ? [choiceId] : [])].join(":");

/**
 * `name` as the class or ascendancy sees the node, or the name of the option. An entry for exactly
 * this option goes before one for all options of that name.
 */
export function findCuratedPassive(
  dataset: GeneratedTreeDataset,
  nodeId: number,
  name: string,
  choiceId?: number,
): CuratedPassive | undefined {
  let entries = ENTRIES.get(dataset);
  if (!entries) {
    entries = new Map(
      (dataset.curatedPassives ?? []).map((entry) => [curatedPassiveKey(entry), entry]),
    );
    ENTRIES.set(dataset, entries);
  }
  return (
    (choiceId !== undefined
      ? entries.get(curatedPassiveKey({ nodeId, name, choiceId }))
      : undefined) ?? entries.get(curatedPassiveKey({ nodeId, name }))
  );
}

export interface PassiveRating {
  readonly verdict: PassiveVerdict;
  readonly offense: PassiveFit;
  readonly survival: SurvivalFit;
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

function getMissingReasons(missing: readonly TopicGroup[]): PassiveFitReason[] {
  return missing.map((group) => ({
    code: group.some((topic) => topic.startsWith("mechanic."))
      ? "verdict.needsMechanic"
      : group.some((topic) => topic.startsWith("damage."))
        ? "verdict.unusedDamage"
        : "verdict.unusedSkills",
    params: { topics: group.join() },
  }));
}

/**
 * Replaces the automatic rating by what the entry says. The scale is the same: `fits` if it always
 * helps skills or serves a defensive goal, `partial` if it helps at times or in another way.
 */
export function rateCuratedPassive(
  { lines, requires = [], helps }: CuratedPassive,
  stats: readonly string[],
  automatic: PassiveRating,
  build: {
    readonly traits: BuildTraits;
    readonly slots: readonly Pick<ResolvedSlotProfile, "slot" | "skill">[];
    readonly focusTags: readonly string[];
  },
): PassiveRating {
  const { traits, focusTags } = build;
  const { nodeId } = automatic.verdict;
  const statIndex = Math.max(0, stats.indexOf(lines[0] ?? ""));

  const skillTopics = helps?.skills ?? [];
  const reached = build.slots.filter(({ slot }) => {
    const own = traits.slots.get(slot.id);
    return own !== undefined && canUseAny(skillTopics, own);
  });
  const pillars = helps?.pillars ?? [];
  const goals = (helps?.goals ?? []).filter((goal) => focusTags.includes(goal));

  // Without skills nothing can be missing from them, but nothing is met either.
  const unmet = requires.filter((group) => !canUseAny(group, traits));
  const isBlocked = unmet.length > 0;
  const helpsOnlySkills =
    skillTopics.length > 0 && pillars.length === 0 && helps?.goals === undefined;
  const missing =
    helpsOnlySkills && reached.length === 0 && !isBlocked ? [skillTopics] : unmet;

  const isActive = !isBlocked;
  const always = helps?.atTimes ? "situational" : "fits";
  const helpsSkills = isActive && reached.length > 0;
  const helpsGoals = isActive && goals.length > 0;
  const helpsSurvival = isActive && pillars.length > 0;
  const survivalGoals = getSelectedSurvivalGoals(focusTags).filter((goal) =>
    pillars.some((pillar) => getSurvivalGoalOfPillar(pillar) === goal),
  );

  let kind: PassiveVerdictKind;
  if (helpsSkills || helpsGoals || helpsSurvival) {
    const isSure = !helps?.atTimes && (helpsSkills || (helpsSurvival && survivalGoals.length > 0));
    kind = isSure ? "fits" : "partial";
  } else {
    kind = missing.length > 0 && traits.hasSkills ? "wouldFit" : "unknown";
  }

  const reasons: PassiveFitReason[] = [];
  if (helpsSkills) {
    reasons.push({ code: "passive.supportsSkills", params: { count: String(reached.length) } });
  }
  if (helpsGoals) {
    reasons.push(
      ...goals.map((goal): PassiveFitReason => ({ code: "passive.matchesGoal", params: { goal } })),
    );
  }
  if (helpsSurvival) {
    reasons.push(
      { code: "survival.supportsPillar", params: { pillar: pillars.join() } },
      ...survivalGoals.map(
        (goal): PassiveFitReason => ({ code: "survival.matchesGoal", params: { goal } }),
      ),
    );
  }
  if (kind === "wouldFit") reasons.push(...getMissingReasons(missing));
  if (reasons.length === 0) {
    reasons.push({
      code: traits.hasSkills ? "verdict.unknown" : "verdict.noSkills",
      params: {},
    });
  }

  const offenseStatus =
    helpsSkills || helpsGoals
      ? helpsSkills
        ? always
        : "situational"
      : kind === "wouldFit" && (skillTopics.length > 0 || helps?.goals)
        ? "wouldFit"
        : "unknown";
  const survivalStatus = helpsSurvival
    ? always
    : kind === "wouldFit" && pillars.length > 0
      ? "wouldFit"
      : "unknown";
  return {
    verdict: {
      nodeId,
      verdict: kind,
      reasons,
      purpose: {
        slotIds: reached.map(({ slot }) => slot.id),
        pillars,
        topics: unique([...requires.flat(), ...skillTopics]),
      },
      enemyStates: [],
      conflictsWithGoals: automatic.verdict.conflictsWithGoals,
      drawbackStatIndexes: automatic.verdict.drawbackStatIndexes,
    },
    offense: {
      nodeId,
      status: offenseStatus,
      benefits: helpsSkills
        ? reached.map(({ slot, skill }) => ({
            slotId: slot.id,
            skillId: skill.id,
            role: "direct",
            statIndex,
          }))
        : [],
      matchedGoals: helpsGoals ? goals : [],
      conditions: [],
      enemyStates: [],
      drawbacks: automatic.offense.drawbacks,
      // Only orders the notables of the main tree.
      score: 0,
      reasons: reasons.filter(({ code }) => code.startsWith("passive.")),
    },
    survival: {
      nodeId,
      status: survivalStatus,
      pillars,
      matchedGoals: survivalGoals,
      conditions: [],
      enemyStates: [],
      conflictsWithGoals: automatic.survival.conflictsWithGoals,
      drawbacks: automatic.survival.drawbacks,
      score: 0,
      reasons: reasons.filter(({ code }) => code.startsWith("survival.")),
    },
  };
}
