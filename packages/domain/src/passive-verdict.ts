import { getGainedMechanics, hasChargeChanges, type ChargeGains } from "./charge-gains.js";
import { createChargeViews, getChargeGains, getChargeView } from "./charge-views.js";
import {
  explainByEntry,
  findCuratedPassive,
  rateMainTreePassive,
  type CuratedBuild,
} from "./curated-passives.js";
import type { MechanicTag, PassiveNode } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  buildSlotProfiles,
  collectEnemyStates,
  evaluateNodeUnlockCondition,
  getLockedReason,
  parsePassiveStatLines,
  quoteCondition,
  type AssessPassivesInput,
  type BuildConditionContext,
  type ParsedPassiveStatLine,
  type PassiveCondition,
  type PassiveEnemyState,
  type PassiveFit,
  type PassiveFitReason,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  analyzePassiveSentences,
  canUseAny,
  canUseTopic,
  collectBuildTraits,
  filterBoosts,
  getConditionTopics,
  isMechanicTag,
  type BuildTraits,
  type PassiveSentence,
  type PassiveTopic,
  type TopicGroup,
} from "./passive-reach.js";
import {
  extractSurvivalPillarsFromLine,
  getSurvivalGoalOfPillar,
  getSelectedSurvivalGoals,
  type SurvivalFit,
  type SurvivalPillar,
} from "./passive-survival.js";

// ---------------------------------------------------------------------------
// Public Contract (#249)
// ---------------------------------------------------------------------------

/**
 * Best first.
 * - `useful`: helps nearly every build, e.g. with more Mana, but no skill and no goal in particular.
 *   Only the search shows it, the suggestions do not (#271). Lasting defence that is no goal of the
 *   build counts as well, and the suggestions list it under the same name (#393).
 * - `unknown` comes before `noFit`: it may still help, while `noFit` is only given when something the
 *   passive builds on is proven to be missing.
 */
export const PASSIVE_VERDICTS = [
  "fits",
  "partial",
  "useful",
  "wouldFit",
  "unknown",
  "noFit",
] as const;
export type PassiveVerdictKind = (typeof PASSIVE_VERDICTS)[number];

/** General stats that no skill and no defensive goal stands for. */
export const PASSIVE_UTILITIES = [
  "mana",
  "movementSpeed",
  "attributes",
  "flasks",
  "charms",
  "spirit",
  "presence",
  "lightRadius",
] as const;
export type PassiveUtility = (typeof PASSIVE_UTILITIES)[number];

/** What a passive improves. Topics are only damage types and mechanics. */
export interface PassiveGains {
  readonly slotIds: readonly string[];
  readonly pillars: readonly SurvivalPillar[];
  readonly topics: readonly PassiveTopic[];
}

export interface PassiveVerdict {
  readonly nodeId: number;
  readonly verdict: PassiveVerdictKind;
  /**
   * The most important one comes first. Only empty if the entry by hand says everything, i.e. when
   * the passive "would fit" (`findCuratedPassive`).
   */
  readonly reasons: readonly PassiveFitReason[];
  /** What the passive is for, no matter whether the build can use it. */
  readonly purpose: {
    readonly slotIds: readonly string[];
    readonly pillars: readonly SurvivalPillar[];
    readonly topics: readonly PassiveTopic[];
    /**
     * Only the damage types and mechanics that it strengthens, without those that a line depends on:
     * "Damage against Frozen Enemies" does not improve Freeze.
     */
    readonly boosts: readonly PassiveTopic[];
  };
  /**
   * The part of its purpose that this build really gets. With the verdict `fits` only what always
   * works, so it is never better than the verdict says.
   */
  readonly gains: PassiveGains;
  /** States of the enemy that the helpful lines depend on. Empty if nothing helps. */
  readonly enemyStates: readonly PassiveEnemyState[];
  readonly conflictsWithGoals: readonly string[];
  readonly drawbackStatIndexes: readonly number[];
}

export interface PassiveVerdictInput extends AssessPassivesInput {
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly survival: ReadonlyMap<number, SurvivalFit>;
  /** Ascendancies also weigh granted skills, so `ascendancy-fit.ts` names lasting defence itself. */
  readonly isAscendancy?: boolean;
}

/**
 * Do nothing by themselves: Presence needs effects that apply within it, and Light Radius only shows
 * more of the map.
 */
const UTILITIES_WITHOUT_BENEFIT: ReadonlySet<PassiveUtility> = new Set([
  "presence",
  "lightRadius",
]);

/**
 * Benefits that PoB2 does not read, or not as a whole. Everything else comes from `known.utilities`.
 * The line has to start with the benefit: "Gain 8 Rage when you use a Life Flask" does not improve
 * Flasks, and "Skill Mana Costs Converted to Life Costs" is no gain of Mana.
 */
const UTILITY_RULES: readonly (readonly [RegExp, PassiveUtility])[] = [
  [/^(?:recover|regenerate) \d+(?:\.\d+)?% of maximum mana\b/i, "mana"],
  [/^\d+% increased mana cost efficiency\b/i, "mana"],
  [/^\d+% chance for charms you use to not consume charges\b/i, "charms"],
  [/^charms applied to you have \d+% increased effect\b/i, "charms"],
];

/** What a general stat is limited to, e.g. "Mana Cost Efficiency of Marks". */
const UTILITY_LIMIT_RULES: readonly (readonly [RegExp, PassiveTopic])[] = [
  [/\bof attacks\b/i, "skill.attack"],
  [/\bmarks?\b/i, "mechanic.Mark"],
  [/\bparried\b/i, "mechanic.Parried"],
  // Only those that stay active reserve Spirit.
  [/\bmeta skills\b/i, "skill.metaBuff"],
  [/\bremnants?\b/i, "skill.remnant"],
];

// ---------------------------------------------------------------------------
// Drawbacks
// ---------------------------------------------------------------------------

/** Every stat line that is a downside, as the shared parser flags it. */
export function findDrawbackStatIndexes(
  stats: readonly string[],
  context: BuildConditionContext,
): number[] {
  return parsePassiveStatLines(stats, context)
    .filter(({ isDrawback }) => isDrawback)
    .map(({ statIndex }) => statIndex);
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

const isBlocking = ({ state }: PassiveCondition) =>
  state === "missing" || state === "open";

interface AnalyzedLine extends PassiveSentence {
  readonly pillars: readonly SurvivalPillar[];
  /** General stats that the line improves. */
  readonly utilities: readonly PassiveUtility[];
}

function readUtilities({
  line,
  text,
}: Pick<PassiveSentence, "line" | "text">): PassiveUtility[] {
  if (line.isDrawback || line.target !== "self") return [];
  return unique([
    ...UTILITY_RULES.filter(([re]) => re.test(text)).map(([, id]) => id),
    ...(line.known?.utilities ?? []),
  ]);
}

function analyzeLines(
  node: PassiveNode,
  context: BuildConditionContext,
  build: BuildTraits,
): AnalyzedLine[] {
  return analyzePassiveSentences(
    node.stats,
    parsePassiveStatLines(node.stats, context),
    build,
  ).map((sentence) => {
    const { line, text, topicGroups } = sentence;
    const utilities = readUtilities(sentence);
    const limits =
      utilities.length > 0
        ? UTILITY_LIMIT_RULES.filter(([re]) => re.test(text)).map(([, topic]) => [topic])
        : [];
    const groups = line.isDrawback ? [] : [...topicGroups, ...limits];
    return {
      ...sentence,
      topicGroups: groups,
      topics: unique(groups.flat()),
      pillars: extractSurvivalPillarsFromLine(line),
      utilities,
    };
  });
}

/** What the lines with a benefit still need. The line that needs the least decides. */
function findMissing(
  lines: readonly AnalyzedLine[],
  build: BuildTraits,
): {
  readonly reasons: readonly PassiveFitReason[];
  /** Set if the build has what is missing, just not as a main skill. */
  readonly usedTopics: readonly PassiveTopic[];
} {
  const options = lines.map(({ line, text, unratedSubject }) => {
    const blocking = line.conditions.filter(isBlocking);
    const usedTopics = blocking.flatMap((condition) =>
      getConditionTopics(condition).filter((topic) => canUseTopic(topic, build)),
    );
    const missing = blocking.filter(
      (condition) => !canUseAny(getConditionTopics(condition), build),
    );
    return { missing, usedTopics, text, unratedSubject };
  });
  const [best] = options
    .filter(({ missing, unratedSubject }) => missing.length > 0 || unratedSubject)
    .sort((a, b) => a.missing.length - b.missing.length);
  // If one line needs nothing more, the build already has what it takes.
  if (
    !best ||
    options.some((o) => o.missing.length === 0 && !o.unratedSubject)
  ) {
    return { reasons: [], usedTopics: options.flatMap((o) => o.usedTopics) };
  }

  const reasons: PassiveFitReason[] = [];
  const isNamed = ({ kind, value, state }: PassiveCondition) =>
    state === "missing" || kind === "shield" || isMechanicTag(value);
  for (const condition of best.missing.filter(isNamed)) {
    const topics = getConditionTopics(condition);
    reasons.push(
      topics[0]?.startsWith("mechanic.")
        ? { code: "verdict.needsMechanic", params: { topics: topics.join() } }
        : {
            code: "passive.missingCondition",
            params: {
              kind: condition.kind,
              ...(condition.value !== undefined
                ? { value: condition.value }
                : {}),
            },
          },
    );
  }
  if (reasons.length === 0) {
    reasons.push({
      code: "verdict.dependsOn",
      params: {
        condition:
          best.unratedSubject ?? quoteCondition(best.text, best.missing),
      },
    });
  }
  return { reasons, usedTopics: [] };
}

/** What a line builds on and the build lacks. */
const getAbsentGroups = (
  { topicGroups }: AnalyzedLine,
  build: BuildTraits,
): TopicGroup[] => topicGroups.filter((group) => !canUseAny(group, build));

/** Whether the build could use the line if its conditions were met. */
function isUsable(entry: AnalyzedLine, build: BuildTraits): boolean {
  const conditionTopics = entry.line.conditions.flatMap(getConditionTopics);
  return getAbsentGroups(entry, build).every((group) =>
    group.every((topic) => conditionTopics.includes(topic)),
  );
}

const isMissing = ({ state }: PassiveCondition) => state === "missing";

/** Whether the line improves a general stat of this build, at least once nothing is missing. */
const improvesUtility = (entry: AnalyzedLine, build: BuildTraits): boolean =>
  entry.utilities.some((id) => !UTILITIES_WITHOUT_BENEFIT.has(id)) &&
  !entry.unratedSubject &&
  !entry.line.conditions.some(({ state }) => state === "open") &&
  // "Movement Speed Penalty from using Fire Skills"
  entry.line.scope.skillTypes.every((type) => build.traces.has(type.toLowerCase())) &&
  getAbsentGroups(entry, build).length === 0;

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

function assessNode(
  node: PassiveNode,
  offense: PassiveFit,
  survival: SurvivalFit,
  input: AssessPassivesInput,
  context: BuildConditionContext,
  build: BuildTraits,
): PassiveVerdict {
  const lines = analyzeLines(node, context, build);
  const lockedReason = getLockedReason(evaluateNodeUnlockCondition(node, context));

  // --- Offense: the rating already knows the lines that help. ---
  const helpingStats = new Set(offense.benefits.map((b) => b.statIndex));
  const offenseLines = lines.filter(({ statIndexes }) =>
    statIndexes.some((index) => helpingStats.has(index)),
  );
  const activeOffense =
    offense.status === "fits" || offense.status === "situational"
      ? offenseLines
      : [];
  const offenseReason = offense.reasons.find(
    ({ code }) =>
      code === "passive.supportsCombo" || code === "passive.supportsSkills",
  );

  // --- Survival: per line, because a goal may only be served at times. ---
  const goals = getSelectedSurvivalGoals(input.buildPlan.focusTags);
  const isGoal = (pillar: SurvivalPillar) => {
    const goal = getSurvivalGoalOfPillar(pillar);
    return goal !== undefined && goals.includes(goal);
  };
  const survivalLines = lines.filter(({ pillars }) => pillars.length > 0);
  const active = lockedReason
    ? []
    : survivalLines.filter(
        ({ line, unratedSubject }) =>
          !unratedSubject && !line.conditions.some(isBlocking),
      );
  const isSituational = ({ line }: AnalyzedLine) =>
    line.conditions.some(({ state }) => state === "situational");
  const permanent = active.filter((entry) => !isSituational(entry));
  const pillarsOf = (entries: readonly AnalyzedLine[]) =>
    unique(entries.flatMap(({ pillars }) => pillars));
  const supports = (pillars: readonly SurvivalPillar[]): PassiveFitReason => ({
    code: "survival.supportsPillar",
    params: { pillar: pillars.join() },
  });
  const servesGoal = pillarsOf(permanent).some(isGoal);
  const servesGoalAtTimes = !servesGoal && pillarsOf(active).some(isGoal);

  const quoteAtTimes = ({ line, text }: AnalyzedLine) =>
    quoteCondition(
      text,
      line.conditions.filter(({ state }) => state === "situational"),
    );
  const atTimes = (entry: AnalyzedLine): PassiveFitReason => ({
    code: "verdict.atTimes",
    params: { condition: quoteAtTimes(entry) },
  });

  const reasons: PassiveFitReason[] = [];
  let verdict: PassiveVerdictKind;
  let usedTopics: readonly PassiveTopic[] = [];
  /** Neither helps a skill or a goal, nor is anything missing that would make it help. */
  let isUnrated = false;

  const offenseFits =
    offense.status === "fits" &&
    activeOffense.some((entry) => !isSituational(entry));
  const offenseAtTimes = !offenseFits && activeOffense.length > 0;
  if (offenseFits || offenseAtTimes || active.length > 0) {
    verdict = offenseFits || servesGoal ? "fits" : "partial";
    const offenseReasons: PassiveFitReason[] = [];
    if (offenseReason && activeOffense[0]) {
      offenseReasons.push(offenseReason);
      if (offenseAtTimes) {
        offenseReasons.push(atTimes(activeOffense[0]));
      }
      offenseReasons.push(
        ...offense.reasons.filter(({ code }) => code === "passive.alsoAtTimes"),
      );
    }
    const survivalReasons: PassiveFitReason[] = [];
    if (active.length > 0) {
      // The part that decides comes first: permanent before "at times".
      const shown =
        permanent.length > 0 && !servesGoalAtTimes ? permanent : active;
      survivalReasons.push(supports(pillarsOf(shown)));
      if (servesGoal || servesGoalAtTimes) {
        for (const goal of goals) {
          if (
            pillarsOf(shown).some((p) => getSurvivalGoalOfPillar(p) === goal)
          ) {
            survivalReasons.push({
              code: "survival.matchesGoal",
              params: { goal },
            });
          }
        }
      } else if (verdict === "partial") {
        survivalReasons.push(
          goals.length === 0
            ? { code: "verdict.noGoals", params: {} }
            : { code: "verdict.notYourGoal", params: {} },
        );
      }
      const limited = shown.find(
        (entry) =>
          isSituational(entry) &&
          (!servesGoalAtTimes || entry.pillars.some(isGoal)),
      );
      if (limited) survivalReasons.push(atTimes(limited));
    }
    reasons.push(
      ...(servesGoal && !offenseFits
        ? [...survivalReasons, ...offenseReasons]
        : [...offenseReasons, ...survivalReasons]),
    );
  } else {
    // --- Something is missing ---
    const wouldHelp = [
      ...offenseLines,
      // "Detonator skills": no skill matches, but the planner cannot tell whether one would.
      ...lines.filter(
        ({ unratedSubject, isOffensive }) => unratedSubject && isOffensive,
      ),
      ...survivalLines,
    ].filter((entry) => isUsable(entry, build));
    let missing: ReturnType<typeof findMissing> | undefined;
    if (wouldHelp.length > 0) {
      missing =
        lockedReason &&
        wouldHelp.some(
          ({ line, unratedSubject }) =>
            !unratedSubject && !line.conditions.some(isBlocking),
        )
          ? { reasons: [], usedTopics: [] }
          : findMissing(wouldHelp, build);
    }
    if (missing && (lockedReason || missing.reasons.length > 0)) {
      verdict = "wouldFit";
      if (survivalLines.length > 0) {
        reasons.push({
          code: "verdict.wouldSupportPillar",
          params: { pillar: pillarsOf(survivalLines).join() },
        });
      }
      if (lockedReason) reasons.push(lockedReason);
      reasons.push(...missing.reasons);
    } else {
      isUnrated = true;
      const utilityLines = lines.filter((entry) => improvesUtility(entry, build));
      const metLines = utilityLines.filter(
        ({ line }) => !line.conditions.some(isMissing),
      );
      const generalLines = metLines.length > 0 ? metLines : utilityLines;
      // "Mana Regeneration Rate while Shapeshifted", but the build has no animal form.
      const missingConditions =
        metLines.length > 0
          ? []
          : (utilityLines[0]?.line.conditions.filter(isMissing) ?? []);
      const isUnknown =
        generalLines.length === 0 &&
        offense.status === "unknown" &&
        survival.status === "unknown";
      // Without skills nothing can be missing from them.
      const topics =
        isUnknown || !build.hasSkills
          ? []
          : unique(lines.flatMap((entry) => entry.topics));
      const absent = unique(
        lines.flatMap((entry) => getAbsentGroups(entry, build).flat()),
      ).filter((topic) => topics.includes(topic));
      // A line only counts as usable if the build has everything it builds on.
      usedTopics = unique([
        ...(missing?.usedTopics ?? []),
        ...(isUnknown || !build.hasSkills
          ? []
          : lines
              .filter(
                (entry) =>
                  entry.topics.length > 0 &&
                  !generalLines.includes(entry) &&
                  getAbsentGroups(entry, build).length === 0,
              )
              .flatMap((entry) => entry.topics)
              .filter((topic) => canUseTopic(topic, build))),
      ]);
      // Without skills, only what does not depend on them can be judged.
      const isJudged =
        build.hasSkills ||
        lines.every(
          ({ line, topics: needed }) =>
            needed.length === 0 && line.domain !== "offensive",
        );
      if (absent.length > 0 && usedTopics.length === 0) verdict = "noFit";
      else if (generalLines.length === 0 || !isJudged) verdict = "unknown";
      else {
        verdict =
          lockedReason || missingConditions.length > 0 ? "wouldFit" : "useful";
      }

      const isUseful = verdict === "useful" || verdict === "wouldFit";
      const permanentLines = generalLines.filter((entry) => !isSituational(entry));
      const utilityReasons: PassiveFitReason[] = [];
      if (generalLines[0]) {
        const shown = permanentLines.length > 0 ? permanentLines : generalLines;
        utilityReasons.push({
          code: "verdict.improvesUtility",
          params: {
            utilities: unique(shown.flatMap(({ utilities }) => utilities))
              .filter((id) => !UTILITIES_WITHOUT_BENEFIT.has(id))
              .join(),
            ...(permanentLines.length === 0 && isSituational(generalLines[0])
              ? { condition: quoteAtTimes(generalLines[0]) }
              : {}),
          },
        });
        for (const { kind, value } of missingConditions) {
          utilityReasons.push({
            code: "passive.missingCondition",
            params: { kind, ...(value !== undefined ? { value } : {}) },
          });
        }
      }
      if (isUseful) reasons.push(...utilityReasons);

      if (isUnknown) {
        reasons.push({ code: "verdict.unknown", params: {} });
      } else if (!build.hasSkills && !isUseful) {
        reasons.push({ code: "verdict.noSkills", params: {} });
      }
      if (usedTopics.length > 0) {
        reasons.push({
          code: "verdict.usableTopics",
          params: { topics: usedTopics.join() },
        });
      }
      for (const [group, code] of [
        ["damage", "verdict.unusedDamage"],
        ["mechanic", "verdict.unusedMechanics"],
        ["skill", "verdict.unusedSkills"],
      ] as const) {
        const ofGroup = absent.filter((topic) => topic.startsWith(group));
        if (ofGroup.length > 0) {
          reasons.push({ code, params: { topics: ofGroup.join() } });
        }
      }
      if (!isUseful) reasons.push(...utilityReasons);
      const utilities = unique(lines.flatMap((entry) => entry.utilities)).filter(
        (id) => UTILITIES_WITHOUT_BENEFIT.has(id),
      );
      if (utilities.length > 0) {
        reasons.push({
          code: "verdict.unratedUtility",
          params: { utilities: utilities.join() },
        });
      }
      if (lockedReason) reasons.push(lockedReason);
    }
  }

  // --- Lines the planner cannot judge ---
  const isOnlyUnknown = reasons.some(({ code }) => code === "verdict.unknown");
  if (!isOnlyUnknown) {
    const openLines = lines.filter(
      ({
        line,
        statIndexes,
        pillars,
        topics,
        utilities,
        unratedSubject,
        isOffensive,
      }) =>
        !line.isDrawback &&
        !(unratedSubject && isOffensive) &&
        pillars.length === 0 &&
        topics.length === 0 &&
        !statIndexes.some((index) => helpingStats.has(index)) &&
        // "per empty Charm slot": the planner knows the stat, but not whether it applies.
        (utilities.length === 0 ||
          line.conditions.some(({ state }) => state === "open")) &&
        (line.domain === "unknown" ||
          (isUnrated && (build.hasSkills || verdict === "useful"))),
    );
    if (openLines.length > 0) {
      reasons.push({
        code: "verdict.openLines",
        params: { lines: openLines.map(({ text }) => text).join("\n") },
      });
    }
  }
  if (reasons.length === 0) {
    reasons.push({ code: "verdict.unknown", params: {} });
  }

  const isSure = (entry: AnalyzedLine) => verdict !== "fits" || !isSituational(entry);
  const gainingLines = activeOffense.filter(isSure);
  const gainingStats = new Set(gainingLines.flatMap(({ statIndexes }) => statIndexes));

  return {
    nodeId: node.id,
    verdict,
    reasons,
    purpose: {
      slotIds: unique(offense.benefits.map((benefit) => benefit.slotId)),
      pillars: pillarsOf(survivalLines),
      topics: unique(lines.flatMap((entry) => entry.topics)),
      boosts: unique(lines.flatMap(({ topics, text }) => filterBoosts(topics, text))),
    },
    gains: {
      slotIds: unique(
        offense.benefits
          .filter(({ statIndex }) => gainingStats.has(statIndex))
          .map(({ slotId }) => slotId),
      ),
      pillars: pillarsOf(active.filter(isSure)),
      topics: unique(
        gainingLines.flatMap(({ topics, text }) => filterBoosts(topics, text)),
      ).filter((topic) => canUseTopic(topic, build)),
    },
    enemyStates: collectEnemyStates(
      lines
        .filter((entry) => activeOffense.includes(entry) || active.includes(entry))
        .map(({ line }) => line),
      context,
    ),
    conflictsWithGoals: survival.conflictsWithGoals,
    // Not from `lines`, which leave out what goes on in lower case below a heading.
    drawbackStatIndexes: findDrawbackStatIndexes(node.stats, context),
  };
}

interface RatedPassive {
  readonly verdict: PassiveVerdict;
  readonly offense: Pick<PassiveFit, "status">;
  readonly survival: Pick<SurvivalFit, "status">;
}

/** Improves survival the whole time and costs nothing, just no skill and no goal in particular. */
export const isLastingDefence = ({ verdict, offense, survival }: RatedPassive): boolean =>
  verdict.verdict === "partial" &&
  survival.status === "fits" &&
  offense.status !== "fits" &&
  offense.status !== "situational" &&
  verdict.drawbackStatIndexes.length === 0 &&
  verdict.conflictsWithGoals.length === 0;

/** That the profile names no such goal takes nothing away from a passive that helps any build. */
const NO_GOAL_REASONS: ReadonlySet<string> = new Set(["verdict.notYourGoal", "verdict.noGoals"]);

/** Names lasting defence like the suggestions and the ascendancies do (#393). */
function nameLastingDefence(
  verdict: PassiveVerdict,
  offense: PassiveFit,
  survival: SurvivalFit,
): PassiveVerdict {
  // Another line may serve a goal at times.
  if (survival.matchedGoals.length > 0 || !isLastingDefence({ verdict, offense, survival })) {
    return verdict;
  }
  return {
    ...verdict,
    verdict: "useful",
    reasons: verdict.reasons.filter(({ code }) => !NO_GOAL_REASONS.has(code)),
  };
}

const getMechanics = (topics: readonly string[]): MechanicTag[] =>
  topics.map((topic) => topic.slice(topic.indexOf(".") + 1)).filter(isMechanicTag);

/**
 * "None of your skills is built for it" is wrong if only "Conduit" or "Resonance" takes the charges
 * away. The reasons then name the keystone.
 */
export function explainTakenCharges(
  verdict: PassiveVerdict,
  gains: ChargeGains,
  /** Without the keystones. */
  named: BuildTraits,
): PassiveVerdict {
  const reasons = verdict.reasons.flatMap((reason): PassiveFitReason[] => {
    const { code, params } = reason;
    if (code !== "verdict.needsMechanic" && code !== "verdict.unusedMechanics") return [reason];
    const topics = (params.topics ?? "").split(",");
    const taken = topics.filter((topic) =>
      getMechanics([topic]).some(
        (mechanic) => named.mechanics.has(mechanic) && mechanic.endsWith("Charge"),
      ),
    );
    const [charge] = getMechanics(taken);
    const keystone = charge && (gains.toAllies ?? gains.swaps.get(charge)?.passive);
    if (!keystone) return [reason];
    // One of several that would do is enough, so the others say nothing.
    const others =
      code === "verdict.needsMechanic" ? [] : topics.filter((topic) => !taken.includes(topic));
    return [
      {
        code: "verdict.chargesTaken",
        params: {
          topics: taken.join(),
          passive: keystone.localizedName?.en ?? keystone.name,
          passiveDe: keystone.localizedName?.de ?? keystone.name,
        },
      },
      ...(others.length > 0 ? [{ code, params: { topics: others.join() } }] : []),
    ];
  });
  return { ...verdict, reasons };
}

/**
 * Joins both ratings into one verdict with reasons. Nodes are judged on demand and only once.
 * `undefined` for anything but notables and keystones of the main tree.
 */
export function createPassiveVerdicts(
  input: PassiveVerdictInput,
): (nodeId: number) => PassiveVerdict | undefined {
  const getBuild = createChargeViews(input, (view) => {
    const { context, slots } = buildSlotProfiles(
      input.buildPlan,
      input.catalog,
      input.tree,
      view,
    );
    const build = collectBuildTraits(input, view);
    const curatedBuild: CuratedBuild = {
      traits: build,
      slots,
      focusTags: input.buildPlan.focusTags,
    };
    return { context, build, curatedBuild };
  });
  const chargeGains = getChargeGains(input);
  const judge = (node: PassiveNode, offense: PassiveFit, survival: SurvivalFit) => {
    const { context, build, curatedBuild } = getBuild(node);
    const entry = findCuratedPassive(input.tree.dataset, node.id, node.name);
    if (entry && !entry.keepsRating) {
      return rateMainTreePassive(
        entry,
        node,
        {
          conflictsWithGoals: survival.conflictsWithGoals,
          drawbackStatIndexes: findDrawbackStatIndexes(node.stats, context),
        },
        curatedBuild,
        getLockedReason(evaluateNodeUnlockCondition(node, context)),
      ).verdict;
    }
    const verdict = assessNode(node, offense, survival, input, context, build);
    return entry ? explainByEntry(verdict) : verdict;
  };
  let named: BuildTraits | undefined;
  /** In the words of the charges that you really gain. */
  const nameRealCharges = (verdict: PassiveVerdict, node: PassiveNode): PassiveVerdict => {
    if (!hasChargeChanges(chargeGains)) return verdict;
    named ??= collectBuildTraits(input, "named");
    const explained = explainTakenCharges(verdict, chargeGains, named);
    if (getChargeView(node) !== "source") return explained;
    const topics = explained.gains.topics.flatMap((topic): PassiveTopic[] => {
      const mechanics = getMechanics([topic]);
      return mechanics.length > 0
        ? getGainedMechanics(mechanics, chargeGains).map((m): PassiveTopic => `mechanic.${m}`)
        : [topic];
    });
    return { ...explained, gains: { ...explained.gains, topics } };
  };
  const cache = new Map<number, PassiveVerdict>();
  return (nodeId) => {
    const cached = cache.get(nodeId);
    if (cached) return cached;
    const node = input.tree.getNodeById(nodeId);
    const offense = input.fits.get(nodeId);
    const survival = input.survival.get(nodeId);
    if (!node || !offense || !survival) return undefined;
    const resolved = resolvePassiveNodeForClass(node, input.buildPlan.meta.className);
    const own = nameRealCharges(judge(resolved, offense, survival), resolved);
    const verdict = input.isAscendancy ? own : nameLastingDefence(own, offense, survival);
    cache.set(nodeId, verdict);
    return verdict;
  };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/** Lower case, single spaces, and one kind of apostrophe. Empty means "no search". */
export function normalizePassiveQuery(query: string): string {
  return query
    .normalize("NFC")
    .replace(/[\u2018\u2019\u00b4`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Notables and keystones of the main tree whose name contains the query, in any language and as
 * the class sees them. Exact names first, then beginnings, then the rest. Ties go to the better
 * verdict, then to the lower ID.
 */
export function searchPassivesByName(
  tree: PassiveTreeIndex,
  className: string,
  query: string,
  getVerdict: (nodeId: number) => PassiveVerdict | undefined,
): number[] {
  const wanted = normalizePassiveQuery(query);
  if (wanted === "") return [];

  const hits: { nodeId: number; nameRank: number; verdictRank: number }[] = [];
  for (const rawNode of tree.dataset.nodes) {
    if (rawNode.kind !== "notable" && rawNode.kind !== "keystone") continue;
    if (rawNode.ascendancyName) continue;
    const { name, localizedName } = resolvePassiveNodeForClass(
      rawNode,
      className,
    );
    const nameRank = Math.min(
      ...[name, localizedName?.en, localizedName?.de].map((candidate) => {
        const index = candidate
          ? normalizePassiveQuery(candidate).indexOf(wanted)
          : -1;
        if (index < 0) return Infinity;
        if (index > 0) return 2;
        return normalizePassiveQuery(candidate!) === wanted ? 0 : 1;
      }),
    );
    if (nameRank === Infinity) continue;
    const verdict = getVerdict(rawNode.id)?.verdict;
    hits.push({
      nodeId: rawNode.id,
      nameRank,
      verdictRank: verdict
        ? PASSIVE_VERDICTS.indexOf(verdict)
        : PASSIVE_VERDICTS.length,
    });
  }
  return hits
    .sort(
      (a, b) =>
        a.nameRank - b.nameRank ||
        a.verdictRank - b.verdictRank ||
        a.nodeId - b.nodeId,
    )
    .map(({ nodeId }) => nodeId);
}
