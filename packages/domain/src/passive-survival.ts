import type { BuildPlan } from "./build-plan-types.js";
import { createChargeViews } from "./charge-views.js";
import type { ComboCatalog } from "./combo-types.js";
import type { PassiveNode } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  buildSlotProfiles,
  collectEnemyStates,
  evaluateNodeUnlockCondition,
  dedupeConditions,
  getLockedReason,
  parsePassiveStatLines,
  quoteSituation,
  type BuildConditionContext,
  type ParsedPassiveStatLine,
  type PassiveCondition,
  type PassiveEnemyState,
  type PassiveFit,
  type PassiveFitReason,
  type PassiveFitStatus,
} from "./passive-fit.js";
import { findReplacingEntry, rateMainTreePassive, type CuratedBuild } from "./curated-passives.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import { collectBuildTraits } from "./passive-reach.js";
import { finishSteps, type Steps } from "./passive-steiner.js";

// ---------------------------------------------------------------------------
// Public Contract (#211)
// ---------------------------------------------------------------------------

export const SURVIVAL_PILLARS = [
  "lifePool",
  "recovery",
  "armour",
  "evasion",
  "energyShield",
  "block",
  "resistance",
  "stability",
  "mitigation",
] as const;

export type SurvivalPillar = (typeof SURVIVAL_PILLARS)[number];

/**
 * Defense focusTags that map to survival pillars.
 * Note: `Mana` is intentionally excluded per #211 (utility/resource, not survival).
 */
export const SURVIVAL_DEFENSE_GOALS = [
  "Life",
  "Armour",
  "Evasion",
  "EnergyShield",
  "Block",
] as const;

export type SurvivalDefenseGoal = (typeof SURVIVAL_DEFENSE_GOALS)[number];

export interface SurvivalFit {
  readonly nodeId: number;
  readonly status: PassiveFitStatus;
  readonly pillars: readonly SurvivalPillar[];
  readonly matchedGoals: readonly string[];
  readonly conditions: readonly PassiveCondition[];
  /** Only for `fits` and `situational`. */
  readonly enemyStates: readonly PassiveEnemyState[];
  /** Schwächt der Knoten eine Säule, die der Build als Ziel hat? */
  readonly conflictsWithGoals: readonly string[];
  readonly drawbacks: readonly number[];
  readonly score: number;
  readonly reasons: PassiveFit["reasons"];
}

export interface SurvivalCoverage {
  readonly goals: readonly {
    readonly goal: string;
    /** Covering passives that are only marked. */
    readonly markedNodeIds: readonly number[];
    /** Covering passives the character already has, marked or not. */
    readonly allocatedNodeIds: readonly number[];
    readonly level: "open" | "thin" | "covered";
  }[];
  /** This and the following only describe the marked passives. */
  readonly offenseCount: number;
  readonly survivalCount: number;
  readonly needsMoreSurvival: boolean;
}

/** Anpassbare UX-Heuristik, keine Spielregel. */
export const SURVIVAL_GUIDE = {
  coveredFrom: 2, // ab 2 geskillten oder gemerkten Notables gilt ein Ziel als abgedeckt
  minShareOfMarked: 1 / 3, // Anteil Überleben an der Merkliste
  shareCheckFrom: 3, // Prüfung erst ab 3 gemerkten Notables
} as const;

export interface AssessSurvivalInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly catalog: ComboCatalog;
}

export interface AssessSurvivalResult {
  readonly fits: ReadonlyMap<number, SurvivalFit>;
  readonly rankedNodeIds: readonly number[];
}

// ---------------------------------------------------------------------------
// Pillar <-> Goal Mapping
// ---------------------------------------------------------------------------

const SURVIVAL_GOAL_SET: ReadonlySet<string> = new Set(SURVIVAL_DEFENSE_GOALS);

const PILLAR_TO_GOAL: Readonly<
  Partial<Record<SurvivalPillar, SurvivalDefenseGoal>>
> = {
  lifePool: "Life",
  recovery: "Life",
  armour: "Armour",
  evasion: "Evasion",
  energyShield: "EnergyShield",
  block: "Block",
};

/** `undefined` for pillars that help every build and cannot be a goal. */
export function getSurvivalGoalOfPillar(
  pillar: SurvivalPillar,
): SurvivalDefenseGoal | undefined {
  return PILLAR_TO_GOAL[pillar];
}

const UNIVERSAL_PILLARS: ReadonlySet<SurvivalPillar> = new Set([
  "resistance",
  "stability",
  "mitigation",
]);

const DEFAULT_FALLBACK_PILLARS: ReadonlySet<SurvivalPillar> = new Set([
  "resistance",
  "stability",
  "mitigation",
  "lifePool",
  "recovery",
]);

const PILLAR_ORDER: ReadonlyMap<SurvivalPillar, number> = new Map(
  SURVIVAL_PILLARS.map((pillar, index) => [pillar, index]),
);

// ---------------------------------------------------------------------------
// Survival Pillar & Conflict Patterns (self-targeted lines only)
// ---------------------------------------------------------------------------

const NON_SELF_CONSTRUCT_RE =
  /^(?:your\s+)?(?:shades?|offerings?)\b|\b(?:shades?|offerings?)\s+(?:have|gain|deal|recover|take|are|recoup)\b/i;

/** Damage that merely scales with a defence, e.g. "1% increased Damage per 1% Chance to Block". */
const DAMAGE_PER_DEFENCE_RE =
  /\b\d+%\s+(?:increased|more)\s+(?:[\w\s]*?)?damage\b[^,;.]*\bper\b/i;

const LIFE_POOL_RE =
  /(?:\+\d+\s+to|\d+%\s+(?:increased|more))\s+maximum\s+life\b|\bmaximum\s+life,\s*mana\b/i;

const RECOVERY_RE =
  /\blife\s+regeneration\b|\bregenerate\s+\d+(?:\.\d+)?%?\s+(?:of\s+(?:maximum\s+)?)?life\b|\blife\s+leech(?:ed)?\b|\bleech\s+\d+(?:\.\d+)?%?\s+of\b.*?\bas\s+life\b|\brecouped\s+as\s+life\b|\brecover\s+\d+(?:\.\d+)?%?\s+of\s+(?:maximum\s+)?life\b|\bgain\s+\d+\s+life\s+(?:per\s+enemy\s+killed|on\s+(?:kill|hit))\b|\blife\s+on\s+(?:kill|hit)\b|\blife\s+recovery\s+rate\b/i;

const ARMOUR_POSITIVE_RE =
  /(?:\+\d+\s+to|\d+%\s+(?:increased|more))\s+(?:global\s+)?armour\b|\barmour,\s*evasion(?:\s+and\s+energy\s+shield)?\b|\barmour\s+and\s+(?:evasion|energy\s+shield)\b|\bof\s+armour\s+also\s+applies\s+to\s+(?:elemental|fire|cold|lightning|chaos)\s+damage\b|\bdefend\s+with\s+\d+%\s+of\s+armour\b|\breduced\s+armour\s+break\s+taken\b|\barmour\s+from\s+equipped\b/i;

const ARMOUR_BREAK_OFFENSE_RE =
  /\bbreak\s+\d+%\s+increased\s+armour\b|\barmour\s+break\s+(?:duration|buildup)\b|\bfully\s+broken\s+armour\b/i;

const EVASION_POSITIVE_RE =
  /(?:\+\d+\s+to|\d+%\s+(?:increased|more))\s+evasion(?:\s+rating)?\b|\b(?:armour,\s*|armour\s+and\s+)evasion\b|\bevasion\s+and\s+energy\s+shield\b|\bevasion\s+rating\s+from\s+equipped\b|\bdeflection\s+rating\b|\bchance\s+to\s+deflect\b/i;

const ENERGY_SHIELD_POSITIVE_RE =
  /(?:\+\d+\s+to|\d+%\s+(?:increased|more))\s+(?:maximum\s+)?energy\s+shield\b|\b(?:armour,\s*evasion|armour|evasion)\s+and\s+energy\s+shield\b|\bmaximum\s+life,\s*mana\s+and\s+energy\s+shield\b|\benergy\s+shield\s+recharge\s+rate\b|\bfaster\s+start\s+of\s+energy\s+shield\s+recharge\b|\breduced\s+energy\s+shield\s+recharge\s+delay\b|\brecouped\s+as\s+(?:[\w,\s]*?\band\s+)?energy\s+shield\b|\benergy\s+shield\s+from\s+equipped\b|\benergy\s+shield\s+recovery\s+rate\b/i;

const BLOCK_POSITIVE_RE =
  /(?:\+\d+%?\s+to|\d+%\s+(?:increased|more))\s+(?:maximum\s+)?block\s+chance\b|\bchance\s+to\s+block\b/i;

const RESISTANCE_POSITIVE_RE =
  /\+\d+%?\s+to\s+(?:maximum\s+)?(?:all\s+)?(?:maximum\s+)?(?:elemental|fire|cold|lightning|chaos)\s+resistances?\b|\+\d+%?\s+to\s+(?:all|maximum)\s+resistances\b/i;

const STABILITY_POSITIVE_RE =
  /\b(?:stun|heavy\s+stun|freeze|ailment|elemental\s+ailment)\s+threshold\b|\bstun\s+recovery\b|\bchance\s+to\s+avoid\s+(?:being\s+)?(?:stunned|frozen|chilled|ignited|shocked|bleeding|poisoned|elemental\s+ailments?|ailments?)\b|\bimmune\s+to\b|\bunaffected\s+by\b|\bcannot\s+be\s+(?:frozen|chilled|ignited|shocked|stunned|poisoned|bleeding|maimed|hindered|blinded|cursed|slowed)\b|\bcannot\s+inflict\b.*?\bon\s+you\b|\breduced\s+duration\s+of\s+(?:chill|freeze|ignite|shock|stun|bleed|poison|ailments?|curses?|elemental\s+ailments?)\s+(?:inflicted\s+)?on\s+you\b|\breduced\s+magnitude\s+of\s+(?:ignite|bleeding|chill|shock|poison|ailments?|elemental\s+ailments?)\s+(?:inflicted\s+)?on\s+you\b|\breduced\s+(?:chill|freeze|ignite|shock|stun|bleed|poison|ailment|elemental\s+ailment)\s+(?:duration|effect)\s+on\s+you\b|\breduced\s+effect\s+of\s+(?:chill|shock|curses?|ailments?)\s+on\s+you\b|\breduced\s+slowing\s+potency\b|\bdebuffs?\s+on\s+you\s+expire\s+(?:\d+%\s+)?faster\b/i;

const MITIGATION_POSITIVE_RE =
  /\b\d+%\s+(?:reduced|less)\s+(?:[\w\s]*?)?damage\s+taken\b|\btake\s+\d+%\s+less\s+(?:[\w\s]*?)?damage\b|\btake\s+-\d+\s+(?:[\w\s]*?)?damage\b|\badditional\s+physical\s+damage\s+reduction\b|\breduced\s+extra\s+damage\s+from\s+critical\b|\bhits\s+against\s+you\s+have\s+\d+%\s+(?:reduced|less)\b|\bdamage\s+(?:from\s+hits\s+)?taken\s+as\b|\bdamage\s+of\s+enemies\s+hitting\s+you\s+(?:to\s+be|is)\s+unlucky\b/i;

// Conflict patterns (self-targeted negative stats weakening a defense goal)
const CONFLICT_PATTERNS: readonly {
  readonly goal: SurvivalDefenseGoal;
  readonly re: RegExp;
}[] = [
  {
    goal: "Life",
    re: /\b\d+%\s+(?:reduced|less)\s+(?:maximum\s+life|life\s+regeneration|life\s+recovery)\b|\b-\d+%?\s+to\s+maximum\s+life\b|\bmaximum\s+life\s+is\s+1\b|\bcannot\s+(?:regenerate|recover)\s+life\b|\bcannot\s+leech\s+life\b/i,
  },
  {
    goal: "Armour",
    re: /\b\d+%\s+(?:reduced|less)\s+(?:global\s+)?armour(?!\s+break\s+taken)\b|\barmour\s+is\s+(?:zero|0)\b|\b-\d+\s+to\s+armour\b/i,
  },
  {
    goal: "Evasion",
    re: /\b\d+%\s+(?:reduced|less)\s+(?:evasion|deflection)\b|\bevasion\s+is\s+(?:zero|0)\b|\bconverts?\s+all\s+evasion(?:\s+rating)?\s+to\b|\bcannot\s+evade\b/i,
  },
  {
    goal: "EnergyShield",
    re: /\b\d+%\s+(?:reduced|less)\s+(?:maximum\s+)?energy\s+shield\b|\benergy\s+shield\s+(?:is\s+(?:zero|0)|does\s+not\s+recharge)\b|\bconverts?\s+(?:all|100%\s+of)\s+(?:maximum\s+)?energy\s+shield\s+to\b|\bcannot\s+(?:recover|recharge)\s+energy\s+shield\b/i,
  },
  {
    goal: "Block",
    re: /\b\d+%\s+(?:reduced|less)\s+(?:maximum\s+)?block\s+chance\b|\bcannot\s+block\b/i,
  },
];

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

function sortPillars(pillars: Iterable<SurvivalPillar>): SurvivalPillar[] {
  return [...new Set(pillars)].sort(
    (a, b) => (PILLAR_ORDER.get(a) ?? 99) - (PILLAR_ORDER.get(b) ?? 99),
  );
}

export function getSelectedSurvivalGoals(
  focusTags: readonly string[],
): SurvivalDefenseGoal[] {
  const result: SurvivalDefenseGoal[] = [];
  const seen = new Set<string>();
  for (const tag of focusTags) {
    if (SURVIVAL_GOAL_SET.has(tag) && !seen.has(tag)) {
      seen.add(tag);
      result.push(tag as SurvivalDefenseGoal);
    }
  }
  return result;
}

function isPillarRelevantForGoals(
  pillar: SurvivalPillar,
  selectedGoals: ReadonlySet<string>,
): boolean {
  if (selectedGoals.size === 0) return DEFAULT_FALLBACK_PILLARS.has(pillar);
  const goal = PILLAR_TO_GOAL[pillar];
  return (
    (goal !== undefined && selectedGoals.has(goal)) ||
    UNIVERSAL_PILLARS.has(pillar)
  );
}

/** Whether a node currently supports any survival pillar (permanently or situationally). */
export function isActiveSurvivalFit(
  fit: SurvivalFit | undefined,
): fit is SurvivalFit {
  return (
    fit !== undefined &&
    (fit.status === "fits" || fit.status === "situational") &&
    fit.pillars.length > 0
  );
}

/** Whether an active survival fit supports a pillar that matters for the profile goals. */
export function isRelevantSurvivalFit(
  fit: SurvivalFit | undefined,
  focusTags: readonly string[],
): fit is SurvivalFit {
  if (!isActiveSurvivalFit(fit)) return false;
  const selectedGoals = new Set<string>(getSelectedSurvivalGoals(focusTags));
  return fit.pillars.some((p) => isPillarRelevantForGoals(p, selectedGoals));
}

/**
 * Extracts positive survival pillars from a single parsed stat line.
 * Strictly ignores non-self targets (enemy, minion, totem, companion) and drawbacks.
 */
export function extractSurvivalPillarsFromLine(
  line: ParsedPassiveStatLine,
): SurvivalPillar[] {
  if (line.target !== "self" || line.isDrawback) return [];
  const lower = line.lower;

  // Exclude non-self constructs (Shades, Offerings), damage scaling and penetration.
  // `line.domain` is no substitute: "offensive" also covers lines such as
  // "Every Rage also grants 1% increased Armour".
  if (
    NON_SELF_CONSTRUCT_RE.test(lower) ||
    DAMAGE_PER_DEFENCE_RE.test(lower) ||
    /\bpenetrates?\b/i.test(lower)
  ) {
    return [];
  }
  if (line.known) return sortPillars(line.known.pillars);

  const pillars: SurvivalPillar[] = [];

  if (LIFE_POOL_RE.test(lower)) {
    pillars.push("lifePool");
  }
  if (RECOVERY_RE.test(lower)) {
    pillars.push("recovery");
  }
  if (ARMOUR_POSITIVE_RE.test(lower) && !ARMOUR_BREAK_OFFENSE_RE.test(lower)) {
    pillars.push("armour");
  }
  if (EVASION_POSITIVE_RE.test(lower)) {
    pillars.push("evasion");
  }
  if (ENERGY_SHIELD_POSITIVE_RE.test(lower)) {
    pillars.push("energyShield");
  }
  if (BLOCK_POSITIVE_RE.test(lower)) {
    pillars.push("block");
  }
  if (RESISTANCE_POSITIVE_RE.test(lower)) {
    pillars.push("resistance");
  }
  if (STABILITY_POSITIVE_RE.test(lower)) {
    pillars.push("stability");
  }
  if (MITIGATION_POSITIVE_RE.test(lower)) {
    pillars.push("mitigation");
  }

  return pillars;
}

function extractConflictingGoalsFromLine(
  line: ParsedPassiveStatLine,
  selectedGoalSet: ReadonlySet<string>,
): SurvivalDefenseGoal[] {
  if (line.target !== "self" || selectedGoalSet.size === 0) return [];
  const conflicts: SurvivalDefenseGoal[] = [];
  for (const { goal, re } of CONFLICT_PATTERNS) {
    if (selectedGoalSet.has(goal) && re.test(line.lower)) {
      conflicts.push(goal);
    }
  }
  return conflicts;
}

/**
 * Determines whether a passive node's recognized effects are predominantly defensive
 * (used when a node qualifies for both offense #204 and survival #211 so UI lists
 * show it once under Survival when most of its effects are defensive).
 */
export function isPrimarilyDefensiveNode(
  node: PassiveNode,
  context: BuildConditionContext,
): boolean {
  const lines = parsePassiveStatLines(node.stats, context);
  let defensiveCount = 0;
  let offensiveCount = 0;
  for (const line of lines) {
    if (line.isDrawback) continue;
    const pillars = extractSurvivalPillarsFromLine(line);
    if (pillars.length > 0) {
      defensiveCount += 1;
    } else if (line.domain === "offensive") {
      offensiveCount += 1;
    }
  }
  return defensiveCount > offensiveCount;
}

// ---------------------------------------------------------------------------
// Ranking Helpers
// ---------------------------------------------------------------------------

interface RankedSurvivalEntry {
  readonly fit: SurvivalFit;
  readonly hasConflict: boolean;
  readonly matchedGoalCount: number;
  readonly permanentMatchedGoalCount: number;
  readonly relevantPillarCount: number;
  readonly permanentRelevantPillarCount: number;
  readonly totalPillarCount: number;
  readonly permanentCondition: boolean;
  readonly universalPillarCount: number;
}

function compareSurvivalEntries(
  a: RankedSurvivalEntry,
  b: RankedSurvivalEntry,
): number {
  // 0. Ein Knoten mit conflictsWithGoals steht nie vor einem ohne.
  if (a.hasConflict !== b.hasConflict) {
    return a.hasConflict ? 1 : -1;
  }

  // 1. Passt zu gewählten Defensivzielen (dauerhaft erfüllte Ziele vor situativen)
  if (b.matchedGoalCount !== a.matchedGoalCount) {
    return b.matchedGoalCount - a.matchedGoalCount;
  }
  if (b.permanentMatchedGoalCount !== a.permanentMatchedGoalCount) {
    return b.permanentMatchedGoalCount - a.permanentMatchedGoalCount;
  }

  // 2. Mehrere Säulen (zuerst relevante Säulen, dauerhaft vor situativ, dann Gesamtzahl)
  if (b.relevantPillarCount !== a.relevantPillarCount) {
    return b.relevantPillarCount - a.relevantPillarCount;
  }
  if (b.permanentRelevantPillarCount !== a.permanentRelevantPillarCount) {
    return b.permanentRelevantPillarCount - a.permanentRelevantPillarCount;
  }
  if (b.totalPillarCount !== a.totalPillarCount) {
    return b.totalPillarCount - a.totalPillarCount;
  }

  // 3. Bedingung dauerhaft erfüllt (fits vor situational)
  if (a.permanentCondition !== b.permanentCondition) {
    return a.permanentCondition ? -1 : 1;
  }

  // 4. Säulenübergreifend nützlich (resistance, stability, mitigation)
  if (b.universalPillarCount !== a.universalPillarCount) {
    return b.universalPillarCount - a.universalPillarCount;
  }

  // 5. Weniger Nachteile, dann kleinere ID
  if (a.fit.drawbacks.length !== b.fit.drawbacks.length) {
    return a.fit.drawbacks.length - b.fit.drawbacks.length;
  }
  return a.fit.nodeId - b.fit.nodeId;
}

/**
 * When multiple defense goals are selected (e.g. `Life` and `Armour`), ensures
 * that the leading ranked entries give balanced representation to every selected
 * goal instead of letting one pillar-rich goal crowd out all others in the top 8.
 */
function balanceTopGoals(
  sortedEntries: readonly RankedSurvivalEntry[],
  selectedGoals: readonly SurvivalDefenseGoal[],
): RankedSurvivalEntry[] {
  if (selectedGoals.length < 2) return [...sortedEntries];

  // Partition into conflict-free goal-matching entries vs the rest
  const goalMatching = sortedEntries.filter(
    (e) => !e.hasConflict && e.matchedGoalCount > 0,
  );
  const rest = sortedEntries.filter(
    (e) => e.hasConflict || e.matchedGoalCount === 0,
  );

  // Interleave top 2 rounds per selected goal (round-robin in goal order),
  // then append all remaining goal-matching entries in strict base sort order.
  const picked = new Set<number>();
  const head: RankedSurvivalEntry[] = [];
  const rounds = SURVIVAL_GUIDE.coveredFrom; // 2 per goal

  for (let round = 0; round < rounds; round += 1) {
    for (const goal of selectedGoals) {
      const candidate = goalMatching.find(
        (e) => !picked.has(e.fit.nodeId) && e.fit.matchedGoals.includes(goal),
      );
      if (candidate) {
        picked.add(candidate.fit.nodeId);
        head.push(candidate);
      }
    }
  }

  const remainingGoalMatching = goalMatching.filter(
    (e) => !picked.has(e.fit.nodeId),
  );
  return [...head, ...remainingGoalMatching, ...rest];
}

// ---------------------------------------------------------------------------
// Core Assessment (#211)
// ---------------------------------------------------------------------------

/** `assessSurvivalInSteps` in one go. */
export function assessSurvival(input: AssessSurvivalInput): AssessSurvivalResult {
  return finishSteps(assessSurvivalInSteps(input));
}

/**
 * Evaluates all main-tree Notables & Keystones for defensive / survival value
 * against the BuildPlan's selected defense focusTags and skill-derived conditions.
 */
export function* assessSurvivalInSteps(
  input: AssessSurvivalInput,
): Steps<AssessSurvivalResult> {
  const { tree, buildPlan, catalog } = input;
  const getBuild = createChargeViews(input, (view) => {
    const { context, slots } = buildSlotProfiles(buildPlan, catalog, tree, view);
    const curatedBuild: CuratedBuild = {
      traits: collectBuildTraits(input, view),
      slots,
      focusTags: buildPlan.focusTags,
    };
    return { context, curatedBuild };
  });
  const selectedGoals = getSelectedSurvivalGoals(buildPlan.focusTags);
  const selectedGoalSet = new Set<string>(selectedGoals);

  const fits = new Map<number, SurvivalFit>();
  const rankedEntries: RankedSurvivalEntry[] = [];

  yield;
  for (const rawNode of tree.dataset.nodes) {
    if (rawNode.kind !== "notable" && rawNode.kind !== "keystone") continue;
    if (rawNode.ascendancyName) continue;
    yield;

    const node = resolvePassiveNodeForClass(rawNode, buildPlan.meta.className);
    const { context, curatedBuild } = getBuild(node);
    const unlockCond = evaluateNodeUnlockCondition(node, context);
    const effectiveLines = parsePassiveStatLines(node.stats, context);

    const drawbacks: number[] = [];
    const conflictSet = new Set<SurvivalDefenseGoal>();
    const allConditions: PassiveCondition[] = [];
    if (unlockCond) {
      allConditions.push(unlockCond);
    }

    let hasAnyRecognizedLine = false;
    const metPillars = new Set<SurvivalPillar>();
    const situationalPillars = new Set<SurvivalPillar>();
    const blockedPillars = new Set<SurvivalPillar>();
    const activeLines: ParsedPassiveStatLine[] = [];

    for (const line of effectiveLines) {
      if (line.domain !== "unknown") {
        hasAnyRecognizedLine = true;
      }

      // Check for conflicts against selected defense goals on any self-targeted line
      const lineConflicts = extractConflictingGoalsFromLine(
        line,
        selectedGoalSet,
      );
      for (const goal of lineConflicts) {
        conflictSet.add(goal);
      }

      if (line.isDrawback) {
        drawbacks.push(line.statIndex);
        continue;
      }

      const linePillars = extractSurvivalPillarsFromLine(line);
      if (linePillars.length === 0) continue;

      hasAnyRecognizedLine = true;
      for (const c of line.conditions) {
        allConditions.push(c);
      }

      const lineHasMissing = line.conditions.some((c) => c.state === "missing");
      const lineHasOpen = line.conditions.some((c) => c.state === "open");
      const lineHasSituational = line.conditions.some(
        (c) => c.state === "situational",
      );
      const lineBlocked = lineHasMissing || lineHasOpen;

      if (!lineBlocked) activeLines.push(line);
      const targetSet = lineBlocked
        ? blockedPillars
        : lineHasSituational
          ? situationalPillars
          : metPillars;

      for (const pillar of linePillars) {
        targetSet.add(pillar);
      }
    }

    const entry = findReplacingEntry(tree.dataset, node);
    const curated =
      entry &&
      rateMainTreePassive(entry, node, {}, curatedBuild, getLockedReason(unlockCond)).survival;
    if (curated) {
      // The entry covers every line, and `fitsWhen` names the conditions.
      for (const pillars of [metPillars, situationalPillars, blockedPillars]) pillars.clear();
      for (const pillar of curated.pillars) {
        if (curated.status === "fits") metPillars.add(pillar);
        else if (curated.status === "situational") situationalPillars.add(pillar);
      }
      activeLines.length = 0;
    }

    const dedupedConditions = dedupeConditions(
      curated ? (unlockCond ? [unlockCond] : []) : allConditions,
    );
    const unlockBlocked =
      unlockCond !== undefined && unlockCond.state === "missing";

    let status: PassiveFitStatus;
    let pillars: SurvivalPillar[] = [];

    if (!unlockBlocked && metPillars.size > 0) {
      status = "fits";
      pillars = sortPillars([...metPillars, ...situationalPillars]);
    } else if (!unlockBlocked && situationalPillars.size > 0) {
      status = "situational";
      pillars = sortPillars(situationalPillars);
    } else if (
      (unlockBlocked && (metPillars.size > 0 || situationalPillars.size > 0)) ||
      blockedPillars.size > 0
    ) {
      status = "wouldFit";
      pillars = sortPillars(
        metPillars.size > 0
          ? [...metPillars, ...situationalPillars]
          : situationalPillars.size > 0
            ? situationalPillars
            : blockedPillars,
      );
    } else if (!hasAnyRecognizedLine) {
      status = "unknown";
    } else {
      status = "noFit";
    }
    if (curated) {
      status = curated.status;
      if (status === "wouldFit") pillars = sortPillars(curated.pillars);
    }

    // Determine matched goals (in selectedGoals order), distinguishing permanent vs situational
    const matchedGoalSet = new Set<string>();
    for (const pillar of pillars) {
      const goal = PILLAR_TO_GOAL[pillar];
      if (goal && selectedGoalSet.has(goal)) {
        matchedGoalSet.add(goal);
      }
    }
    const matchedGoals = selectedGoals.filter((g) => matchedGoalSet.has(g));
    const conflictsWithGoals = selectedGoals.filter((g) => conflictSet.has(g));

    const permanentMatchedGoalSet = new Set<string>();
    if (!unlockBlocked) {
      for (const pillar of metPillars) {
        const goal = PILLAR_TO_GOAL[pillar];
        if (goal && selectedGoalSet.has(goal)) {
          permanentMatchedGoalSet.add(goal);
        }
      }
    }
    const permanentMatchedGoalCount = permanentMatchedGoalSet.size;

    const isRelevantPillar = (p: SurvivalPillar): boolean =>
      isPillarRelevantForGoals(p, selectedGoalSet);

    // Relevant pillars for ranking & inclusion:
    // - With selected defense goals: goal-matched pillars + universal pillars (resistance, stability, mitigation)
    // - Without defense goals: universal pillars + lifePool + recovery
    const relevantPillars = pillars.filter(isRelevantPillar);
    const permanentRelevantPillarCount = unlockBlocked
      ? 0
      : [...metPillars].filter(isRelevantPillar).length;

    const universalPillarCount = pillars.filter((p) =>
      UNIVERSAL_PILLARS.has(p),
    ).length;

    // Strictly monotonic score matching `compareSurvivalEntries` (base ranking order
    // before multi-goal top-slot interleaving in `balanceTopGoals`).
    let score = 0;
    if (status === "fits" || status === "situational" || status === "wouldFit") {
      const conflictFreeBase =
        conflictsWithGoals.length === 0 ? 100_000_000 : 0;
      const activeBase = status === "wouldFit" ? 0 : 50_000_000;
      score = Math.max(
        1,
        conflictFreeBase +
          activeBase +
          matchedGoals.length * 5_000_000 +
          permanentMatchedGoalCount * 800_000 +
          relevantPillars.length * 80_000 +
          permanentRelevantPillarCount * 8_000 +
          pillars.length * 800 +
          (status === "fits" ? 400 : 0) +
          universalPillarCount * 100 -
          Math.min(drawbacks.length, 9) * 10,
      );
    }

    // Language-neutral reasons
    const reasons: PassiveFitReason[] = [];
    if (status === "fits" || status === "situational") {
      for (const goal of matchedGoals) {
        reasons.push({
          code: "survival.matchesGoal",
          params: { goal },
        });
      }
      for (const pillar of pillars) {
        reasons.push({
          code: "survival.supportsPillar",
          params: { pillar },
        });
      }
      for (const goal of conflictsWithGoals) {
        reasons.push({
          code: "survival.conflictsWithGoal",
          params: { goal },
        });
      }
      if (status === "situational" && !curated) {
        // Every active line only works at times here. One that serves a goal comes first.
        const shownLine =
          activeLines.find((line) =>
            extractSurvivalPillarsFromLine(line).some((pillar) =>
              matchedGoalSet.has(PILLAR_TO_GOAL[pillar] ?? ""),
            ),
          ) ?? activeLines[0]!;
        reasons.push({
          code: "survival.situational",
          params: { condition: quoteSituation(node.stats, shownLine) },
        });
      }
    } else if (status === "wouldFit") {
      const missingCond =
        (unlockBlocked ? unlockCond : undefined) ??
        dedupedConditions.find(
          (c) => c.state === "missing" || c.state === "open",
        );
      if (missingCond || !curated) {
        reasons.push({
          code: "survival.missingCondition",
          params: {
            kind: missingCond?.kind ?? "state",
            ...(missingCond?.value !== undefined
              ? { value: missingCond.value }
              : {}),
          },
        });
      }
    }

    const fit: SurvivalFit = {
      nodeId: node.id,
      status,
      pillars,
      matchedGoals,
      conditions: dedupedConditions,
      enemyStates:
        status === "fits" || status === "situational"
          ? collectEnemyStates(activeLines, context)
          : [],
      conflictsWithGoals,
      drawbacks,
      score,
      reasons,
    };

    fits.set(node.id, fit);

    // Include in rankedNodeIds if active (fits/situational) and relevant to goals or fallback pillars
    if (
      (status === "fits" || status === "situational") &&
      relevantPillars.length > 0
    ) {
      rankedEntries.push({
        fit,
        hasConflict: conflictsWithGoals.length > 0,
        matchedGoalCount: matchedGoals.length,
        permanentMatchedGoalCount,
        relevantPillarCount: relevantPillars.length,
        permanentRelevantPillarCount,
        totalPillarCount: pillars.length,
        permanentCondition: status === "fits",
        universalPillarCount,
      });
    }
  }

  rankedEntries.sort(compareSurvivalEntries);
  const balancedEntries = balanceTopGoals(rankedEntries, selectedGoals);

  return {
    fits,
    rankedNodeIds: balancedEntries.map((e) => e.fit.nodeId),
  };
}

// ---------------------------------------------------------------------------
// Coverage Evaluation (#211)
// ---------------------------------------------------------------------------

/**
 * Evaluates how well the allocated and marked notables cover each selected defensive profile
 * goal and whether the survival share of the marked ones is below `SURVIVAL_GUIDE.minShareOfMarked`.
 *
 * When `offenseFits` (#204) is supplied, notables that support both offense and survival
 * are counted in both `offenseCount` and `survivalCount`, while `minShareOfMarked`
 * continues to divide `survivalCount` by the total number of distinct marked notables.
 *
 * `allocatedNodeIds` can be all nodes of an imported tree, of which only notables and keystones
 * count. They only matter for the goals: most finished characters are below `minShareOfMarked`.
 */
export function evaluateSurvivalCoverage(
  markedNodeIds: readonly number[],
  survival: ReadonlyMap<number, SurvivalFit>,
  focusTags: readonly string[],
  offenseFits?: ReadonlyMap<number, PassiveFit>,
  allocatedNodeIds: readonly number[] = [],
): SurvivalCoverage {
  // `survival` rates every notable and keystone of the main tree, but no small nodes.
  const allocated = new Set(allocatedNodeIds.filter((nodeId) => survival.has(nodeId)));
  const uniqueMarked = [...new Set(markedNodeIds)];
  const selectedGoals = getSelectedSurvivalGoals(focusTags);

  let survivalCount = 0;
  let offenseCount = 0;

  for (const nodeId of uniqueMarked) {
    const survivalFit = survival.get(nodeId);
    const isActiveSurvival = isActiveSurvivalFit(survivalFit);
    if (isActiveSurvival) {
      survivalCount += 1;
    }

    if (offenseFits) {
      const offenseFit = offenseFits.get(nodeId);
      const isActiveOffense =
        offenseFit !== undefined &&
        (offenseFit.status === "fits" || offenseFit.status === "situational");
      if (isActiveOffense || !isActiveSurvival) {
        offenseCount += 1;
      }
    } else if (!isActiveSurvival) {
      offenseCount += 1;
    }
  }

  const goals = selectedGoals.map((goal) => {
    const coveringIds = [...new Set([...allocated, ...uniqueMarked])]
      .filter((nodeId) => {
        const fit = survival.get(nodeId);
        if (!fit) return false;
        if (fit.status !== "fits" && fit.status !== "situational") return false;
        if (fit.conflictsWithGoals.includes(goal)) return false;
        return fit.pillars.some((pillar) => PILLAR_TO_GOAL[pillar] === goal);
      })
      .sort((a, b) => a - b);

    const level: "open" | "thin" | "covered" =
      coveringIds.length >= SURVIVAL_GUIDE.coveredFrom
        ? "covered"
        : coveringIds.length > 0
          ? "thin"
          : "open";

    return {
      goal,
      markedNodeIds: coveringIds.filter((nodeId) => !allocated.has(nodeId)),
      allocatedNodeIds: coveringIds.filter((nodeId) => allocated.has(nodeId)),
      level,
    };
  });

  const totalMarked = uniqueMarked.length;
  const needsMoreSurvival =
    totalMarked >= SURVIVAL_GUIDE.shareCheckFrom &&
    survivalCount / totalMarked + 1e-9 < SURVIVAL_GUIDE.minShareOfMarked;

  return {
    goals,
    offenseCount,
    survivalCount,
    needsMoreSurvival,
  };
}
