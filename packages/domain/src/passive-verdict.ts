import { resolveSlotMechanics } from "./combo-graph.js";
import {
  MECHANIC_TAGS,
  type MechanicTag,
  type PassiveNode,
} from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  buildPassiveConditionContext,
  collectEnemyStates,
  evaluateNodeUnlockCondition,
  IMMOBILISED_STATE,
  IMMOBILISING_MECHANICS,
  type AssessPassivesInput,
  type BuildConditionContext,
  type ParsedPassiveStatLine,
  type PassiveCondition,
  type PassiveDamageType,
  type PassiveEnemyState,
  type PassiveFit,
  type PassiveFitReason,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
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

/** Things a passive can build on besides damage types and mechanics. */
export const PASSIVE_SKILL_TOPICS = [
  "allies",
  "area",
  "attack",
  "ballista",
  "banner",
  "channelling",
  "companion",
  "cooldown",
  "damageOverTime",
  "damagingSpell",
  "duration",
  "fragment",
  "grenade",
  "hazard",
  "herald",
  "melee",
  "minion",
  "offering",
  "plant",
  "projectile",
  "ranged",
  "sandDisk",
  "slam",
  "spell",
  "strike",
  "totem",
  "warcry",
] as const;
export type PassiveSkillTopic = (typeof PASSIVE_SKILL_TOPICS)[number];

export type PassiveTopic =
  | `damage.${PassiveDamageType}`
  | `mechanic.${MechanicTag}`
  | `skill.${PassiveSkillTopic}`;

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

// ---------------------------------------------------------------------------
// What the build has
// ---------------------------------------------------------------------------

interface BuildTraits {
  readonly hasSkills: boolean;
  /**
   * Lower-case skill types and tags of all skills, including the further skills of a gem, socketed
   * skills, and active supports. The rating only looks at the main skill. To claim that something is
   * missing, all of them must lack it.
   */
  readonly traces: ReadonlySet<string>;
  readonly mechanics: ReadonlySet<MechanicTag>;
  readonly hasDamagingSpell: boolean;
  /** The same per skill slot. */
  readonly slots: ReadonlyMap<string, BuildTraits>;
}

const EMPTY_SLOTS: ReadonlyMap<string, BuildTraits> = new Map();

function collectBuildTraits({
  buildPlan,
  catalog,
}: AssessPassivesInput): BuildTraits {
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]));
  const supportsById = new Map(
    catalog.supports.map((support) => [support.id, support]),
  );
  const traces = new Set<string>();
  const mechanics = new Set<MechanicTag>();
  const slots = new Map<string, BuildTraits>();

  for (const slot of buildPlan.skillSlots) {
    const resolved = resolveSlotMechanics(slot, skillsById, supportsById);
    if (!resolved) continue;
    const slotTraces = new Set<string>();
    const slotMechanics = new Set(
      [...resolved.produces, ...resolved.consumes].map((m) => m.mechanic),
    );
    let hasDamagingSpell = false;
    const added = resolved.activeSupports.flatMap((support) => [
      ...support.tags,
      ...support.addSkillTypes,
    ]);
    const parts = [resolved.skill, ...resolved.activeSocketedSkills].flatMap(
      (skill) => [
        { ...skill, types: [...skill.skillTypes, ...skill.tags] },
        ...(skill.secondarySkills ?? []).map((secondary) => ({
          ...secondary,
          types: secondary.skillTypes,
        })),
      ],
    );
    for (const { types, skillParts = [] } of parts) {
      const own = new Set(
        [
          ...types,
          ...added,
          ...skillParts.flatMap((part) =>
            (part.physicalConversion ?? []).map(({ element }) => element),
          ),
        ].map((type) => type.toLowerCase()),
      );
      for (const type of own) slotTraces.add(type);
      hasDamagingSpell ||=
        own.has("spell") &&
        ["hit", "damage", "damageovertime"].some((type) => own.has(type));
    }
    for (const type of slotTraces) traces.add(type);
    for (const mechanic of slotMechanics) mechanics.add(mechanic);
    slots.set(slot.id, {
      hasSkills: true,
      traces: slotTraces,
      mechanics: slotMechanics,
      hasDamagingSpell,
      slots: EMPTY_SLOTS,
    });
  }
  return {
    hasSkills: slots.size > 0,
    traces,
    mechanics,
    hasDamagingSpell: [...slots.values()].some((s) => s.hasDamagingSpell),
    slots,
  };
}

/** Any of these skill types or tags means that the build can use the topic. */
const SKILL_TOPIC_TRACES: Readonly<
  Record<Exclude<PassiveSkillTopic, "damagingSpell">, readonly string[]>
> = {
  allies: [],
  area: ["area"],
  attack: ["attack"],
  ballista: ["totemsareballistae"],
  banner: ["banner"],
  channelling: ["channel", "channelled", "channelling"],
  companion: ["companion", "createscompanion", "createspackcompanion"],
  cooldown: ["cooldown", "dynamiccooldown"],
  // Fire damage can ignite.
  damageOverTime: ["damageovertime", "degenonlyspelldamage", "fire"],
  duration: ["duration", "auraduration"],
  fragment: ["fragment", "icefragment"],
  grenade: ["grenade"],
  hazard: ["hazard"],
  herald: ["herald"],
  melee: ["melee", "meleesingletarget"],
  minion: [
    "minion",
    "createsminion",
    "createsskeletonminion",
    "createsundeadminion",
    "createsdemonminion",
    "commandableminion",
    "commandsminions",
    "golem",
  ],
  offering: ["offering"],
  plant: ["plant"],
  projectile: ["projectile"],
  ranged: ["rangedattack", "bow", "crossbowskill", "projectile"],
  sandDisk: ["createssanddisk"],
  slam: ["slam"],
  spell: ["spell"],
  strike: ["strike"],
  totem: [
    "totem",
    "summonstotem",
    "summonsattacktotem",
    "totemsareballistae",
    "usedbytotem",
  ],
  warcry: ["warcry"],
};

/** Damage that causes a mechanic by itself, even if no skill is built around it. */
const NATIVE_MECHANIC_TRACES: Readonly<
  Partial<Record<MechanicTag, readonly string[]>>
> = {
  Chill: ["cold"],
  Freeze: ["cold"],
  Ignite: ["fire"],
  Shock: ["lightning"],
  Stun: ["hit"],
  Rage: ["consumesrage"],
  EnduranceCharge: ["skillconsumesendurancechargesonuse"],
  FrenzyCharge: ["skillconsumesfrenzychargesonuse"],
  PowerCharge: ["skillconsumespowerchargesonuse"],
  Curse: ["appliescurse", "hex"],
  Corpse: ["cantargetunusablecorpse", "targetsdestructiblecorpses"],
  ArmourBreak: ["nondamagearmourbreak", "consumesfullybrokenarmour"],
  Maim: ["appliesmaim"],
  Parried: ["appliesparried"],
};

/** False only if nothing in the build has anything to do with the topic. */
function canUseTopic(topic: PassiveTopic, build: BuildTraits): boolean {
  const { traces, mechanics } = build;
  const hasAny = (types: readonly string[]) =>
    types.some((type) => traces.has(type));
  const [group, value] = topic.split(".") as [string, string];

  if (group === "mechanic") {
    const mechanic = value as MechanicTag;
    return (
      mechanics.has(mechanic) ||
      traces.has(value.toLowerCase()) ||
      hasAny(NATIVE_MECHANIC_TRACES[mechanic] ?? [])
    );
  }
  if (group === "damage") {
    if (value === "Elemental") return hasAny(["cold", "fire", "lightning"]);
    // Attacks start with the physical damage of the weapon.
    return hasAny(
      value === "Physical" ? ["physical", "attack"] : [value.toLowerCase()],
    );
  }
  const skillTopic = value as PassiveSkillTopic;
  if (skillTopic === "damagingSpell") return build.hasDamagingSpell;
  if (skillTopic === "allies") {
    return (["minion", "companion", "totem"] as const).some((ally) =>
      hasAny(SKILL_TOPIC_TRACES[ally]),
    );
  }
  return (
    hasAny(SKILL_TOPIC_TRACES[skillTopic]) ||
    (skillTopic === "damageOverTime" &&
      (["Bleed", "Poison", "Ignite"] as const).some((m) => mechanics.has(m)))
  );
}

// ---------------------------------------------------------------------------
// What a stat line builds on
// ---------------------------------------------------------------------------

/**
 * The stat parser sees a damage type or a mechanic in these lines, but they do not boost it:
 * conversions, "Deal no ... Damage", parried hits, and effects of enemies' hits on the player.
 */
const NOT_A_BOOST_RE =
  /\bconvert(?:s|ed)?\b|\bdeals?\s+no\b|\bhits\s+taken\b|\byour\s+heavy\s+stun\s+buildup\b|\bparrying\b/i;
/** Damage that does not come from the skills themselves, so their damage types do not matter. */
const OWN_DAMAGE_RE = /\bexplode\b|\badds\s+\d+\s+to\s+\d+\b/i;
/** Rage strengthens attacks by itself, no skill has to use it. */
const GRANTS_RAGE_RE = /\b(?:gain|regenerate)\s+\d+\s+rage\b/i;
/** The passive causes the mechanic itself, e.g. "Attacks have 10% chance to Maim on Hit". */
const GRANTS_MECHANIC_RE = /\bchance\s+to\s+(?:\w+\s+){1,3}on\s+hit\b/i;
const SPELL_SUBJECT_RE =
  /\b(?:fire|cold|lightning|chaos|physical|echoed|triggered)\s+spells?\b/i;

const SKILL_SUBJECT_RULES: readonly (readonly [RegExp, PassiveSkillTopic])[] = [
  [/\bsand\s+disks?\b/i, "sandDisk"],
  [/\bplant\s+skills?\b/i, "plant"],
  [/\bgrenade\s+skills?\b/i, "grenade"],
  [/\bhazard\s+skills?\b/i, "hazard"],
  [/\bbanner\s+skills?\b/i, "banner"],
  [/\boffering\s+skills?\b/i, "offering"],
  [/\bballista\s+skills?\b/i, "ballista"],
  [/\bfragment\s+skills?\b/i, "fragment"],
  [/\bherald\s+skills?\b/i, "herald"],
  [/\bwarcr(?:y|ies|ied)\b/i, "warcry"],
];

/** Topic of a skill type that PoB2 names as a requirement. */
const TOPIC_BY_SKILL_TYPE: ReadonlyMap<string, PassiveSkillTopic> = new Map(
  (
    [
      "area",
      "attack",
      "ballista",
      "banner",
      "channelling",
      "companion",
      "grenade",
      "hazard",
      "herald",
      "minion",
      "slam",
      "spell",
      "warcry",
    ] as const
  ).flatMap((topic) =>
    SKILL_TOPIC_TRACES[topic].map((type) => [type, topic] as const),
  ),
);

const CHARGE_RULES: readonly (readonly [RegExp, MechanicTag])[] = [
  [/\bendurance\b[^.]*\bcharge/i, "EnduranceCharge"],
  [/\bfrenzy\b[^.]*\bcharge/i, "FrenzyCharge"],
  [/\bpower\b[^.]*\bcharge/i, "PowerCharge"],
  [/\bevery\s+(?:\w+\s+)?rage\b/i, "Rage"],
];

/** Things the rating does not know about, so it cannot tell whether the build has them. */
const UNRATED_SUBJECT_RE =
  /\b(?:detonator\s+skills|archon\s+buffs?|(?:jagged|blood|chilled|shocked|ignited)\s+ground|molten\s+fissures|storm\s+and\s+plant\s+spells|thorns|ancestrally\s+boosted\s+attacks|consuming\s+heat|per\s+combo\s+consumed|opening\s+blows)\b/i;

function isMechanicTag(value: string | undefined): value is MechanicTag {
  return (MECHANIC_TAGS as readonly (string | undefined)[]).includes(value);
}

/** Topics that can stand in for each other: the build needs only one of them. */
type TopicGroup = readonly PassiveTopic[];

const canUseAny = (group: TopicGroup, build: BuildTraits) =>
  group.some((topic) => canUseTopic(topic, build));

/** Topics of a condition that stands for something the build has or lacks. Any one meets it. */
function getConditionTopics(condition: PassiveCondition): TopicGroup {
  switch (condition.kind) {
    case "minion":
    case "totem":
    case "companion":
      return [`skill.${condition.kind}`];
    case "state":
      if (condition.value === IMMOBILISED_STATE) {
        return IMMOBILISING_MECHANICS.map((m) => `mechanic.${m}` as const);
      }
      return isMechanicTag(condition.value)
        ? [`mechanic.${condition.value}`]
        : [];
    default:
      return [];
  }
}

/**
 * Everything a line builds on, as far as the planner can tell. Empty if it cannot. The build needs
 * one topic of each group.
 */
function getLineTopics(
  line: ParsedPassiveStatLine,
  build: BuildTraits,
): TopicGroup[] {
  const { lower, scope, offensiveEffects } = line;
  // For allies nothing else matters, e.g. not whether a skill deals the damage type.
  if (/\ballies\s+in\s+your\s+presence\b/i.test(lower)) return [["skill.allies"]];
  if (
    line.target === "minion" ||
    line.target === "totem" ||
    line.target === "companion"
  ) {
    const targetTopic: PassiveTopic = `skill.${line.target}`;
    return [[targetTopic]];
  }
  if (/\btotems?\b/i.test(lower)) return [["skill.totem"]];

  const spellTopic: PassiveTopic = build.traces.has("spell")
    ? "skill.damagingSpell"
    : "skill.spell";
  const topics = new Set<PassiveTopic>();
  if (scope.requiresSpell || SPELL_SUBJECT_RE.test(lower)) {
    topics.add(spellTopic);
  }
  const toGroups = (): TopicGroup[] => [...topics].map((topic) => [topic]);
  if (NOT_A_BOOST_RE.test(lower)) return toGroups();

  if (scope.requiresAttack) topics.add("skill.attack");
  if (scope.requiresMelee) topics.add("skill.melee");
  for (const [re, topic] of SKILL_SUBJECT_RULES) {
    if (re.test(lower)) topics.add(`skill.${topic}`);
  }
  for (const type of scope.skillTypes) {
    const topic = TOPIC_BY_SKILL_TYPE.get(type.toLowerCase());
    if (topic) topics.add(topic === "spell" ? spellTopic : `skill.${topic}`);
  }
  const anyOf: TopicGroup[] = [];
  for (const condition of line.conditions) {
    const conditionTopics = getConditionTopics(condition);
    if (conditionTopics.length > 1) anyOf.push(conditionTopics);
    else for (const topic of conditionTopics) topics.add(topic);
  }
  if (OWN_DAMAGE_RE.test(lower)) return [...toGroups(), ...anyOf];

  /** Boosted mechanics, e.g. "Duration of Ignite, Shock and Chill": one is enough. */
  const boosted = new Set<PassiveTopic>();
  for (const effect of offensiveEffects) {
    switch (effect.kind) {
      case "attackSpeed":
        topics.add("skill.attack");
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "attackDamage":
      case "attackAreaDamage":
      case "attackAreaOfEffect":
      case "accuracy":
        topics.add("skill.attack");
        break;
      case "spellDamage":
        topics.add(spellTopic);
        break;
      case "castSpeed":
        topics.add("skill.spell");
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "meleeDamage":
        topics.add("skill.melee");
        break;
      case "rangedDamage":
        topics.add("skill.ranged");
        break;
      case "projectileDamage":
      case "projectile":
        topics.add("skill.projectile");
        break;
      case "areaDamage":
      case "areaOfEffect":
        topics.add("skill.area");
        break;
      case "damageOverTime":
      case "cooldown":
      case "duration":
      case "warcry":
      case "herald":
      case "strike":
      case "slam":
      case "channelling":
        topics.add(`skill.${effect.kind}`);
        break;
      case "damageType":
      case "penetration":
      case "skillLevel":
      case "attackAndCastSpeed":
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "extraDamage":
        if (effect.sourceDamageType) {
          topics.add(`damage.${effect.sourceDamageType}`);
        }
        break;
      case "mechanic":
        if (
          effect.mechanic &&
          !effect.mechanic.endsWith("Charge") &&
          !GRANTS_MECHANIC_RE.test(lower) &&
          !(effect.mechanic === "Rage" && GRANTS_RAGE_RE.test(lower))
        ) {
          boosted.add(`mechanic.${effect.mechanic}`);
        }
        break;
      case "mark":
        topics.add("mechanic.Mark");
        break;
      case "curse":
        topics.add("mechanic.Curse");
        break;
      case "genericDamage":
      case "skillSpeed":
      case "crit":
        break;
    }
  }
  if (offensiveEffects.length > 0) {
    // The parser only sees the last one in "Endurance, Frenzy and Power Charge".
    for (const [re, mechanic] of CHARGE_RULES) {
      if (re.test(lower)) boosted.add(`mechanic.${mechanic}`);
    }
  }
  // What a condition already asks for is no alternative.
  const alternatives = [...boosted].filter((topic) => !topics.has(topic));
  return [
    ...toGroups(),
    ...anyOf,
    ...(alternatives.length > 0 ? [alternatives] : []),
  ];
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

interface AnalyzedLine {
  readonly line: ParsedPassiveStatLine;
  /** All stat lines of the sentence. */
  readonly statIndexes: readonly number[];
  /** Something the line depends on and the planner knows nothing about. */
  readonly unratedSubject: string | undefined;
  /** With the rest of the sentence when the data splits it over two lines. */
  readonly text: string;
  readonly isDrawback: boolean;
  readonly pillars: readonly SurvivalPillar[];
  /** The build needs one topic of each group. */
  readonly topicGroups: readonly TopicGroup[];
  readonly topics: readonly PassiveTopic[];
  readonly utilities: readonly PassiveUtility[];
}

function analyzeLines(
  node: PassiveNode,
  context: BuildConditionContext,
  build: BuildTraits,
): AnalyzedLine[] {
  const isContinuation = (stat: string | undefined) =>
    stat !== undefined && /^[a-z]/.test(stat);
  const lines = parseNodeLinesWithHeaderConditions(node, context)
    .filter((line) => line.statIndex === 0 || !isContinuation(line.raw))
    .map((line) => {
      const statIndexes = [line.statIndex];
      while (isContinuation(node.stats[statIndexes.at(-1)! + 1])) {
        statIndexes.push(statIndexes.at(-1)! + 1);
      }
      const text = statIndexes.map((index) => node.stats[index]).join(" ");
      const drawback = isDrawback(line);
      const topicGroups =
        drawback || line.domain === "unknown" ? [] : getLineTopics(line, build);
      return {
        line,
        statIndexes,
        unratedSubject: line.conditions.some(({ state }) => state !== "met")
          ? undefined
          : text.match(UNRATED_SUBJECT_RE)?.[0],
        text,
        isDrawback: drawback,
        pillars: extractSurvivalPillarsFromLine(line),
        topicGroups,
        topics: unique(topicGroups.flat()),
        utilities:
          drawback || line.target !== "self"
            ? []
            : unique([
                ...UTILITY_RULES.filter(([re]) => re.test(text)).map(
                  ([, id]) => id,
                ),
                ...(line.known?.utilities ?? []),
              ]),
      };
    });

  // A passive that grants Rage itself needs no skill for it, only what brings the Rage.
  const source = lines.find(({ line }) => GRANTS_RAGE_RE.test(line.lower));
  if (!source) return lines;
  return lines.map((entry) => {
    if (!entry.topics.includes("mechanic.Rage")) return entry;
    const topicGroups = [
      ...entry.topicGroups
        .map((group) => group.filter((topic) => topic !== "mechanic.Rage"))
        .filter((group) => group.length > 0),
      ...source.topicGroups,
    ];
    return { ...entry, topicGroups, topics: unique(topicGroups.flat()) };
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

/** Whether the line reaches this skill. Mechanics may come from any other skill. */
function reachesSlot(
  { topicGroups }: AnalyzedLine,
  slotId: string,
  build: BuildTraits,
): boolean {
  const slot = build.slots.get(slotId);
  return (
    slot !== undefined &&
    topicGroups.every((group) =>
      group.some((topic) =>
        canUseTopic(topic, topic.startsWith("skill.") ? slot : build),
      ),
    )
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
  // It is generous with special skills, though. Here a benefit has to hold for the skill itself.
  const benefits = offense.benefits.filter(({ statIndex, slotId }) =>
    offenseLines.some(
      (entry) =>
        entry.statIndexes.includes(statIndex) &&
        !entry.unratedSubject &&
        reachesSlot(entry, slotId, build),
    ),
  );
  const usedStats = new Set(benefits.map((b) => b.statIndex));
  const activeOffense =
    offense.status === "fits" || offense.status === "situational"
      ? offenseLines.filter(({ statIndexes }) =>
          statIndexes.some((index) => usedStats.has(index)),
        )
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
      // "Detonator skills": no skill matches, but the planner cannot tell whether one would.
      ...(offense.status === "noFit"
        ? lines.filter(
            ({ line, unratedSubject }) =>
              unratedSubject && line.offensiveEffects.length > 0,
          )
        : offenseLines),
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
      ({ line, statIndexes, isDrawback: harmful, pillars, topics, utilities }) =>
        !harmful &&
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
      slotIds: unique(benefits.map((benefit) => benefit.slotId)),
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
