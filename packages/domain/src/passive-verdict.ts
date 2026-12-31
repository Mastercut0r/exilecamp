import type { PassiveNode } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  buildPassiveConditionContext,
  collectEnemyStates,
  evaluateNodeUnlockCondition,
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
  parseNodeLinesWithHeaderConditions,
  type SurvivalFit,
  type SurvivalPillar,
} from "./passive-survival.js";

// ---------------------------------------------------------------------------
// Public Contract (#249)
// ---------------------------------------------------------------------------

/**
 * Best first. `unknown` comes before `noFit`: it may still help, while `noFit` is only given
 * when something the passive builds on is proven to be missing.
 */
export const PASSIVE_VERDICTS = [
  "fits",
  "partial",
  "wouldFit",
  "unknown",
  "noFit",
] as const;
export type PassiveVerdictKind = (typeof PASSIVE_VERDICTS)[number];

/** General stats that the planner recognizes but does not rate. */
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

export interface PassiveVerdict {
  readonly nodeId: number;
  readonly verdict: PassiveVerdictKind;
  /** Never empty. The most important one comes first. */
  readonly reasons: readonly PassiveFitReason[];
  /** What the passive is for, no matter whether the build can use it. */
  readonly purpose: {
    readonly slotIds: readonly string[];
    readonly pillars: readonly SurvivalPillar[];
    readonly topics: readonly PassiveTopic[];
  };
  /** States of the enemy that the helpful lines depend on. Empty if nothing helps. */
  readonly enemyStates: readonly PassiveEnemyState[];
  readonly conflictsWithGoals: readonly string[];
  readonly drawbackStatIndexes: readonly number[];
}

export interface PassiveVerdictInput extends AssessPassivesInput {
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly survival: ReadonlyMap<number, SurvivalFit>;
}

const UTILITY_RULES: readonly (readonly [RegExp, PassiveUtility])[] = [
  [/\bflasks?\b/i, "flasks"],
  [/\bcharms?\b/i, "charms"],
  [/\bmana\b(?!\s+flask)/i, "mana"],
  [/\bmovement\s+speed\b/i, "movementSpeed"],
  [/\b(?:strength|dexterity|intelligence|attributes?)\b/i, "attributes"],
  [/\bspirit\b/i, "spirit"],
  [/\bpresence\s+area\b/i, "presence"],
  [/\blight\s+radius\b/i, "lightRadius"],
];

// ---------------------------------------------------------------------------
// Drawbacks
// ---------------------------------------------------------------------------

/** Downsides that the shared parser does not flag. It also drives the order of suggestions. */
const FURTHER_DRAWBACK_RE =
  /^-\d+(?:\.\d+)?%?\s+(?:to|increased)\b|\bincreased\s+life\s+cost\s+of\s+skills\b|\bslower\s+start\s+of\b|\bis\s+halved\b|\b(?:less|reduced)\s+(?:spirit|presence\s+area)\b|\byou\s+have\s+no\s+(?:spirit|mana)\b|\bcosts\s+are\s+doubled\b|\b(?:less|reduced)\s+reservation\s+efficiency\b|\bnever\s+deal\b|\bdeal\s+no\b|\bno\s+rage\s+effect\b|\bchance\s+to\s+evade\s+is\s+unlucky\b|\bdoes\s+not\s+recharge\b|^lose\s+\d+%|^leech\s+life\s+.*\b(?:slower|less\s+quickly)\b|\btriple\s+attribute\s+requirements\b|\bcannot\s+avoid\s+damage\b|\breduced\s+(?:magnitude\s+of\s+)?poison\b|\breduced\s+curse\s+duration\b|\bdouble\s+activation\s+delay\b|\brecovery\s+period\s+expires\s+\d+%\s+slower\b|\bless\s+effect\s+of\s+archon\b|\bless\s+bonuses\s+gained\b|\bdo\s+not\s+affect\s+allies\b|\breflected\s+back\s+to\s+you\b|\balso\s+applied\s+to\s+you\b|\bincreased\s+movement\s+speed\s+penalty\b|\bless\s+(?:recovery|duration)\b|\bfaster\s+start\s+of\s+inherent\s+rage\s+loss\b/i;
/** Flagged by the shared parser, but they weaken enemies or save charges. */
const NOT_A_DRAWBACK_RE =
  /\breduced\s+flask\s+charges\s+used\b|\bof\s+targets\b|\benemies\s+you\s+curse\b/i;

const isDrawback = (line: ParsedPassiveStatLine) =>
  line.isDrawback
    ? !NOT_A_DRAWBACK_RE.test(line.lower)
    : line.target !== "enemy" && FURTHER_DRAWBACK_RE.test(line.lower);

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

/** The English condition of a stat line, e.g. "if you've been Hit Recently". */
function quoteCondition(
  text: string,
  conditions: readonly PassiveCondition[],
): string {
  const clause = text.match(
    /\b(?:while|if|when|against|after|during|per(?!\s+second\b)|for\s+each|on\s+kill)\b.*$/i,
  )?.[0];
  // In "Skills used while Readied have 10% increased ..." the condition ends before the effect.
  if (clause) return clause.replace(/^(while\s+Readied)\s.*$/i, "$1");
  const value = conditions.find((c) => c.value !== undefined)?.value ?? "";
  const start = text.toLowerCase().indexOf(value.toLowerCase());
  return start < 0 || value === ""
    ? text
    : text.slice(start, start + value.length);
}

const isBlocking = ({ state }: PassiveCondition) =>
  state === "missing" || state === "open";

interface AnalyzedLine extends PassiveSentence {
  readonly isDrawback: boolean;
  readonly pillars: readonly SurvivalPillar[];
  readonly utilities: readonly PassiveUtility[];
}

function analyzeLines(
  node: PassiveNode,
  context: BuildConditionContext,
  build: BuildTraits,
): AnalyzedLine[] {
  return analyzePassiveSentences(
    node.stats,
    parseNodeLinesWithHeaderConditions(node, context),
    build,
  ).map((sentence) => {
    const { line, text } = sentence;
    const drawback = isDrawback(line);
    return {
      ...sentence,
      ...(drawback ? { topicGroups: [], topics: [] } : {}),
      isDrawback: drawback,
      pillars: extractSurvivalPillarsFromLine(line),
      utilities:
        drawback || line.target !== "self"
          ? []
          : unique([
              ...UTILITY_RULES.filter(([re]) => re.test(text)).map(([, id]) => id),
              ...(line.known?.utilities ?? []),
            ]),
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

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

function assessNode(
  rawNode: PassiveNode,
  offense: PassiveFit,
  survival: SurvivalFit,
  input: AssessPassivesInput,
  context: BuildConditionContext,
  build: BuildTraits,
): PassiveVerdict {
  const node = resolvePassiveNodeForClass(
    rawNode,
    input.buildPlan.meta.className,
  );
  const lines = analyzeLines(node, context, build);
  const unlock = evaluateNodeUnlockCondition(node, context);
  const lockedReason: PassiveFitReason | undefined =
    unlock?.state === "missing"
      ? {
          code: "passive.missingCondition",
          params: {
            kind: unlock.kind,
            ...(unlock.value !== undefined ? { value: unlock.value } : {}),
          },
        }
      : undefined;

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

  const atTimes = (entry: AnalyzedLine): PassiveFitReason => ({
    code: "verdict.atTimes",
    params: {
      condition: quoteCondition(
        entry.text,
        entry.line.conditions.filter(({ state }) => state === "situational"),
      ),
    },
  });

  const reasons: PassiveFitReason[] = [];
  let verdict: PassiveVerdictKind;
  let usedTopics: readonly PassiveTopic[] = [];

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
        ...offense.reasons.filter(({ code }) => code === "passive.alsoEmpoweredAttacks"),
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
      const isUnknown =
        offense.status === "unknown" && survival.status === "unknown";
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
                  getAbsentGroups(entry, build).length === 0,
              )
              .flatMap((entry) => entry.topics)
              .filter((topic) => canUseTopic(topic, build))),
      ]);
      verdict = absent.length > 0 && usedTopics.length === 0 ? "noFit" : "unknown";

      if (isUnknown) {
        reasons.push({ code: "verdict.unknown", params: {} });
      } else if (!build.hasSkills) {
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
      const utilities = isUnknown
        ? []
        : unique(lines.flatMap((entry) => entry.utilities));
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
  const isRejected = verdict === "noFit" || verdict === "unknown";
  const isOnlyUnknown = reasons.some(({ code }) => code === "verdict.unknown");
  if (!isOnlyUnknown) {
    const openLines = lines.filter(
      ({
        line,
        statIndexes,
        isDrawback: harmful,
        pillars,
        topics,
        utilities,
        unratedSubject,
        isOffensive,
      }) =>
        !harmful &&
        !(unratedSubject && isOffensive) &&
        pillars.length === 0 &&
        topics.length === 0 &&
        !statIndexes.some((index) => helpingStats.has(index)) &&
        (line.domain === "unknown"
          ? !isRejected || utilities.length === 0
          : isRejected && build.hasSkills && utilities.length === 0),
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

  return {
    nodeId: node.id,
    verdict,
    reasons,
    purpose: {
      slotIds: unique(offense.benefits.map((benefit) => benefit.slotId)),
      pillars: pillarsOf(survivalLines),
      topics: unique(lines.flatMap((entry) => entry.topics)),
    },
    enemyStates: collectEnemyStates(
      lines
        .filter((entry) => activeOffense.includes(entry) || active.includes(entry))
        .map(({ line }) => line),
      context,
    ),
    conflictsWithGoals: survival.conflictsWithGoals,
    drawbackStatIndexes: lines
      .filter((entry) => entry.isDrawback)
      .map(({ line }) => line.statIndex),
  };
}

/**
 * Joins both ratings into one verdict with reasons. Nodes are judged on demand and only once.
 * `undefined` for anything but notables and keystones of the main tree.
 */
export function createPassiveVerdicts(
  input: PassiveVerdictInput,
): (nodeId: number) => PassiveVerdict | undefined {
  const context = buildPassiveConditionContext(
    input.buildPlan,
    input.catalog,
    input.tree,
  );
  const build = collectBuildTraits(input);
  const cache = new Map<number, PassiveVerdict>();
  return (nodeId) => {
    const cached = cache.get(nodeId);
    if (cached) return cached;
    const node = input.tree.getNodeById(nodeId);
    const offense = input.fits.get(nodeId);
    const survival = input.survival.get(nodeId);
    if (!node || !offense || !survival) return undefined;
    const verdict = assessNode(node, offense, survival, input, context, build);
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
