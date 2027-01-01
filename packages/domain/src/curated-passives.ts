import type { GeneratedTreeDataset, PassiveNode, SkillDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import type { PassiveFit, PassiveFitReason, ResolvedSlotProfile } from "./passive-fit.js";
import {
  canUseAny,
  canUseTopic,
  filterBoosts,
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
  /**
   * The automatic rating is right and stays. The entry adds its texts, and decides only where the
   * automatic rating has no answer.
   */
  readonly keepsRating?: true;
  /** The build needs one topic of each group. */
  readonly requires?: readonly TopicGroup[];
  /** Without it the passive helps some players and not others. `fitsWhen` tells whom. */
  readonly helps?: {
    /** Skills with any of these topics gain from the passive. */
    readonly skills?: TopicGroup;
    readonly pillars?: readonly SurvivalPillar[];
    /** Goals of the profile that the passive serves by itself, e.g. with a creature of its own. */
    readonly goals?: readonly string[];
    /** Nearly every build gains from it, no matter which skills it has. */
    readonly general?: true;
    /**
     * It gives Spirit, or skills reserve less of it: all of them, or only buffs such as Heralds, but
     * no Minions. Helps a build with such skills.
     */
    readonly spirit?: "all" | "buffs";
    /** Not always, e.g. only after a dodge roll, or only for a high price. */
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
  /** Helps nearly every build, see `CuratedPassive.helps.general`. */
  readonly isGeneral?: boolean;
}

/** Reasons that only say what the planner cannot judge. The entry explains that instead. */
const UNRATED_REASONS: ReadonlySet<PassiveFitReason["code"]> = new Set<PassiveFitReason["code"]>([
  "verdict.dependsOn",
  "verdict.openLines",
  "verdict.unknown",
  "verdict.unratedUtility",
  "verdict.usableTopics",
]);

const isExplainedByEntry = ({ code }: PassiveFitReason, verdict: PassiveVerdictKind) =>
  UNRATED_REASONS.has(code) ||
  (code === "verdict.improvesUtility" && verdict !== "useful");

const withoutUnratedReasons = ({ verdict, reasons }: PassiveVerdict) =>
  reasons.filter((reason) => !isExplainedByEntry(reason, verdict));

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

type SpiritUser = Pick<SkillDefinition, "skillTypes" | "spiritReservation">;

function reservesSpirit({ skillTypes, spiritReservation = 0 }: SpiritUser, kind: "all" | "buffs") {
  return (
    (spiritReservation > 0 || skillTypes.includes("HasReservation")) &&
    (kind === "all" || (skillTypes.includes("Persistent") && skillTypes.includes("Buff")))
  );
}

export interface CuratedBuild {
  readonly traits: BuildTraits;
  readonly slots: readonly Pick<ResolvedSlotProfile, "slot" | "skill">[];
  readonly focusTags: readonly string[];
}

/** The entry goes before the automatic rating, or completes it (`keepsRating`). */
export function rateCuratedPassive(
  entry: CuratedPassive,
  stats: readonly string[],
  automatic: PassiveRating,
  build: CuratedBuild,
): PassiveRating {
  const { verdict, offense, survival } = automatic;
  const own = rateByEntry(
    entry,
    stats,
    {
      nodeId: verdict.nodeId,
      conflictsWithGoals: verdict.conflictsWithGoals,
      drawbackStatIndexes: verdict.drawbackStatIndexes,
      offenseDrawbacks: offense.drawbacks,
      survivalDrawbacks: survival.drawbacks,
    },
    build,
  );
  // "useful" only knows general stats. What the entry says about the build goes before it.
  const isAnswered = ["fits", "partial", "wouldFit"].includes(verdict.verdict);
  if (!entry.keepsRating || (!isAnswered && entry.helps)) return own;
  const reasons = withoutUnratedReasons(verdict);
  return {
    ...automatic,
    ...(own.isGeneral ? { isGeneral: true } : {}),
    verdict: {
      ...verdict,
      reasons: [
        ...reasons,
        ...own.verdict.reasons.filter(({ code }) => code === "passive.spiritFor"),
        ...(reasons.length === 0 ? [{ code: "verdict.unknown" as const, params: {} }] : []),
      ],
    },
  };
}

/** What the stat lines tell, no matter what the entry says. */
interface LineFacts {
  readonly nodeId: number;
  readonly conflictsWithGoals: readonly string[];
  readonly drawbackStatIndexes: readonly number[];
  readonly offenseDrawbacks: readonly number[];
  readonly survivalDrawbacks: readonly number[];
}

/**
 * Replaces the automatic rating by what the entry says. The scale is the same: `fits` if it always
 * helps skills or serves a defensive goal, `partial` if it helps at times or in another way, `useful`
 * if it only helps in general.
 */
function rateByEntry(
  { lines, requires = [], helps }: CuratedPassive,
  stats: readonly string[],
  facts: LineFacts,
  build: CuratedBuild,
): PassiveRating {
  const { traits, focusTags } = build;
  const { nodeId } = facts;
  const statIndex = Math.max(0, stats.indexOf(lines[0] ?? ""));

  const skillTopics = helps?.skills ?? [];
  const reached = build.slots.filter(({ slot }) => {
    const own = traits.slots.get(slot.id);
    return own !== undefined && canUseAny(skillTopics, own);
  });
  // `skills` says whom it helps. That is only what it strengthens if its text says so, too.
  const boosts = unique(stats.flatMap((stat) => filterBoosts(skillTopics, stat)));
  const pillars = helps?.pillars ?? [];
  const spiritUsers = helps?.spirit
    ? build.slots.filter(({ skill }) => reservesSpirit(skill, helps.spirit!))
    : [];
  const goals = (helps?.goals ?? []).filter((goal) => focusTags.includes(goal));

  // Without skills nothing can be missing from them, but nothing is met either.
  const unmet = requires.filter((group) => !canUseAny(group, traits));
  const isBlocked = unmet.length > 0;
  const helpsOnlySkills =
    skillTopics.length > 0 &&
    pillars.length === 0 &&
    !helps?.goals &&
    !helps?.general &&
    !helps?.spirit;
  const missing =
    helpsOnlySkills && reached.length === 0 && !isBlocked ? [skillTopics] : unmet;

  const isActive = !isBlocked;
  const always = helps?.atTimes ? "situational" : "fits";
  const helpsSkills = isActive && reached.length > 0;
  const helpsGoals = isActive && goals.length > 0;
  const helpsSurvival = isActive && pillars.length > 0;
  const givesSpirit = isActive && spiritUsers.length > 0;
  const isGeneral = isActive && helps?.general === true;
  const survivalGoals = getSelectedSurvivalGoals(focusTags).filter((goal) =>
    pillars.some((pillar) => getSurvivalGoalOfPillar(pillar) === goal),
  );

  let kind: PassiveVerdictKind;
  if (helpsSkills || helpsGoals || helpsSurvival || givesSpirit || isGeneral) {
    const isSure =
      !helps?.atTimes &&
      (helpsSkills || givesSpirit || (helpsSurvival && survivalGoals.length > 0));
    const isOnlyGeneral =
      isGeneral && !(helpsSkills || helpsGoals || helpsSurvival || givesSpirit);
    if (isSure) kind = "fits";
    else kind = isOnlyGeneral && !helps?.atTimes ? "useful" : "partial";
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
  if (givesSpirit) {
    reasons.push({
      code: "passive.spiritFor",
      params: { slotIds: spiritUsers.map(({ slot }) => slot.id).join() },
    });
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
    ...(isGeneral && !helps.atTimes ? { isGeneral } : {}),
    verdict: {
      nodeId,
      verdict: kind,
      reasons,
      purpose: {
        slotIds: reached.map(({ slot }) => slot.id),
        pillars,
        topics: unique([...requires.flat(), ...skillTopics]),
        boosts,
      },
      // An entry that only works at times never "fits", so everything here is certain enough.
      gains: {
        slotIds: helpsSkills ? reached.map(({ slot }) => slot.id) : [],
        pillars: helpsSurvival ? pillars : [],
        topics: helpsSkills ? boosts.filter((topic) => canUseTopic(topic, traits)) : [],
      },
      enemyStates: [],
      conflictsWithGoals: facts.conflictsWithGoals,
      drawbackStatIndexes: facts.drawbackStatIndexes,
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
      drawbacks: facts.offenseDrawbacks,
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
      conflictsWithGoals: facts.conflictsWithGoals,
      drawbacks: facts.survivalDrawbacks,
      score: 0,
      reasons: reasons.filter(({ code }) => code.startsWith("survival.")),
    },
  };
}

// ---------------------------------------------------------------------------
// Main tree (#272)
// ---------------------------------------------------------------------------

/** The entry that replaces the automatic rating of a notable or keystone of the main tree. */
export function findReplacingEntry(
  dataset: GeneratedTreeDataset,
  { id, name }: PassiveNode,
): CuratedPassive | undefined {
  const entry = findCuratedPassive(dataset, id, name);
  return entry?.keepsRating ? undefined : entry;
}

/**
 * Rates a passive of the main tree by its entry. The suggestions and the search both use this, so they
 * agree. Differences to ascendancies, as for every other passive of the main tree:
 * - `noFit` if the build lacks what the entry requires.
 * - `unknown` as long as the build has no skills and the entry depends on them.
 * - `wouldFit` if only the player can tell. `fitsWhen` then names the condition.
 */
export function rateMainTreePassive(
  entry: CuratedPassive,
  { id, stats }: PassiveNode,
  facts: Partial<Omit<LineFacts, "nodeId">>,
  build: CuratedBuild,
  lockedReason?: PassiveFitReason,
): PassiveRating {
  const rating = rateByEntry(
    entry,
    stats,
    {
      nodeId: id,
      conflictsWithGoals: [],
      drawbackStatIndexes: [],
      offenseDrawbacks: [],
      survivalDrawbacks: [],
      ...facts,
    },
    build,
  );
  const { verdict, offense, survival } = rating;
  if (verdict.verdict === "wouldFit") {
    return {
      verdict: { ...verdict, verdict: "noFit", purpose: { ...verdict.purpose, slotIds: [] } },
      offense: { ...offense, status: "noFit", benefits: [] },
      survival: { ...survival, status: "noFit" },
    };
  }
  const isOpen = verdict.verdict === "unknown";
  if (!isOpen && !lockedReason) return rating;

  const dependsOnSkills = entry.requires !== undefined || entry.helps?.skills !== undefined;
  if (isOpen && dependsOnSkills && !build.traits.hasSkills) return rating;
  const helpsSurvival = survival.status !== "unknown";
  return {
    verdict: {
      ...verdict,
      verdict: "wouldFit",
      reasons: lockedReason ? [lockedReason] : [],
      gains: { slotIds: [], pillars: [], topics: [] },
    },
    offense: {
      ...offense,
      status: helpsSurvival && offense.benefits.length === 0 ? "unknown" : "wouldFit",
    },
    survival: { ...survival, status: helpsSurvival ? "wouldFit" : "unknown" },
  };
}

/** For `keepsRating`: the texts of the entry replace what the automatic rating leaves open. */
export function explainByEntry(verdict: PassiveVerdict): PassiveVerdict {
  const reasons = withoutUnratedReasons(verdict);
  return reasons.length > 0 ? { ...verdict, reasons } : verdict;
}
