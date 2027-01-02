import type { BuildPlan, BuildSkillSlot } from "./build-plan-types.js";
import { getGainedMechanics, NO_CHARGE_CHANGES } from "./charge-gains.js";
import {
  createChargeViews,
  getChargeView,
  resolveViewedSlots,
  type ChargeView,
} from "./charge-views.js";
import { analyzeMacroCombos } from "./combo-graph.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedTreeDataset,
  MechanicTag,
  PassiveNode,
  PassiveStatEffect,
  SecondarySkillDefinition,
  SkillDefinition,
} from "./data-types.js";
import { resolveBuildProfilePriorities } from "./focus-tags.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import type { GemAttribute } from "./gem-attributes.js";
import {
  findReplacingEntry,
  rateMainTreePassive,
  type CuratedBuild,
} from "./curated-passives.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  readPassiveStatEffects,
  type PassiveLineReading,
} from "./passive-stat-effects.js";
import { finishSteps, type Steps } from "./passive-steiner.js";
import type { SurvivalPillar } from "./passive-survival.js";
import {
  analyzePassiveSentences,
  canUseTopic,
  collectBuildTraits,
  getSentenceText,
  IMMOBILISED_STATE,
  IMMOBILISING_MECHANICS,
  isContinuation,
  namesSkillTopic,
  reachesSlot,
  type BuildTraits,
  type PassiveSentence,
  type PassiveSkillTopic,
} from "./passive-reach.js";
import {
  EXPLAINED_CLAUSE_RE,
  findTopicNeeds,
  TOPIC_CIRCUMSTANCES,
  TRAPS_BY_STEALTH,
  TRAPS_BY_STEALTH_RE,
  type TopicNeed,
} from "./passive-topic-benefits.js";
import type { PassiveUtility } from "./passive-verdict.js";
import { collectEmpoweredSlots, EMPOWERED_ATTACKS } from "./empowered-attacks.js";
import { resolveSkillFocus, type SkillFocus } from "./skill-categorization.js";

// ---------------------------------------------------------------------------
// Public Contract (#204)
// ---------------------------------------------------------------------------

export type PassiveFitStatus =
  | "fits"
  | "situational"
  | "wouldFit"
  | "noFit"
  | "unknown";

export type PassiveConditionKind =
  | "form"
  | "weapon"
  | "shield"
  | "totem"
  | "minion"
  | "companion"
  | "ascendancy"
  | "timeWindow"
  | "state";

export type PassiveConditionState = "met" | "situational" | "missing" | "open";

export interface PassiveCondition {
  readonly kind: PassiveConditionKind;
  /** e.g. "Wolf", "Quarterstaff", "Oracle", "Recently" */
  readonly value?: string;
  readonly state: PassiveConditionState;
}

/** A state of the enemy that a benefit depends on, although the build can cause it. */
export interface PassiveEnemyState {
  /** A `MechanicTag` such as "Freeze" for frozen enemies, or `IMMOBILISED_STATE`. */
  readonly value: string;
  /** The helpful stat lines that need the state. */
  readonly statIndexes: readonly number[];
  /** What causes the state in this build. Never empty. */
  readonly sources: readonly {
    readonly mechanic: MechanicTag;
    readonly slotIds: readonly string[];
  }[];
}

export interface PassiveSkillBenefit {
  readonly slotId: string;
  readonly skillId: string;
  /** direct: Skill wird stärker. enables: Skill bereitet besser vor. payoff: Skill profitiert von der Vorbereitung. */
  readonly role: "direct" | "enables" | "payoff";
  readonly statIndex: number;
}

/** Every reason code from #204, #211, and #249. The web app must provide a text for each one. */
export const PASSIVE_REASON_CODES = [
  "passive.supportsCombo",
  "passive.supportsSkills",
  "passive.matchesPrimaryGoal",
  "passive.matchesGoal",
  "passive.situational",
  "passive.alsoAtTimes",
  "passive.spiritFor",
  "passive.missingCondition",
  "survival.matchesGoal",
  "survival.supportsPillar",
  "survival.conflictsWithGoal",
  "survival.situational",
  "survival.missingCondition",
  "verdict.atTimes",
  "verdict.notYourGoal",
  "verdict.noGoals",
  "verdict.wouldSupportPillar",
  "verdict.needsMechanic",
  "verdict.chargesTaken",
  "verdict.dependsOn",
  "verdict.unusedDamage",
  "verdict.unusedMechanics",
  "verdict.unusedSkills",
  "verdict.usableTopics",
  "verdict.improvesUtility",
  "verdict.unratedUtility",
  "verdict.openLines",
  "verdict.unknown",
  "verdict.noSkills",
] as const;

export type PassiveReasonCode = (typeof PASSIVE_REASON_CODES)[number];

export interface PassiveFitReason {
  readonly code: PassiveReasonCode;
  readonly params: Readonly<Record<string, string>>;
}

export interface PassiveFit {
  readonly nodeId: number;
  readonly status: PassiveFitStatus;
  readonly benefits: readonly PassiveSkillBenefit[];
  readonly matchedGoals: readonly string[];
  readonly conditions: readonly PassiveCondition[];
  /** Only for `fits` and `situational`. */
  readonly enemyStates: readonly PassiveEnemyState[];
  readonly drawbacks: readonly number[];
  readonly score: number;
  readonly reasons: readonly PassiveFitReason[];
}

export type PassiveGroup =
  | { readonly kind: "multiSkill"; readonly nodeIds: readonly number[] }
  | {
      readonly kind: "combo";
      readonly mechanic: MechanicTag;
      readonly producerSlotIds: readonly string[];
      readonly consumerSlotIds: readonly string[];
      readonly nodeIds: readonly number[];
    }
  | {
      readonly kind: "skill";
      readonly slotId: string;
      readonly nodeIds: readonly number[];
    };

export interface AssessPassivesInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly catalog: ComboCatalog;
}

export interface AssessPassivesResult {
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly groups: readonly PassiveGroup[];
  readonly wouldFit: readonly number[];
}

// ---------------------------------------------------------------------------
// Shared Effect & Condition Parsing Building Blocks (reusable by #211)
// ---------------------------------------------------------------------------

export type PassiveStatTarget =
  | "self"
  | "enemy"
  | "minion"
  | "totem"
  | "companion";

export type PassiveStatDomain =
  | "offensive"
  | "defensive"
  | "utility"
  | "drawback"
  | "unknown";

export type PassiveDamageType =
  | "Physical"
  | "Elemental"
  | "Cold"
  | "Fire"
  | "Lightning"
  | "Chaos";

export type OffensiveEffectKind =
  | "genericDamage"
  | "attackDamage"
  | "meleeDamage"
  | "rangedDamage"
  | "projectileDamage"
  | "spellDamage"
  | "areaDamage"
  | "attackAreaDamage"
  | "damageOverTime"
  | "damageType"
  | "extraDamage"
  | "penetration"
  | "skillSpeed"
  | "attackSpeed"
  | "castSpeed"
  | "crit"
  | "accuracy"
  | "areaOfEffect"
  | "attackAreaOfEffect"
  | "projectile"
  | "cooldown"
  | "duration"
  | "warcry"
  | "mark"
  | "curse"
  | "herald"
  | "strike"
  | "slam"
  | "channelling"
  | "attackAndCastSpeed"
  | "skillLevel"
  | "mechanic"
  | "topic";

export interface ParsedOffensiveEffect {
  readonly kind: OffensiveEffectKind;
  readonly damageType?: PassiveDamageType;
  readonly sourceDamageType?: PassiveDamageType;
  readonly mechanic?: MechanicTag;
  /** Only skills whose gem requires this attribute. */
  readonly requiredAttribute?: GemAttribute;
  /**
   * The line names a whole group such as "Ailments" and not this mechanic. That helps the skills,
   * but it is not specific enough to belong to the combo of the mechanic.
   */
  readonly isGroupMember?: true;
  /** For `topic`: a skill has to meet one of them. */
  readonly topicNeeds?: readonly TopicNeed[];
}

export interface PassiveStatScope {
  readonly requiresAttack: boolean;
  readonly requiresSpell: boolean;
  readonly requiresMelee: boolean;
  readonly requiresRanged: boolean;
  readonly requiresProjectile: boolean;
  /** PoB2 skill types. A skill needs all of them. */
  readonly skillTypes: readonly string[];
}

export interface ParsedPassiveStatLine {
  readonly statIndex: number;
  readonly raw: string;
  readonly lower: string;
  readonly target: PassiveStatTarget;
  readonly domain: PassiveStatDomain;
  readonly isDrawback: boolean;
  readonly scope: PassiveStatScope;
  readonly conditions: readonly PassiveCondition[];
  readonly offensiveEffects: readonly ParsedOffensiveEffect[];
  /** Only for lines that PoB2 interprets. For the others the text decides. */
  readonly known?: {
    readonly pillars: readonly SurvivalPillar[];
    readonly utilities: readonly PassiveUtility[];
  };
}

export interface BuildConditionContext {
  /** What PoB2 reads from the stat lines of the tree. Every rating has to use the same. */
  readonly statEffects: GeneratedTreeDataset["statEffects"];
  readonly className: string;
  readonly ascendancyName?: string;
  readonly importedNodeIds: ReadonlySet<number>;
  readonly forms: ReadonlySet<string>;
  readonly hasShapeshiftDamageSkill: boolean;
  readonly weapons: ReadonlySet<string>;
  readonly hasShieldSkill: boolean;
  readonly hasTotemSkill: boolean;
  readonly hasMinionSkill: boolean;
  readonly hasCompanionSkill: boolean;
  /** Something in the build empowers one of its attacks. */
  readonly hasEmpoweredAttack: boolean;
  /** Topics that say when some lines work, see `TOPIC_CIRCUMSTANCES`. */
  readonly circumstanceTopics: ReadonlySet<PassiveSkillTopic>;
  /** With the skill slots that cause each mechanic, in the order of the build. */
  readonly producedMechanics: ReadonlyMap<MechanicTag, readonly string[]>;
  readonly consumedMechanics: ReadonlySet<MechanicTag>;
}

/** One active skill of a gem, seen on its own. */
export interface SkillEffectProfile {
  readonly skillTypes: readonly string[];
  readonly isDamaging: boolean;
  readonly isAttack: boolean;
  readonly isSpell: boolean;
  readonly isMelee: boolean;
  readonly isRanged: boolean;
  readonly isArea: boolean;
  readonly isProjectile: boolean;
  readonly isStrike: boolean;
  readonly isSlam: boolean;
  readonly isWarcry: boolean;
  readonly isMark: boolean;
  readonly isCurse: boolean;
  readonly isHerald: boolean;
  readonly isChannelling: boolean;
  readonly hasDuration: boolean;
  readonly hasCooldown: boolean;
  readonly hasAttackOrCastTime: boolean;
  readonly isDamageOverTime: boolean;
  readonly isMinion: boolean;
  readonly isTotem: boolean;
  readonly isCompanion: boolean;
  readonly forms: ReadonlySet<string>;
  readonly weapons: ReadonlySet<string>;
  /** What the gem requires. */
  readonly attributes: ReadonlySet<GemAttribute>;
  readonly damageTypes: ReadonlySet<PassiveDamageType>;
  readonly produces: ReadonlySet<MechanicTag>;
  readonly consumes: ReadonlySet<MechanicTag>;
}

/** The profile itself describes the main skill of the gem. */
export interface ResolvedSlotProfile extends SkillEffectProfile {
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition;
  readonly focus: SkillFocus;
  readonly weight: number;
  /** Further skills of the gem, e.g. the wolves that Pounce summons. */
  readonly secondaryEffects: readonly SkillEffectProfile[];
}

// ---------------------------------------------------------------------------
// Regex Patterns
// ---------------------------------------------------------------------------

const MINION_SUBJECT_RE =
  /^(?:your\s+)?minions?\b|^(?:your\s+)?allies\s+in\s+your\s+presence\b|\b(?:for|to|of)\s+(?:your\s+)?minions?\b|\bminions?\s+(?:have|deal|gain|recover|take|are|with|cannot|can)\b|\bminion\s+(?:damage|life|attack|cast|skill|speed|crit|accuracy|resistance|armour|evasion|energy\s+shield|area|duration|movement|elemental|physical|chaos|fire|cold|lightning)\b|\bcommand\s+skills?\b|\b(?:skeleton|undead|reviving)\s+minions?\b/i;

const MINION_IN_PRESENCE_RE =
  /\b(?:for\s+each|per|while\s+you\s+have\s+an?)\s+minions?\s+in\s+your\s+presence\b/i;

const TOTEM_SUBJECT_RE =
  /^(?:your\s+)?totems?\b|\bwith\s+totems?\b|\btotem\s+(?:damage|life|attack|cast|skill|speed|placement|duration|limit|resistance|armour|activation|range)\b|\bmaximum\s+number\s+of\s+summoned\s+totems?\b|\bsummoned\s+totems?\b/i;

const WHILE_HAVE_TOTEM_RE =
  /\bwhile\s+you\s+have\s+a\s+totem\b|\bif\s+you(?:'ve|\s+have)\s+summoned\s+a\s+totem\b/i;

const COMPANION_SUBJECT_RE =
  /^(?:your\s+)?companions?\b|\bcompanion\s+(?:damage|life|attack|cast|speed|crit|resistance|armour)\b/i;

const WHILE_HAVE_COMPANION_RE = /\bwhile\s+you\s+have\s+a\s+companion\b/i;

const SELF_DEFENSIVE_ON_YOU_RE =
  /\bdamage\s+of\s+enemies\s+hitting\s+you\b|\bhits\s+against\s+you\b|\bon\s+you\b|\binflicted\s+on\s+you\b|\byou\s+take\b|\btake\s+[+-]?\d+.*?\bdamage\b|\bdamage\s+taken\b|\btaken\s+as\b|\barmour\s+break\s+taken\b|\bdefend\s+with\s+\d+%\s+of\s+armour\b|\b(?:stun|freeze|ailment|elemental\s+ailment|heavy\s+stun)\s+threshold\b|\bchance\s+to\s+avoid\b|\bimmune\s+to\b|\bcannot\s+be\s+(?:frozen|chilled|ignited|shocked|stunned|poisoned|bleeding|maimed|hindered|blinded|cursed|slowed)\b/i;

const HITS_AGAINST_YOU_RE = /\bhits\s+against\s+you\b/i;

const ENEMY_TAKES_INCREASED_DAMAGE_RE =
  /\benemies\b.*?\btake\s+\d+%\s+(?:increased|more)\s+(?:[\w\s]*?)?damage\b/i;

const ENEMY_DEBUFF_RE =
  /\b(?:enemies|targets)\b.*?\b(?:(?:deal|have)\s+\d+%\s+(?:reduced|less)|cannot\b)/i;

const DEFENSIVE_SELF_PROTECTION_RE =
  /\bcannot\s+inflict\b.*?\bon\s+you\b|\btake\s+\d+%\s+less\s+(?:[\w\s]*?)?damage\b/i;

const AMBIGUOUS_REDUCED_DURATION_RE =
  /\b\d+%\s+reduced\s+skill\s+effect\s+duration\b/i;

const TIME_WINDOW_CLAUSE_RE =
  /\b(?:if|when|per|for\s+(?:each|every)|against)\b(?:(?!\b(?:while|if|when|against|after|during|per|for\s+(?:each|every))\b)[^,;.])*?\b(?:recently|in\s+the\s+past\s+\d+\s+seconds?)\b/i;

const TIME_WINDOW_RE =
  /\brecently\b|\bin\s+the\s+past\s+\d+\s+seconds?\b|\bfor\s+\d+\s+seconds?\s+after\b|\bon\s+kill\b|\bwhen\s+you\s+kill\b|\bif\s+you(?:'ve|\s+have)\s+(?:killed|crit|dealt|used|blocked|dodged|shapeshifted|cast|attacked|consumed|spent|parried|stunned|frozen|ignited|shocked|broken)\b|\bafter\s+(?:dodge\s+rolling|rolling|blocking|parrying|consuming|spending|killing|casting|attacking|shapeshifting)\b/i;

const SPECIFIC_UNOWNED_SKILL_RE =
  /\b(?:sand\s+disks?|plant\s+skills?|grenade\s+skills?|hazard\s+skills?|banner\s+skills?|offering\s+skills?|ballista\s+skills?|bolt\s+skills?|fragment\s+skills?|ambushing\s+skills?)\b/i;
const SHIELD_RE =
  /\b(?:while\s+(?:holding|wielding|raising)\s+a\s+)?(?:(?<!energy\s+)shield|buckler)\b|\bfrom\s+equipped\s+(?:(?<!energy\s+)shield|buckler)\b|\bwith\s+(?<!energy\s+)shields?\b|\bwhile\s+blocking\b/i;

export const WEAPON_RULES: readonly { readonly name: string; readonly re: RegExp }[] = [
  { name: "Quarterstaff", re: /\bquartersta(?:ff|ves)\b/i },
  { name: "Crossbow", re: /\bcrossbows?\b/i },
  { name: "Bow", re: /\bbows?\b|^arrows\b/i },
  { name: "Spear", re: /\bspears?\b/i },
  { name: "Mace", re: /\bmaces?\b/i },
  { name: "Axe", re: /\baxes?\b/i },
  { name: "Sword", re: /\bswords?\b/i },
  { name: "Claw", re: /\bclaws?\b/i },
  { name: "Dagger", re: /\bdaggers?\b/i },
  { name: "Flail", re: /\bflails?\b/i },
  { name: "Wand", re: /\bwands?\b/i },
  { name: "Staff", re: /\b(?<!quarter)sta(?:ff|ves)\b/i },
  { name: "Talisman", re: /\btalismans?\b/i },
  {
    name: "Unarmed",
    re: /\bunarmed\b|\bboth\s+of\s+your\s+hand\s+slots\s+are\s+empty\b/i,
  },
  { name: "Quiver", re: /\bquivers?\b/i },
  { name: "TwoHanded", re: /\btwo[\s-]handed\b/i },
  { name: "OneHanded", re: /\bone[\s-]handed\b/i },
  { name: "DualWield", re: /\bdual\s+wield(?:ing)?\b/i },
];

const FORM_RULES: readonly { readonly name: string; readonly re: RegExp }[] = [
  { name: "Wolf", re: /\bin\s+wolf\s+form\b|\bwolf\s+skills?\b/i },
  { name: "Bear", re: /\bin\s+bear\s+form\b|\bbear\s+skills?\b/i },
  { name: "Wyvern", re: /\bin\s+wyvern\s+form\b|\bwyvern\s+skills?\b/i },
  { name: "Demon", re: /\bin\s+demon\s+form\b|\bdemon\s+form\b/i },
  {
    name: "Shapeshift",
    re: /\bshapeshift(?:ed|ing)?\b|\banimal\s+form\b/i,
  },
];

export const ENEMY_MECHANIC_STATE_RULES: readonly {
  readonly mechanic: MechanicTag | typeof IMMOBILISED_STATE;
  readonly re: RegExp;
}[] = [
  {
    mechanic: "Freeze",
    re: /\bagainst\s+frozen(?:\s+(?:enemies|targets))?\b|\bhitting\s+frozen\b|\bto\s+frozen\s+enemies\b|\benemies\s+frozen\s+by\s+you\b|\bof\s+frozen\s+enemies\b/i,
  },
  {
    mechanic: "Chill",
    re: /\bagainst\s+chilled(?:\s+(?:enemies|targets))?\b|\bhitting\s+chilled\b|\bto\s+chilled\s+enemies\b/i,
  },
  {
    mechanic: "Ignite",
    re: /\bagainst\s+(?:ignited|burning)(?:\s+(?:enemies|targets))?\b|\bhitting\s+(?:ignited|burning)\b|\bto\s+(?:ignited|burning)\s+enemies\b|\benemies\s+ignited\s+by\s+you\b/i,
  },
  {
    mechanic: "Shock",
    re: /\bagainst\s+shocked(?:\s+(?:enemies|targets))?\b|\bhitting\s+shocked\b|\bto\s+shocked\s+enemies\b/i,
  },
  {
    mechanic: "Bleed",
    re: /\bagainst\s+bleeding(?:\s+(?:enemies|targets))?\b|\bhitting\s+bleeding\b/i,
  },
  {
    mechanic: "Poison",
    re: /\bagainst\s+poisoned(?:\s+(?:enemies|targets))?\b|\bhitting\s+poisoned\b/i,
  },
  {
    mechanic: "Stun",
    re: /\bagainst\s+(?:heavy\s+)?stunned(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Electrocute",
    re: /\bagainst\s+electrocuted(?:\s+(?:enemies|targets))?\b|\benemies\s+you\s+electrocute\b/i,
  },
  {
    mechanic: IMMOBILISED_STATE,
    re: /\bagainst\s+immobilised(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Mark",
    re: /\bagainst\s+marked(?:\s+(?:enemies|targets))?\b|\bmarked\s+enemies\b|\benemies\s+you\s+mark\b/i,
  },
  {
    mechanic: "Curse",
    re: /\bagainst\s+cursed(?:\s+(?:enemies|targets))?\b|\bcursed\s+enemies\b|\benemies\s+you\s+curse\b/i,
  },
  {
    mechanic: "ArmourBreak",
    re: /\bagainst\s+enemies\s+with\s+fully\s+broken\s+armour\b|\bfully\s+broken\s+armour\b|\barmour\s+broken\b/i,
  },
  {
    mechanic: "Pin",
    re: /\bagainst\s+pinned(?:\s+(?:enemies|targets))?\b|\benemies\s+pinned\s+by\s+you\b/i,
  },
  {
    mechanic: "Blind",
    re: /\bagainst\s+blinded(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Daze",
    re: /\bagainst\s+dazed(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Maim",
    re: /\bagainst\s+maimed(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Hinder",
    re: /\bagainst\s+hindered(?:\s+(?:enemies|targets))?\b/i,
  },
  {
    mechanic: "Exposure",
    re: /\bagainst\s+(?:exposed(?:\s+(?:enemies|targets))?|enemies\s+with\s+exposure)\b/i,
  },
];

const SITUATIONAL_STATE_RE =
  /\bwhile\s+(?:on\s+)?(?:low\s+life|full\s+life|low\s+mana|full\s+energy\s+shield|moving|stationary|leeching|surrounded|sprinting|airborne|readied|in\s+stealth)\b|\bwhile\s+on\s+(?:chilled|burning|shocked|consecrated|desecrated|corrupted)\s+ground\b|\bagainst\s+(?:enemies\s+(?:that\s+are\s+)?on\s+(?:low|full)\s+life|hits\s+from\s+enemies[^,;.]+|critical\s+hits|projectile\s+attacks|rare|unique|low\s+life|full\s+life)\b|\bwhile\s+affected\s+by\b|\bwhile\s+you\s+have\s+(?:at\s+least|no|a\s+charm|an?\s+active)\b|\bwhen\s+(?:on|at)\s+(?:low|full)\s+(?:life|mana|energy\s+shield)\b|\bwhen\s+you\s+are\s+hit\b|\bto\s+targets\s+in\s+the\s+first\s+[\d.]+\s+metres\b.*$/i;

const EMPOWERED_ATTACKS_RE = /\b(?:during\s+)?empowered\s+attacks?\b/i;

const UNEXPLAINED_CLAUSE_RE =
  /\b(?:while|if|when|against|after|during|per|for\s+(?:each|every))\b[^,;.]+/i;

const POSITIVE_REDUCTION_RE =
  /\breduced\s+(?:mana\s+cost|cost\s+of|attribute\s+requirements|duration\s+of\s+(?:chill|freeze|ignite|shock|stun|bleed|poison|ailments?|curses?|elemental\s+ailments?)\s+(?:inflicted\s+)?on\s+you|magnitude\s+of\s+(?:ignite|bleeding|chill|shock|poison|ailments?|elemental\s+ailments?)\s+(?:inflicted\s+)?on\s+you|(?:chill|freeze|ignite|shock|stun|bleed|poison|ailment|elemental\s+ailment)\s+(?:duration|effect)\s+on\s+you|effect\s+of\s+(?:chill|shock|curses?|ailments?)\s+on\s+you|damage\s+taken|extra\s+damage\s+from\s+critical|slowing\s+potency|movement\s+speed\s+penalty|skill\s+effect\s+duration\s+on\s+you|reservation|spirit\s+reservation|cooldown|delay|energy\s+shield\s+recharge\s+delay|life\s+cost|self[\s-]damage|armour\s+break\s+taken)\b|\b(?:enemies|targets)\s+(?:have|deal)\s+\d+%\s+(?:reduced|less)\b|\b\d+%\s+less\s+damage\s+taken\b/i;

const DRAWBACK_RE =
  /\b\d+%\s+(?:reduced|less)\s+(?:maximum\s+)?(?:armour|evasion|energy\s+shield|life|mana|(?:[\w\s]*?)?damage|attack\s+speed|cast\s+speed|skill\s+speed|movement\s+speed|area\s+of\s+effect|critical|accuracy|block|life\s+recovery|mana\s+recovery|flask|defences|global\s+defences|projectile\s+speed|(?:freeze|chill|shock|ignite|bleeding|poison|stun)\s+duration\s+on\s+enemies)\b|\b-\d+%?\s+to\b|\btake\s+\d+%\s+(?:increased|more)\s+damage\b|\bincreased\s+(?:mana\s+)?cost\s+of\s+skills\b|\bskills\s+cost\s+.*\bmore\b|\bcannot\s+(?:evade|block|leech|deal|critically\s+hit|inflict|regenerate|recover|use|gain)\b|\b(?:armour|evasion|energy\s+shield)\s+is\s+(?:zero|0)\b/i;

/** Downsides in other words, which no other pattern knows. They also hold against PoB2's reading. */
const FURTHER_DRAWBACK_RE =
  /^-\d+(?:\.\d+)?%?\s+(?:to|increased)\b|\bincreased\s+life\s+cost\s+of\s+skills\b|\bslower\s+start\s+of\b|\bis\s+halved\b|\b(?:less|reduced)\s+(?:spirit|presence\s+area)\b|\byou\s+have\s+no\s+(?:spirit|mana)\b|\bcosts\s+are\s+doubled\b|\b(?:less|reduced)\s+reservation\s+efficiency\b|\bnever\s+deal\b|\bdeal\s+no\b|\bno\s+rage\s+effect\b|\bchance\s+to\s+evade\s+is\s+unlucky\b|\bdoes\s+not\s+recharge\b|^lose\s+\d+%|^leech\s+life\s+.*\b(?:slower|less\s+quickly)\b|\btriple\s+attribute\s+requirements\b|\bcannot\s+avoid\s+damage\b|\breduced\s+(?:magnitude\s+of\s+)?poison\b|\breduced\s+curse\s+duration\b|\bdouble\s+activation\s+delay\b|\brecovery\s+period\s+expires\s+\d+%\s+slower\b|\bless\s+effect\s+of\s+archon\b|\b(?:less|reduced)\s+bonuses\s+gained\b|\bno\s+inherent\s+mana\s+regeneration\b|\bless\s+effects\s+of\s+rage\b|\bdo\s+not\s+affect\s+allies\b|\breflected\s+back\s+to\s+you\b|\balso\s+applied\s+to\s+you\b|\bincreased\s+movement\s+speed\s+penalty\b|\bless\s+(?:recovery|duration)\b|\bfaster\s+start\s+of\s+inherent\s+rage\s+loss\b/i;

/** Would match `DRAWBACK_RE`, but these weaken enemies or save charges. */
const NOT_A_DRAWBACK_RE =
  /\breduced\s+flask\s+charges\s+used\b|\bof\s+targets\b|\benemies\s+you\s+curse\b/i;

const DEFENSIVE_STAT_RE =
  /\b(?:maximum\s+life|life\s+regeneration|life\s+leech|life\s+leeched|recouped\s+as\s+life|life\s+on\s+kill|life\s+on\s+hit|life\s+recovery|armour(?!\s+break)|evasion|deflection|energy\s+shield|block\s+chance|chance\s+to\s+block|elemental\s+resistances?|fire\s+resistance|cold\s+resistance|lightning\s+resistance|chaos\s+resistance|all\s+resistances|maximum\s+(?:(?:fire|cold|lightning|chaos|elemental|all)\s+resistance|resistances\b)|stun\s+threshold|freeze\s+threshold|ailment\s+threshold|elemental\s+ailment\s+threshold|damage\s+taken|defend\s+with\s+\d+%\s+of\s+armour|global\s+defences|physical\s+damage\s+reduction|avoid\s+(?:being\s+)?(?:stunned|frozen|chilled|ignited|shocked|bleeding|poisoned|elemental\s+ailments)|reduced\s+extra\s+damage\s+from\s+critical|reduced\s+slowing\s+potency|debuffs?\s+on\s+you\s+expire\s+(?:\d+%\s+)?faster)\b/i;

const UTILITY_STAT_RE =
  /\b(?:strength|dexterity|intelligence|all\s+attributes|maximum\s+mana|mana\s+regeneration|mana\s+leech|mana\s+on\s+kill|mana\s+cost|cost\s+of\s+skills|flask|charm|movement\s+speed|light\s+radius|rarity\s+of\s+items|quantity\s+of\s+items|gold|presence\s+area|spirit|skill\s+gem|attribute\s+requirements|dodge\s+roll|weapon\s+swap|gem\s+quality|jewel|socket)\b/i;

const CIRCUMSTANCE_TOPICS: readonly PassiveSkillTopic[] = [
  ...new Set<PassiveSkillTopic>([...TOPIC_CIRCUMSTANCES.map(([, topic]) => topic), "stealth"]),
];

// ---------------------------------------------------------------------------
// Build Context & Slot Resolution
// ---------------------------------------------------------------------------

function normalizeLowerSet(values: readonly string[] | undefined): Set<string> {
  const set = new Set<string>();
  if (!values) return set;
  for (const value of values) {
    set.add(value.toLowerCase());
  }
  return set;
}

export function extractSkillWeapons(skill: SkillDefinition): Set<string> {
  const weapons = new Set<string>();
  const typesLower = normalizeLowerSet(skill.skillTypes);
  const reqs = skill.weaponRequirements ?? [];

  if (typesLower.has("bow")) weapons.add("Bow");
  if (typesLower.has("crossbowskill") || typesLower.has("crossbowammoskill")) {
    weapons.add("Crossbow");
  }
  if (typesLower.has("spear")) weapons.add("Spear");

  for (const req of reqs) {
    const r = req.toLowerCase();
    // Skip generic martial weapon requirements (e.g. Heralds) for specific weapon checks
    if (r.startsWith("any ") && !r.includes("shield")) continue;

    if (r.includes("quarterstaff")) {
      weapons.add("Quarterstaff");
      weapons.add("TwoHanded");
    } else if (r.includes("crossbow")) {
      weapons.add("Crossbow");
      weapons.add("TwoHanded");
    } else if (r.includes("bow")) {
      weapons.add("Bow");
      weapons.add("Quiver");
      weapons.add("TwoHanded");
    } else if (r.includes("talisman")) {
      weapons.add("Talisman");
      weapons.add("TwoHanded");
    } else if (r.includes("spear")) {
      weapons.add("Spear");
      weapons.add("OneHanded");
    } else if (r.includes("dagger")) {
      weapons.add("Dagger");
      weapons.add("OneHanded");
      if (r.includes("dual")) weapons.add("DualWield");
    } else if (r.includes("mace")) {
      weapons.add("Mace");
      if (r.includes("two hand")) weapons.add("TwoHanded");
      if (r.includes("one hand")) weapons.add("OneHanded");
    } else if (r.includes("sword")) {
      weapons.add("Sword");
      if (r.includes("two hand")) weapons.add("TwoHanded");
      if (r.includes("one hand")) weapons.add("OneHanded");
      if (r.includes("dual")) weapons.add("DualWield");
    } else if (r.includes("axe")) {
      weapons.add("Axe");
    } else if (r.includes("claw")) {
      weapons.add("Claw");
    } else if (r.includes("flail")) {
      weapons.add("Flail");
    } else if (r.includes("wand")) {
      weapons.add("Wand");
    } else if (r.includes("staff")) {
      weapons.add("Staff");
      weapons.add("TwoHanded");
    } else if (r.includes("unarmed")) {
      weapons.add("Unarmed");
    }
  }

  return weapons;
}

export function extractSkillForms(skill: SkillDefinition): Set<string> {
  const forms = new Set<string>();
  const typesLower = normalizeLowerSet(skill.skillTypes);
  const tagsLower = normalizeLowerSet(skill.tags);

  if (typesLower.has("wolf") || tagsLower.has("wolf")) forms.add("Wolf");
  if (typesLower.has("bear") || tagsLower.has("bear")) forms.add("Bear");
  if (typesLower.has("wyvern") || tagsLower.has("wyvern")) forms.add("Wyvern");
  if (
    typesLower.has("shapeshift") ||
    tagsLower.has("shapeshift") ||
    forms.size > 0
  ) {
    forms.add("Shapeshift");
  }
  return forms;
}

function extractSkillDamageTypes(
  skill: Pick<SkillDefinition, "skillTypes" | "tags" | "skillParts">,
  isAttack: boolean,
): Set<PassiveDamageType> {
  const dmg = new Set<PassiveDamageType>();
  const typesLower = normalizeLowerSet(skill.skillTypes);
  const tagsLower = normalizeLowerSet(skill.tags);

  if (typesLower.has("cold") || tagsLower.has("cold")) {
    dmg.add("Cold");
    dmg.add("Elemental");
  }
  if (typesLower.has("fire") || tagsLower.has("fire")) {
    dmg.add("Fire");
    dmg.add("Elemental");
  }
  if (typesLower.has("lightning") || tagsLower.has("lightning")) {
    dmg.add("Lightning");
    dmg.add("Elemental");
  }
  if (typesLower.has("chaos") || tagsLower.has("chaos")) {
    dmg.add("Chaos");
  }
  if (typesLower.has("physical") || tagsLower.has("physical")) {
    dmg.add("Physical");
  } else if (isAttack) {
    // In PoE 2, 100% physical-to-elemental conversion happens before increased modifiers,
    // so skills like Herald of Ice (100% converted to Cold) do not scale with Physical Damage.
    const damagingParts = (skill.skillParts ?? []).filter(
      (p) => p.dealsHitDamage !== false,
    );
    const fullyConvertedAway =
      damagingParts.length > 0 &&
      damagingParts.every((p) => {
        const totalConv = (p.physicalConversion ?? []).reduce(
          (sum, c) => sum + c.percent,
          0,
        );
        return totalConv >= 100;
      });
    if (!fullyConvertedAway) {
      dmg.add("Physical");
    }
  }

  return dmg;
}

const MINION_TYPES: readonly string[] = [
  "minion",
  "createsminion",
  "createsskeletonminion",
  "createsundeadminion",
  "createsdemonminion",
  "commandableminion",
  "commandsminions",
];

const COMPANION_TYPES: readonly string[] = [
  "companion",
  "createscompanion",
  "createspackcompanion",
];

/** Forms, weapons, attributes, and mechanics are those of the gem. */
function profileSecondarySkill(
  { skillTypes, skillParts }: SecondarySkillDefinition,
  gem: Pick<SkillEffectProfile, "forms" | "weapons" | "attributes" | "produces" | "consumes">,
): SkillEffectProfile {
  const types = normalizeLowerSet(skillTypes);
  const hasAny = (...names: readonly string[]) =>
    names.some((name) => types.has(name));
  const isAttack = types.has("attack");
  const isMelee = types.has("melee");
  return {
    skillTypes,
    isDamaging: isAttack || hasAny("hit", "damage", "damageovertime"),
    isAttack,
    isSpell: types.has("spell"),
    isMelee,
    isRanged:
      hasAny("rangedattack", "bow", "crossbowskill") ||
      (!isMelee && types.has("projectile")),
    isArea: types.has("area"),
    isProjectile: types.has("projectile"),
    isStrike: types.has("strike"),
    isSlam: types.has("slam"),
    isWarcry: types.has("warcry"),
    isMark: types.has("mark"),
    isCurse: types.has("curse"),
    isHerald: types.has("herald"),
    isChannelling: types.has("channel"),
    hasDuration: types.has("duration"),
    hasCooldown: types.has("cooldown"),
    // What another skill triggers takes no time of its own.
    hasAttackOrCastTime: !hasAny("noattackorcasttime", "triggered"),
    isDamageOverTime: types.has("damageovertime"),
    isMinion: hasAny(...MINION_TYPES),
    isTotem: hasAny("summonstotem", "usedbytotem"),
    isCompanion: hasAny(...COMPANION_TYPES),
    ...gem,
    damageTypes: extractSkillDamageTypes(
      { skillTypes, tags: [], ...(skillParts ? { skillParts } : {}) },
      isAttack,
    ),
  };
}

export function buildSlotProfiles(
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
  /** Only `context` needs it, to interpret stat lines. */
  tree: PassiveTreeIndex | undefined,
  view?: ChargeView,
): {
  readonly slots: readonly ResolvedSlotProfile[];
  readonly context: BuildConditionContext;
} {
  const skillsById = new Map<string, SkillDefinition>();
  for (const s of catalog.skills) {
    skillsById.set(s.id, s);
  }
  const { slots: viewedSlots } = resolveViewedSlots({ buildPlan, catalog }, view);

  const slots: ResolvedSlotProfile[] = [];
  const allForms = new Set<string>();
  const allWeapons = new Set<string>();
  const allProduced = new Map<MechanicTag, string[]>();
  const allConsumed = new Set<MechanicTag>();
  let hasShapeshiftDamageSkill = false;
  let hasShieldSkill = false;
  let hasTotemSkill = false;
  let hasMinionSkill = false;
  let hasCompanionSkill = false;

  for (const slot of buildPlan.skillSlots) {
    if (!slot.skillId) continue;
    const skill = skillsById.get(slot.skillId);
    if (!skill) continue;

    const typesLower = normalizeLowerSet(skill.skillTypes);
    const tagsLower = normalizeLowerSet(skill.tags);
    const resolvedMechanics = viewedSlots.get(slot.id);

    const produces = new Set<MechanicTag>();
    const consumes = new Set<MechanicTag>();
    if (resolvedMechanics) {
      for (const p of resolvedMechanics.produces) {
        produces.add(p.mechanic);
        const producers = allProduced.get(p.mechanic);
        if (producers) producers.push(slot.id);
        else allProduced.set(p.mechanic, [slot.id]);
      }
      for (const c of resolvedMechanics.consumes) {
        consumes.add(c.mechanic);
        allConsumed.add(c.mechanic);
      }
    }

    const focus = resolveSkillFocus(slot.role);
    const weight = focus === "payoff" || focus === "clear" ? 2 : 1;

    const isAttack = typesLower.has("attack") || tagsLower.has("attack");
    const isSpell = typesLower.has("spell") || tagsLower.has("spell");
    const isMelee = typesLower.has("melee") || tagsLower.has("melee");
    const isRanged =
      typesLower.has("rangedattack") ||
      typesLower.has("bow") ||
      typesLower.has("crossbowskill") ||
      (!isMelee && (typesLower.has("projectile") || tagsLower.has("projectile")));
    const isArea = typesLower.has("area");
    const isProjectile =
      typesLower.has("projectile") || tagsLower.has("projectile");
    const isStrike = typesLower.has("strike") || tagsLower.has("strike");
    const isSlam = typesLower.has("slam") || tagsLower.has("slam");
    const isWarcry = typesLower.has("warcry") || tagsLower.has("warcry");
    const isMark = typesLower.has("mark") || tagsLower.has("mark");
    const isCurse = typesLower.has("curse") || tagsLower.has("curse");
    const isHerald = typesLower.has("herald") || tagsLower.has("herald");
    const isChannelling =
      typesLower.has("channel") || tagsLower.has("channelling");
    const hasDuration =
      typesLower.has("duration") || tagsLower.has("duration");
    const hasCooldown =
      typesLower.has("cooldown") || tagsLower.has("cooldown");
    const hasAttackOrCastTime = !typesLower.has("noattackorcasttime");
    const isDamageOverTime =
      typesLower.has("damageovertime") ||
      produces.has("Bleed") ||
      produces.has("Poison") ||
      produces.has("Ignite");

    const isMinion = MINION_TYPES.some((type) => typesLower.has(type));

    const isTotem =
      typesLower.has("summonstotem") ||
      typesLower.has("totemcastsalone") ||
      typesLower.has("totemsareballistae") ||
      typesLower.has("unlimitedtotems");

    const isCompanion = COMPANION_TYPES.some((type) => typesLower.has(type));

    const isShield =
      typesLower.has("shieldskill") ||
      (skill.weaponRequirements ?? []).some((w) => /shield/i.test(w));

    const isDamaging =
      !(isWarcry && typesLower.has("buff")) &&
      (typesLower.has("hit") ||
        typesLower.has("damage") ||
        typesLower.has("damageovertime") ||
        isAttack ||
        (isSpell && !typesLower.has("buff") && !isMark && !isCurse));

    const forms = extractSkillForms(skill);
    const weapons = extractSkillWeapons(skill);
    const attributes = new Set<GemAttribute>([
      ...(skill.reqStr > 0 ? (["str"] as const) : []),
      ...(skill.reqDex > 0 ? (["dex"] as const) : []),
      ...(skill.reqInt > 0 ? (["int"] as const) : []),
    ]);
    const damageTypes = extractSkillDamageTypes(skill, isAttack);

    for (const f of forms) allForms.add(f);
    for (const w of weapons) allWeapons.add(w);
    if (isDamaging && forms.has("Shapeshift")) {
      hasShapeshiftDamageSkill = true;
    }
    if (isShield) hasShieldSkill = true;

    const secondaryEffects = (skill.secondarySkills ?? []).map((secondary) =>
      profileSecondarySkill(secondary, { forms, weapons, attributes, produces, consumes }),
    );
    const effects = [{ isTotem, isMinion, isCompanion }, ...secondaryEffects];
    hasTotemSkill ||= effects.some((effect) => effect.isTotem);
    hasMinionSkill ||= effects.some((effect) => effect.isMinion);
    hasCompanionSkill ||= effects.some((effect) => effect.isCompanion);

    slots.push({
      slot,
      skill,
      skillTypes: skill.skillTypes,
      secondaryEffects,
      focus,
      weight,
      isDamaging,
      isAttack,
      isSpell,
      isMelee,
      isRanged,
      isArea,
      isProjectile,
      isStrike,
      isSlam,
      isWarcry,
      isMark,
      isCurse,
      isHerald,
      isChannelling,
      hasDuration,
      hasCooldown,
      hasAttackOrCastTime,
      isDamageOverTime,
      isMinion,
      isTotem,
      isCompanion,
      forms,
      weapons,
      attributes,
      damageTypes,
      produces,
      consumes,
    });
  }

  const traits = collectBuildTraits({ buildPlan, catalog }, view);
  const context: BuildConditionContext = {
    statEffects: tree?.dataset.statEffects,
    className: buildPlan.meta.className,
    ...(buildPlan.meta.ascendancyName !== undefined
      ? { ascendancyName: buildPlan.meta.ascendancyName }
      : {}),
    importedNodeIds: new Set(buildPlan.meta.importedNodeIds),
    forms: allForms,
    hasShapeshiftDamageSkill,
    weapons: allWeapons,
    hasShieldSkill,
    hasTotemSkill,
    hasMinionSkill,
    hasCompanionSkill,
    hasEmpoweredAttack: collectEmpoweredSlots(buildPlan, catalog).empowered.size > 0,
    circumstanceTopics: new Set(
      CIRCUMSTANCE_TOPICS.filter((topic) => canUseTopic(`skill.${topic}`, traits)),
    ),
    producedMechanics: allProduced,
    consumedMechanics: allConsumed,
  };

  return { slots, context };
}

/**
 * Builds the `BuildConditionContext` from a `BuildPlan`, `ComboCatalog`, and tree.
 * Exported so #211 (`passive-survival.ts`) can evaluate the exact same
 * conditions (forms, weapons, shield, totem, minion, companion, ascendancy)
 * without duplicating logic.
 */
export function buildPassiveConditionContext(
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
  tree: PassiveTreeIndex,
): BuildConditionContext {
  return buildSlotProfiles(buildPlan, catalog, tree).context;
}

// ---------------------------------------------------------------------------
// Condition & Stat Line Parsing (reusable by #211)
// ---------------------------------------------------------------------------

/**
 * Evaluates a node's `unlock` constraint (e.g. Oracle `The Unseen Path`)
 * against the active build context.
 */
export function evaluateNodeUnlockCondition(
  node: PassiveNode,
  context: BuildConditionContext,
): PassiveCondition | undefined {
  if (!node.unlock) return undefined;

  const ascendancyMatches =
    node.unlock.ascendancyName !== undefined &&
    context.ascendancyName !== undefined &&
    node.unlock.ascendancyName.toLowerCase() ===
      context.ascendancyName.toLowerCase();

  const requiredNodesMet =
    node.unlock.nodeIds.length > 0 &&
    node.unlock.nodeIds.every((id) => context.importedNodeIds.has(id));

  const state: PassiveConditionState =
    ascendancyMatches || requiredNodesMet ? "met" : "missing";

  return {
    kind: "ascendancy",
    ...(node.unlock.ascendancyName !== undefined
      ? { value: node.unlock.ascendancyName }
      : {}),
    state,
  };
}

export function dedupeConditions(
  conditions: readonly PassiveCondition[],
): PassiveCondition[] {
  const seen = new Map<string, PassiveCondition>();
  const stateRank: Record<PassiveConditionState, number> = {
    missing: 4,
    open: 3,
    situational: 2,
    met: 1,
  };
  for (const cond of conditions) {
    const key = `${cond.kind}:${cond.value ?? ""}`;
    const existing = seen.get(key);
    if (!existing || stateRank[cond.state] > stateRank[existing.state]) {
      seen.set(key, cond);
    }
  }
  return [...seen.values()];
}

const ELEMENT_NAMES: Readonly<Record<string, PassiveDamageType>> = {
  elemental: "Elemental",
  cold: "Cold",
  fire: "Fire",
  lightning: "Lightning",
  chaos: "Chaos",
};

/** Lowering or bypassing an enemy's resistance works like penetration, never as own defence. */
const ENEMY_RESISTANCE_RE =
  /(?:\benemies\b.*?\bhave\s+-\d+%\s+to|\btreat\s+enemy\s+monster|\bignore\s+non-negative)\s+(elemental|cold|fire|lightning|chaos)\s+resistances?\b/i;

const SKILL_LEVEL_RE =
  /\bto\s+level\s+of\s+all\s+(elemental|cold|fire|lightning|chaos)\s+skills\b/i;

/** "+2 to Level of all Skills with a Strength requirement" */
const SKILL_LEVEL_BY_ATTRIBUTE_RE =
  /\bto\s+level\s+of\s+all\s+skills\s+with\s+an?\s+(strength|dexterity|intelligence)\s+requirement\b/i;
const ATTRIBUTE_BY_NAME: Readonly<Record<string, GemAttribute>> = {
  strength: "str",
  dexterity: "dex",
  intelligence: "int",
};

const ATTACK_AND_CAST_SPEED_RE =
  /\b(?:increased|more)\s+attack\s+and\s+cast\s+speed(?:\s+with\s+(elemental|cold|fire|lightning|chaos)\s+skills)?\b/i;

const BOOSTED_MECHANIC_NAMES: Readonly<Record<string, MechanicTag>> = {
  bleeding: "Bleed",
  blind: "Blind",
  chill: "Chill",
  curse: "Curse",
  daze: "Daze",
  freeze: "Freeze",
  ignite: "Ignite",
  "parried debuff": "Parried",
  pin: "Pin",
  poison: "Poison",
  shock: "Shock",
};

/** "Ignite Magnitude", "Duration of Ignite, Shock and Chill", "Ignites you inflict deal Damage 15% faster" */
const MECHANIC_BOOST_RE = (() => {
  const name = `(?:${Object.keys(BOOSTED_MECHANIC_NAMES).join("|")})s?`;
  const names = `(${name}(?:(?:,\\s*|\\s+and\\s+)${name})*)`;
  return new RegExp(
    [
      `\\b(?:increased|more)\\s+${names}\\s+(?:magnitudes?|duration)\\b`,
      `\\b(?:increased|more)\\s+(?:magnitude|duration)\\s+of\\s+${names}\\b`,
      `\\b${names}\\s+you\\s+inflict\\s+deals?\\s+damage\\s+\\d+%\\s+faster\\b`,
    ].join("|"),
    "i",
  );
})();

const AILMENT_BOOST_RE =
  /\b(?:increased|more)\s+(?:magnitude|duration)\s+of\s+(?:(non-damaging|damaging|elemental)\s+)?ailments\b(?!\s+on\s+beasts)|\bincreased\s+(chance)\s+to\s+inflict\s+ailments\b|\b(damaging)\s+ailments\s+deal\s+damage\s+\d+%\s+faster\b/i;

const AILMENT_GROUPS: Readonly<Record<string, readonly MechanicTag[]>> = {
  all: ["Bleed", "Chill", "Freeze", "Ignite", "Poison", "Shock"],
  // Cold hits always chill, and freezing builds up. Neither has a chance.
  chance: ["Bleed", "Ignite", "Poison", "Shock"],
  damaging: ["Bleed", "Ignite", "Poison"],
  elemental: ["Chill", "Freeze", "Ignite", "Shock"],
  "non-damaging": ["Chill", "Freeze", "Shock"],
};

/** Not "Ballista Immobilisation buildup", which only boosts one kind of skill. */
const IMMOBILISATION_BUILDUP_RE =
  /\bincreased\s+immobilisation\s+buildup\b/i;

/** "Second Trap: ..." only applies to a trap. */
const TRAP_BONUS_RE = /^\w+\s+trap:/i;

/** Mechanics a line makes stronger, longer, or faster. A line may name several. */
function extractBoostedMechanics(lower: string): ParsedOffensiveEffect[] {
  if (TRAP_BONUS_RE.test(lower)) return [];
  const boost = lower.match(MECHANIC_BOOST_RE);
  if (boost) {
    return (boost[1] ?? boost[2] ?? boost[3] ?? "")
      .split(/,\s*|\s+and\s+/)
      .flatMap((name) => BOOSTED_MECHANIC_NAMES[name.replace(/s$/, "")] ?? [])
      .map((mechanic) => ({ kind: "mechanic", mechanic }));
  }
  const ailments = lower.match(AILMENT_BOOST_RE);
  let group: readonly MechanicTag[] = [];
  if (ailments) {
    group = AILMENT_GROUPS[ailments.slice(1).find(Boolean) ?? "all"] ?? [];
  } else if (IMMOBILISATION_BUILDUP_RE.test(lower)) {
    group = IMMOBILISING_MECHANICS;
  }
  return group.map((mechanic) => ({
    kind: "mechanic",
    mechanic,
    isGroupMember: true,
  }));
}

function extractOffensiveEffects(
  lower: string,
  isSelfDefensive: boolean,
): ParsedOffensiveEffect[] {
  if (isSelfDefensive) return [];
  // Reduced/less offensive effects on player output must never grant offensive benefits
  if (
    /\b(?:reduced|less)\b/i.test(lower) &&
    !ENEMY_TAKES_INCREASED_DAMAGE_RE.test(lower) &&
    !POSITIVE_REDUCTION_RE.test(lower)
  ) {
    return [];
  }

  // "20% of Spell Damage Leeched as Life" names damage, but does not raise it.
  if (/\bleeched\s+as\b|\bleech\s+recovers\s+based\s+on\b/i.test(lower)) return [];

  const effects: ParsedOffensiveEffect[] = [];

  const topicNeeds = findTopicNeeds(lower);
  if (topicNeeds.length > 0) effects.push({ kind: "topic", topicNeeds });

  // 1. Extra Damage ("Gain X% of [SourceType] Damage as Extra Cold/Fire/Lightning/Physical/Chaos/random Element")
  const extraMatch = lower.match(
    /\bgain\s+\d+%\s+of\s+(?:(cold|fire|lightning|physical|chaos|elemental)\s+)?damage\s+as\s+extra\s+(cold|fire|lightning|physical|chaos|elemental|damage\s+of\s+a\s+random\s+element)\b/i,
  );
  if (extraMatch) {
    const srcRaw = extraMatch[1]?.toLowerCase();
    const sourceDamageType: PassiveDamageType | undefined =
      srcRaw === "cold"
        ? "Cold"
        : srcRaw === "fire"
          ? "Fire"
          : srcRaw === "lightning"
            ? "Lightning"
            : srcRaw === "physical"
              ? "Physical"
              : srcRaw === "chaos"
                ? "Chaos"
                : srcRaw === "elemental"
                  ? "Elemental"
                  : undefined;
    const elemRaw = extraMatch[2]!.toLowerCase();
    const damageType: PassiveDamageType = elemRaw.includes("cold")
      ? "Cold"
      : elemRaw.includes("fire")
        ? "Fire"
        : elemRaw.includes("lightning")
          ? "Lightning"
          : elemRaw.includes("physical")
            ? "Physical"
            : elemRaw.includes("chaos")
              ? "Chaos"
              : "Elemental";
    effects.push({
      kind: "extraDamage",
      damageType,
      ...(sourceDamageType !== undefined ? { sourceDamageType } : {}),
    });
  }

  // 2. Resistance Penetration ("Damage Penetrates X% of Enemy Elemental/Cold/... Resistances")
  const penMatch = lower.match(
    /\bpenetrates?\s+\d+%\s+(?:of\s+)?(?:enemy\s+)?(elemental|cold|fire|lightning|chaos)\s+resistances?\b/i,
  );
  if (penMatch) {
    const elemRaw = penMatch[1]!.toLowerCase();
    const damageType: PassiveDamageType =
      elemRaw === "cold"
        ? "Cold"
        : elemRaw === "fire"
          ? "Fire"
          : elemRaw === "lightning"
            ? "Lightning"
            : elemRaw === "chaos"
              ? "Chaos"
              : "Elemental";
    effects.push({ kind: "penetration", damageType });
  }
  const enemyResistance = lower.match(ENEMY_RESISTANCE_RE)?.[1];
  if (enemyResistance) {
    effects.push({
      kind: "penetration",
      damageType: ELEMENT_NAMES[enemyResistance]!,
    });
  }
  const levelType = lower.match(SKILL_LEVEL_RE)?.[1];
  if (levelType) {
    effects.push({ kind: "skillLevel", damageType: ELEMENT_NAMES[levelType]! });
  }
  const levelAttribute = lower.match(SKILL_LEVEL_BY_ATTRIBUTE_RE)?.[1];
  if (levelAttribute) {
    effects.push({
      kind: "skillLevel",
      requiredAttribute: ATTRIBUTE_BY_NAME[levelAttribute]!,
    });
  }

  // 3. Speed
  if (/\b(?:increased|more)\s+skill\s+speed\b/i.test(lower)) {
    effects.push({ kind: "skillSpeed" });
  } else {
    if (/\b(?:increased|more)\s+(?:melee\s+|bow\s+|crossbow\s+)?attack\s+speed\b/i.test(lower)) {
      effects.push({ kind: "attackSpeed" });
    }
    if (/\b(?:increased|more)\s+cast\s+speed\b/i.test(lower)) {
      effects.push({ kind: "castSpeed" });
    }
  }

  const attackAndCastSpeed = lower.match(ATTACK_AND_CAST_SPEED_RE);
  if (attackAndCastSpeed) {
    const damageType = ELEMENT_NAMES[attackAndCastSpeed[1] ?? ""];
    effects.push({
      kind: "attackAndCastSpeed",
      ...(damageType !== undefined ? { damageType } : {}),
    });
  }

  // 4. Crit & Accuracy
  if (
    /\b(?:critical\s+hit\s+chance|critical\s+damage\s+bonus|critical\s+strike)\b/i.test(
      lower,
    ) &&
    !/\breduced\s+extra\s+damage\s+from\s+critical\b/i.test(lower)
  ) {
    effects.push({ kind: "crit" });
  }
  if (/\baccuracy\s+rating\b/i.test(lower)) {
    effects.push({ kind: "accuracy" });
  }

  // 5. Area of Effect & Projectiles (exclude "Presence Area of Effect" and warcry/curse/mark-scoped AoE)
  const isScopedSkillType =
    /\bwarcry\b|\bwarcries\b|\bcurse\s+skills?\b|\bmark\s+skills?\b|\bherald\s+skills?\b|\bstrike\s+skills?\b|\bslam\s+skills?\b|\bchannelling\s+skills?\b/i.test(
      lower,
    );

  if (
    !/\bpresence\s+area\s+of\s+effect\b/i.test(lower) &&
    !isScopedSkillType
  ) {
    if (
      /\barea\s+of\s+effect\s+(?:for|of)\s+attacks\b|\battack\s+area\s+of\s+effect\b/i.test(
        lower,
      )
    ) {
      effects.push({ kind: "attackAreaOfEffect" });
    } else if (/\barea\s+of\s+effect\b/i.test(lower)) {
      effects.push({ kind: "areaOfEffect" });
    }
  }
  if (
    /\b(?:projectile\s+speed|additional\s+projectiles?|projectiles?\s+(?:pierce|chain|fork|split)|chance\s+to\s+pierce|chain\s+\+?\d+|pierce\s+an?\s+additional)\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "projectile" });
  }

  // 6. Specific skill categories
  if (/\bcooldown\s+recovery\s+rate\b/i.test(lower)) {
    effects.push({ kind: "cooldown" });
  }
  if (/\bskill\s+effect\s+duration\b/i.test(lower)) {
    effects.push({ kind: "duration" });
  }
  if (/\bwarcry\b|\bwarcries\b/i.test(lower)) {
    effects.push({ kind: "warcry" });
  }
  if (/\bherald\s+skills?\b|\bwhile\s+affected\s+by\s+a\s+herald\b/i.test(lower)) {
    effects.push({ kind: "herald" });
  }
  if (/\bstrike\s+skills?\b|\bmelee\s+strike\s+range\b/i.test(lower)) {
    effects.push({ kind: "strike" });
  }
  if (/\bslam\s+skills?\b|\baftershock\b/i.test(lower)) {
    effects.push({ kind: "slam" });
  }
  if (/\bchannelling\s+skills?\b/i.test(lower)) {
    effects.push({ kind: "channelling" });
  }

  // 7. Mechanics (strictly offensive / enemy-targeted; never "on you" or thresholds)
  if (
    /\bfreeze\s+buildup\b|\bfreeze\s+duration\s+on\s+enemies\b|\bchill\s+and\s+freeze\s+duration\b|\binflict\s+freeze\b|\bchance\s+to\s+freeze\b|\bfrozen\s+enemies\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Freeze" });
  }
  if (
    /\bmagnitude\s+of\s+chill\b|\bchill\s+duration\s+on\s+enemies\b|\bchill\s+and\s+freeze\s+duration\b|\bchill\s+effect\b|\binflict\s+chill\b|\bchilled\s+enemies\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Chill" });
  }
  if (
    /\bchance\s+to\s+shock\b|\bmagnitude\s+of\s+shock\b|\bshock\s+duration\b|\bshocked\s+enemies\b|\binflict\s+shock\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Shock" });
  }
  if (
    /\bchance\s+to\s+ignite\b|\bmagnitude\s+of\s+ignite\b|\bignite\s+duration\b|\bflammability\b|\bignited\s+enemies\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Ignite" });
  }
  if (
    /\bchance\s+to\s+bleed\b|\bmagnitude\s+of\s+bleeding\b|\bbleeding\s+duration\b|\baggravate\s+bleeding\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Bleed" });
  }
  if (
    /\bchance\s+to\s+poison\b|\bmagnitude\s+of\s+poison\b|\bpoison\s+duration\b|\badditional\s+poison\b|\baffected\s+by\s+\+\d+\s+of\s+your\s+poisons\b|\bmaximum\s+number\s+of\s+poisons?\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "Poison" });
  }
  if (
    /\bstun\s+buildup\b|\bheavy\s+stun\b|\bstun\s+duration\b/i.test(lower) &&
    !/\bstun\s+threshold\b/i.test(lower)
  ) {
    effects.push({ kind: "mechanic", mechanic: "Stun" });
  }
  if (
    /\bbreak\s+\d+%\s+increased\s+armour\b|\barmour\s+break\b|\bfully\s+broken\s+armour\b/i.test(
      lower,
    )
  ) {
    effects.push({ kind: "mechanic", mechanic: "ArmourBreak" });
  }
  if (/\brage\b/i.test(lower) && !/\bencourag/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Rage" });
  }
  if (/\bmarked\s+enemies\b|\bmark\s+(?:effect|duration|skills?)\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Mark" });
  }
  if (/\bcursed\s+enemies\b|\bcurse\s+(?:effect|duration|activation|skills?|magnitude)\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Curse" });
  }
  if (/\bexposure\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Exposure" });
  }
  if (/\bpin\s+buildup\b|\bpinned\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Pin" });
  }
  // "Lightning damage Contributes to Electrocution Buildup" makes it possible in the first place.
  if (
    /(?<!\bcontributes\s+to\s+)\belectrocut(?:e|ion)\s+(?:buildup|duration)\b/i.test(lower)
  ) {
    effects.push({ kind: "mechanic", mechanic: "Electrocute" });
  }
  if (/\bdaze\s+buildup\b|\bdazed\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Daze" });
  }
  if (/\bchance\s+to\s+blind\b|\bblind\s+effect\b|\bblinded\s+enemies\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Blind" });
  }
  if (/\bchance\s+to\s+maim\b|\bmaimed\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Maim" });
  }
  // "Gain Power Charges instead of Frenzy Charges" swaps charges, it does not add any.
  if (!/\bcharges\s+instead\s+of\b/i.test(lower)) {
    if (/\bendurance\s+charge/i.test(lower)) {
      effects.push({ kind: "mechanic", mechanic: "EnduranceCharge" });
    }
    if (/\bfrenzy\s+charge/i.test(lower)) {
      effects.push({ kind: "mechanic", mechanic: "FrenzyCharge" });
    }
    if (/\bpower\s+charge/i.test(lower)) {
      effects.push({ kind: "mechanic", mechanic: "PowerCharge" });
    }
  }
  if (/\bcorpses?\b/i.test(lower)) {
    effects.push({ kind: "mechanic", mechanic: "Corpse" });
  }
  for (const boosted of extractBoostedMechanics(lower)) {
    if (!effects.some(({ mechanic }) => mechanic === boosted.mechanic)) {
      effects.push(boosted);
    }
  }

  // 8. Damage modifiers (avoid matching defensive "Damage taken" or already-matched "Extra Damage" / "Penetrates")
  if (
    /\bdamage\b/i.test(lower) &&
    !/\bdamage\s+taken\b/i.test(lower) &&
    !/\bextra\s+damage\s+from\s+critical\b/i.test(lower) &&
    !/\barmour\s+also\s+applies\s+to\b/i.test(lower) &&
    !extraMatch &&
    !penMatch
  ) {
    let matchedSpecificDamage = false;

    if (/\bdamage\s+over\s+time\b|\b(?:bleeding|poison|ignite|ailment)\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageOverTime" });
      matchedSpecificDamage = true;
    }
    if (/\bphysical\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Physical" });
      matchedSpecificDamage = true;
    }
    // "Maximum Resistances of each Elemental Damage Type ..." only names the types.
    if (/\belemental\s+damage\b(?!\s+types?\b)/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Elemental" });
      matchedSpecificDamage = true;
    }
    if (/\bcold\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Cold" });
      matchedSpecificDamage = true;
    }
    if (/\bfire\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Fire" });
      matchedSpecificDamage = true;
    }
    if (/\blightning\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Lightning" });
      matchedSpecificDamage = true;
    }
    if (/\bchaos\s+damage\b/i.test(lower)) {
      effects.push({ kind: "damageType", damageType: "Chaos" });
      matchedSpecificDamage = true;
    }
    if (/\bmelee\s+(?:[\w\s]*?)?damage\b/i.test(lower)) {
      effects.push({ kind: "meleeDamage" });
      matchedSpecificDamage = true;
    }
    if (/\bprojectile\s+(?:[\w\s]*?)?damage\b/i.test(lower)) {
      effects.push({ kind: "projectileDamage" });
      matchedSpecificDamage = true;
    }
    if (/\b(?:bow|crossbow|ranged)\s+(?:[\w\s]*?)?damage\b/i.test(lower)) {
      effects.push({ kind: "rangedDamage" });
      matchedSpecificDamage = true;
    }
    if (/\battack\s+area\s+damage\b/i.test(lower)) {
      effects.push({ kind: "attackAreaDamage" });
      matchedSpecificDamage = true;
    } else if (/\barea\s+damage\b/i.test(lower)) {
      effects.push({ kind: "areaDamage" });
      matchedSpecificDamage = true;
    }
    if (/\bspell\s+(?:[\w\s]*?)?damage\b/i.test(lower)) {
      effects.push({ kind: "spellDamage" });
      matchedSpecificDamage = true;
    }
    if (/\battack\s+(?:[\w\s]*?)?damage\b/i.test(lower)) {
      effects.push({ kind: "attackDamage" });
      matchedSpecificDamage = true;
    }

    if (
      !matchedSpecificDamage &&
      !isScopedSkillType &&
      /\b(?:increased|more)\s+(?:[\w\s]*?)?damage\b|\badds\s+\d+\s+to\s+\d+\b|\bdamage\s+with\s+(?:hits|attacks|skills|weapons|bows|crossbows|quarterstaves|maces|spears|swords|axes|daggers|claws|flails|wands|staves|talismans)\b/i.test(
        lower,
      )
    ) {
      effects.push({ kind: "genericDamage" });
    }
  }

  return effects;
}

interface StaticConditionTemplate {
  readonly kind: PassiveConditionKind;
  readonly value?: string;
  readonly fixedState?: PassiveConditionState;
  /** Met at times if the build can use the topic. */
  readonly topic?: PassiveSkillTopic;
}

interface StaticParsedStatLine {
  readonly lower: string;
  readonly target: PassiveStatTarget;
  readonly domain: PassiveStatDomain;
  readonly isDrawback: boolean;
  readonly scope: PassiveStatScope;
  readonly conditionTemplates: readonly StaticConditionTemplate[];
  readonly offensiveEffects: readonly ParsedOffensiveEffect[];
  readonly known?: ParsedPassiveStatLine["known"];
}

/** Per tree, because the same line may be interpreted in one and not in another. */
const STATIC_STAT_PARSE_CACHE = new WeakMap<
  NonNullable<GeneratedTreeDataset["statEffects"]>,
  Map<string, StaticParsedStatLine>
>();
const NO_STAT_EFFECTS: NonNullable<GeneratedTreeDataset["statEffects"]> = {};

function extractStatScope(lower: string): PassiveStatScope {
  const requiresSpell =
    /\bspell\s+(?:skills?|damage|area|crit|critical|hits?)\b|\bwith\s+spells?\b|\bfor\s+spells?\b|\bspells?\s+(?:have|deal|gain)\b/i.test(
      lower,
    );
  const requiresAttack =
    /\battack\s+(?:skills?|damage|area|speed|hits?)\b|\bwith\s+attacks?\b|\bfor\s+attacks?\b|\battacks?\s+(?:have|deal|gain)\b/i.test(
      lower,
    );
  const requiresMelee = /\bmelee\b/i.test(lower);
  const requiresRanged = /\branged\b/i.test(lower);
  const requiresProjectile =
    /\bprojectile\s+(?:skills?|damage|speed|hits?)\b|\bwith\s+projectiles?\b|\bprojectiles?\s+(?:have|deal|gain|pierce|chain|fork|split)\b/i.test(
      lower,
    );

  return {
    requiresAttack,
    requiresSpell,
    requiresMelee,
    requiresRanged,
    requiresProjectile,
    skillTypes: [],
  };
}

function stripPattern(text: string, re: RegExp): string {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  return text.replace(new RegExp(re.source, flags), " ");
}

function extractStaticConditionTemplates(
  lower: string,
  target: PassiveStatTarget,
): StaticConditionTemplate[] {
  const templates: StaticConditionTemplate[] = [];
  let remaining = stripPattern(lower, EXPLAINED_CLAUSE_RE);

  for (const [re, topic] of TOPIC_CIRCUMSTANCES) {
    const clause = lower.match(re)?.[0];
    if (!clause) continue;
    templates.push({ kind: "state", value: clause, topic });
    remaining = stripPattern(remaining, re);
  }
  if (TRAPS_BY_STEALTH_RE.test(lower)) {
    templates.push({ kind: "state", value: TRAPS_BY_STEALTH, topic: "stealth" });
  }

  if (target === "minion" || MINION_IN_PRESENCE_RE.test(lower)) {
    templates.push({ kind: "minion" });
    remaining = stripPattern(remaining, MINION_IN_PRESENCE_RE);
  } else if (target === "totem" || WHILE_HAVE_TOTEM_RE.test(lower)) {
    templates.push({ kind: "totem" });
    remaining = stripPattern(remaining, WHILE_HAVE_TOTEM_RE);
  } else if (target === "companion" || WHILE_HAVE_COMPANION_RE.test(lower)) {
    templates.push({ kind: "companion" });
    remaining = stripPattern(remaining, WHILE_HAVE_COMPANION_RE);
  }

  for (const rule of FORM_RULES) {
    if (rule.re.test(lower)) {
      templates.push({ kind: "form", value: rule.name });
      remaining = stripPattern(
        remaining,
        /\bwhile\s+(?:you\s+are\s+)?shapeshift(?:ed|ing)?\b|\bif\s+you\s+have\s+shapeshifted(?:\s+to\s+an\s+animal\s+form)?\b|\bwhen\s+you\s+shapeshift\b|\bafter\s+shapeshifting\b/i,
      );
      remaining = stripPattern(remaining, rule.re);
    }
  }

  for (const rule of WEAPON_RULES) {
    if (rule.re.test(lower)) {
      templates.push({ kind: "weapon", value: rule.name });
      remaining = stripPattern(
        remaining,
        /\bwhile\s+(?:holding|wielding|using|both\s+of\s+your\s+hand\s+slots\s+are\s+empty)\b/i,
      );
    }
  }

  if (SHIELD_RE.test(lower)) {
    templates.push({ kind: "shield", value: "Shield" });
    remaining = stripPattern(remaining, SHIELD_RE);
  }

  if (TIME_WINDOW_RE.test(lower)) {
    const valueMatch = lower.match(
      /\brecently\b|\bin\s+the\s+past\s+\d+\s+seconds?\b|\bon\s+kill\b/i,
    );
    templates.push({
      kind: "timeWindow",
      value: valueMatch ? valueMatch[0] : "Recently",
      fixedState: "situational",
    });
    remaining = stripPattern(remaining, TIME_WINDOW_CLAUSE_RE);
    remaining = stripPattern(remaining, TIME_WINDOW_RE);
  }

  for (const rule of ENEMY_MECHANIC_STATE_RULES) {
    if (rule.re.test(lower)) {
      templates.push({ kind: "state", value: rule.mechanic });
      remaining = stripPattern(remaining, rule.re);
    }
  }

  if (EMPOWERED_ATTACKS_RE.test(lower)) {
    templates.push({ kind: "state", value: EMPOWERED_ATTACKS });
    remaining = stripPattern(remaining, EMPOWERED_ATTACKS_RE);
  }

  const sitMatch = lower.match(SITUATIONAL_STATE_RE);
  if (sitMatch) {
    templates.push({
      kind: "state",
      value: sitMatch[0].trim(),
      fixedState: "situational",
    });
    remaining = stripPattern(remaining, SITUATIONAL_STATE_RE);
  }

  // Strip benign non-condition phrases like "per second" / "hits against you" before catch-all check
  remaining = remaining.replace(/\bper\s+second\b/gi, " ");
  remaining = remaining.replace(/\b(?:hits\s+)?against\s+you\b/gi, " ");

  // Catch-all safety net: any remaining unexplained conditional clause must never evaluate to "fits"
  const openMatch = remaining.match(UNEXPLAINED_CLAUSE_RE);
  if (openMatch) {
    templates.push({
      kind: "state",
      value: openMatch[0].trim(),
      fixedState: "open",
    });
  }

  return templates;
}

/** Text patterns: the only source for conditions, and for effects that PoB2 does not know. */
function parseStatLineText(raw: string): StaticParsedStatLine {
  const lower = raw.toLowerCase();
  const scope = extractStatScope(lower);

  // 1. Determine target first (minion/totem/companion vs hits-against-you/self vs enemy)
  let target: PassiveStatTarget = "self";
  if (MINION_SUBJECT_RE.test(lower)) {
    target = "minion";
  } else if (TOTEM_SUBJECT_RE.test(lower)) {
    target = "totem";
  } else if (COMPANION_SUBJECT_RE.test(lower)) {
    target = "companion";
  } else if (
    /\benemies?\b|\btargets?\b/i.test(lower) &&
    !SELF_DEFENSIVE_ON_YOU_RE.test(lower)
  ) {
    target = "enemy";
  }

  const conditionTemplates = extractStaticConditionTemplates(lower, target);

  // 2. Derive sign & domain from target before checking generic drawback/offensive patterns
  let parsed: StaticParsedStatLine;

  if (HITS_AGAINST_YOU_RE.test(lower)) {
    // "Hits against you have X% reduced ..." -> defensive benefit; "more/increased" -> drawback
    const isReduced = /\b(?:reduced|less)\b/i.test(lower);
    parsed = {
      lower,
      target: "self",
      domain: isReduced ? "defensive" : "drawback",
      isDrawback: !isReduced,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else if (ENEMY_DEBUFF_RE.test(lower)) {
    // "Enemies Pinned by you deal 25% reduced Damage" / "Enemies you Mark have 10% reduced Accuracy" -> defensive benefit
    parsed = {
      lower,
      target: "enemy",
      domain: "defensive",
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else if (ENEMY_TAKES_INCREASED_DAMAGE_RE.test(lower)) {
    // "Enemies you Mark take 10% increased Damage" / "Enemies Frozen by you take 20% increased Cold Damage" -> offensive benefit
    const offensiveEffects = extractOffensiveEffects(lower, false);
    parsed = {
      lower,
      target: "enemy",
      domain: offensiveEffects.length > 0 ? "offensive" : "utility",
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects,
    };
  } else if (AMBIGUOUS_REDUCED_DURATION_RE.test(lower)) {
    // Shorter skill effect duration has ambiguous direction -> neither benefit nor drawback
    parsed = {
      lower,
      target,
      domain: "utility",
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else if (/\btake\s+-\d+.*?\bdamage\b/i.test(lower) || DEFENSIVE_SELF_PROTECTION_RE.test(lower)) {
    // "Take -150 Physical Damage from Hits", "Take 30% less Damage from Hits ...", "cannot inflict Bleeding on you"
    parsed = {
      lower,
      target: "self",
      domain: "defensive",
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else if (
    !POSITIVE_REDUCTION_RE.test(lower) &&
    !NOT_A_DRAWBACK_RE.test(lower) &&
    DRAWBACK_RE.test(lower)
  ) {
    parsed = {
      lower,
      target,
      domain: "drawback",
      isDrawback: true,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else if (SPECIFIC_UNOWNED_SKILL_RE.test(lower) && findTopicNeeds(lower).length === 0) {
    parsed = {
      lower,
      target,
      domain: "utility",
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects: [],
    };
  } else {
    const isSelfDefensive = SELF_DEFENSIVE_ON_YOU_RE.test(lower);
    const offensiveEffects = extractOffensiveEffects(lower, isSelfDefensive);

    let domain: PassiveStatDomain = "unknown";
    if (offensiveEffects.length > 0) {
      domain = "offensive";
    } else if (isSelfDefensive || DEFENSIVE_STAT_RE.test(lower)) {
      domain = "defensive";
    } else if (UTILITY_STAT_RE.test(lower) || namesSkillTopic(lower)) {
      domain = "utility";
    }

    parsed = {
      lower,
      target,
      domain,
      isDrawback: false,
      scope,
      conditionTemplates,
      offensiveEffects,
    };
  }

  return parsed;
}

/** Limits that PoB2 leaves out, e.g. "60% chance for Lightning Skills to Chain ...". */
const DAMAGE_TYPE_SKILLS_RE =
  /\b(?:elemental|cold|fire|lightning|chaos|physical)\s+(?:skills|spells?)\b/i;

/** PoB2 does not always say which skills or enemies an effect is limited to. */
function isLimitLost(
  text: StaticParsedStatLine,
  reading: PassiveLineReading,
  effects: readonly PassiveStatEffect[],
): boolean {
  if (reading.isDrawback) return false;
  // "Buffs on you": the type does not say who has the buff. Marks carry it as well.
  if (reading.skillTypes.includes("Buff")) return true;
  if (
    reading.skillTypes.length === 0 &&
    SPECIFIC_UNOWNED_SKILL_RE.test(text.lower)
  ) {
    return true;
  }
  if (
    DAMAGE_TYPE_SKILLS_RE.test(text.lower) &&
    reading.offense.length > 0 &&
    reading.offense.every(({ damageType }) => damageType === undefined)
  ) {
    return true;
  }
  // An effect on enemies without a state that the planner knows.
  return (
    text.conditionTemplates.length === 0 &&
    effects.some(({ actor }) => actor === "enemy") &&
    reading.offense.some(({ kind }) => kind !== "mechanic")
  );
}

const EFFECT_GROUP_RE = /\b(?:ailments|immobilisation)\b/i;

/**
 * PoB2 knows better than the patterns what a line does. The patterns still tell when it applies, and
 * which mechanics it builds on, e.g. "against Frozen Enemies" or "Every Rage also grants ...".
 */
function applyReading(
  text: StaticParsedStatLine,
  reading: PassiveLineReading,
): StaticParsedStatLine {
  const { pillars, utilities } = reading;
  const known = { pillars, utilities };
  const scope = { ...text.scope, skillTypes: reading.skillTypes };
  if (reading.isDrawback) {
    return {
      ...text,
      scope,
      domain: "drawback",
      isDrawback: true,
      offensiveEffects: [],
      known,
    };
  }

  const isGroup = EFFECT_GROUP_RE.test(text.lower);
  const offensiveEffects = reading.offense.map((effect) =>
    isGroup && effect.kind === "mechanic"
      ? { ...effect, isGroupMember: true as const }
      : effect,
  );
  for (const effect of text.offensiveEffects) {
    if (
      effect.kind === "topic" ||
      (effect.kind === "mechanic" &&
        !offensiveEffects.some(({ mechanic }) => mechanic === effect.mechanic))
    ) {
      offensiveEffects.push(effect);
    }
  }
  return {
    ...text,
    // "... when you kill an Enemy" still protects the player.
    target:
      text.target === "enemy" && pillars.length > 0 ? "self" : text.target,
    scope,
    conditionTemplates: text.conditionTemplates.some((c) => c.kind === "weapon")
      ? text.conditionTemplates
      : [
          ...text.conditionTemplates,
          ...reading.weapons.map((value) => ({ kind: "weapon" as const, value })),
        ],
    domain:
      offensiveEffects.length > 0
        ? "offensive"
        : pillars.length > 0
          ? "defensive"
          : "utility",
    isDrawback: false,
    offensiveEffects,
    known,
  };
}

function getStaticParsedStatLine(
  raw: string,
  statEffects = NO_STAT_EFFECTS,
): StaticParsedStatLine {
  let cache = STATIC_STAT_PARSE_CACHE.get(statEffects);
  if (!cache) {
    cache = new Map();
    STATIC_STAT_PARSE_CACHE.set(statEffects, cache);
  }
  let parsed = cache.get(raw);
  if (!parsed) {
    parsed = parseStatLineText(raw);
    const effects = statEffects[raw];
    const reading = effects && readPassiveStatEffects(effects);
    if (reading && !isLimitLost(parsed, reading, effects)) {
      parsed = applyReading(parsed, reading);
    }
    if (parsed.target !== "enemy" && FURTHER_DRAWBACK_RE.test(parsed.lower)) {
      parsed = { ...parsed, domain: "drawback", isDrawback: true, offensiveEffects: [] };
    }
    cache.set(raw, parsed);
  }
  return parsed;
}

/** Every mechanic that puts an enemy into the state. */
const getStateMechanics = (
  value: string | undefined,
): readonly MechanicTag[] =>
  value === IMMOBILISED_STATE ? IMMOBILISING_MECHANICS : [value as MechanicTag];

/** The states of the enemy that these lines depend on, with the skills that cause them. */
export function collectEnemyStates(
  lines: readonly ParsedPassiveStatLine[],
  { producedMechanics }: BuildConditionContext,
): PassiveEnemyState[] {
  const statIndexes = new Map<string, number[]>();
  for (const line of lines) {
    for (const { kind, value, state } of line.conditions) {
      if (kind !== "state" || state !== "met" || value === undefined) continue;
      statIndexes.set(value, [...(statIndexes.get(value) ?? []), line.statIndex]);
    }
  }
  return [...statIndexes].map(([value, indexes]) => ({
    value,
    statIndexes: indexes,
    sources: getStateMechanics(value).flatMap((mechanic) => {
      const slotIds = producedMechanics.get(mechanic);
      return slotIds ? [{ mechanic, slotIds }] : [];
    }),
  }));
}

function resolveConditionTemplates(
  templates: readonly StaticConditionTemplate[],
  context: BuildConditionContext,
): PassiveCondition[] {
  if (templates.length === 0) return [];
  const conditions: PassiveCondition[] = [];

  for (const tpl of templates) {
    if (tpl.fixedState !== undefined) {
      conditions.push({
        kind: tpl.kind,
        ...(tpl.value !== undefined ? { value: tpl.value } : {}),
        state: tpl.fixedState,
      });
      continue;
    }

    let state: PassiveConditionState = "missing";
    switch (tpl.kind) {
      case "minion":
        state = context.hasMinionSkill ? "met" : "missing";
        break;
      case "totem":
        state = context.hasTotemSkill ? "met" : "missing";
        break;
      case "companion":
        state = context.hasCompanionSkill ? "met" : "missing";
        break;
      case "form":
        state =
          tpl.value === "Shapeshift"
            ? context.hasShapeshiftDamageSkill
              ? "met"
              : "missing"
            : tpl.value && context.forms.has(tpl.value)
              ? "met"
              : "missing";
        break;
      case "weapon":
        state =
          tpl.value && context.weapons.has(tpl.value) ? "met" : "missing";
        break;
      case "shield":
        state = context.hasShieldSkill ? "met" : "open";
        break;
      case "state":
        if (tpl.topic) {
          // Other ways into Stealth are easy to get, e.g. from an ascendancy.
          const otherwise = tpl.value === TRAPS_BY_STEALTH ? "open" : "missing";
          state = context.circumstanceTopics.has(tpl.topic) ? "situational" : otherwise;
          break;
        }
        if (tpl.value === EMPOWERED_ATTACKS) {
          // Only the next few attacks are empowered.
          state = context.hasEmpoweredAttack ? "situational" : "missing";
          break;
        }
        state = getStateMechanics(tpl.value).some((mechanic) =>
          context.producedMechanics.has(mechanic),
        )
          ? "met"
          : "missing";
        break;
      default:
        state = "missing";
        break;
    }

    conditions.push({
      kind: tpl.kind,
      ...(tpl.value !== undefined ? { value: tpl.value } : {}),
      state,
    });
  }

  return dedupeConditions(conditions);
}

/**
 * Parses a single passive stat line into target, domain, conditions,
 * drawback flag, and offensive effects.
 * Exported so #211 (`passive-survival.ts`) reuses the exact same parser.
 */
export function parsePassiveStatLine(
  raw: string,
  statIndex: number,
  context: BuildConditionContext,
): ParsedPassiveStatLine {
  const staticParsed = getStaticParsedStatLine(raw, context.statEffects);
  const conditions = resolveConditionTemplates(
    staticParsed.conditionTemplates,
    context,
  );

  return {
    statIndex,
    raw,
    lower: staticParsed.lower,
    target: staticParsed.target,
    domain: staticParsed.domain,
    isDrawback: staticParsed.isDrawback,
    scope: staticParsed.scope,
    conditions,
    offensiveEffects: staticParsed.offensiveEffects,
    ...(staticParsed.known ? { known: staticParsed.known } : {}),
  };
}

/**
 * Parses all stat lines of a passive. A sentence that the data splits over two lines is parsed as a
 * whole and counts as its first line, because its condition may only follow in the second one.
 * Lines below a heading such as "Unarmed Attacks ... have:" inherit its conditions.
 */
export function parsePassiveStatLines(
  stats: readonly string[],
  context: BuildConditionContext,
): ParsedPassiveStatLine[] {
  let headingConditions: readonly PassiveCondition[] = [];
  let isBelowHeading = false;
  const lines: ParsedPassiveStatLine[] = [];
  for (const [index, stat] of stats.entries()) {
    // "Storm and Plant Spells:" is followed by lower-case lines that stand on their own.
    if (index > 0 && !isBelowHeading && isContinuation(stat)) continue;
    const isHeading = stat.trimEnd().endsWith(":");
    isBelowHeading ||= isHeading;
    const text = isBelowHeading ? stat : getSentenceText(stats, index);
    const line = parsePassiveStatLine(text, index, context);
    if (isHeading) headingConditions = line.conditions;
    lines.push(
      isHeading || headingConditions.length === 0
        ? line
        : {
            ...line,
            conditions: dedupeConditions([...headingConditions, ...line.conditions]),
          },
    );
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Skill Matching & Focus Goal Matching
// ---------------------------------------------------------------------------

const CONDITION_OF_SKILL_TYPE: Readonly<
  Record<string, PassiveConditionKind | undefined>
> = { Shapeshift: "form", ShieldSkill: "shield" };

/** Whether the skill has the form, weapon, and style that the line names. */
export function lineMatchesSlotConstraints(
  line: ParsedPassiveStatLine,
  slot: SkillEffectProfile,
): boolean {
  // Target check
  if (line.target === "minion" && !slot.isMinion) return false;
  if (line.target === "totem" && !slot.isTotem) return false;
  if (line.target === "companion" && !slot.isCompanion) return false;

  // Line-level skill-type / combat-style scope check
  if (line.scope.requiresAttack && !slot.isAttack) return false;
  if (line.scope.requiresSpell && !slot.isSpell) return false;
  if (line.scope.requiresMelee && !slot.isMelee) return false;
  if (line.scope.requiresRanged && !slot.isRanged) return false;
  if (line.scope.requiresProjectile && !slot.isProjectile) return false;
  const lacksSkillType = line.scope.skillTypes.some((type) => {
    if (slot.skillTypes.includes(type)) return false;
    // Without any such skill in the build, the unmet condition already says so.
    const kind = CONDITION_OF_SKILL_TYPE[type];
    return !line.conditions.some((c) => c.kind === kind && c.state !== "met");
  });
  if (lacksSkillType) return false;

  // Form constraints: specific forms ("in Wolf form") restrict to slots of that form,
  // while generic "while Shapeshifted" is a player state active across all skills while transformed.
  const specificFormConds = line.conditions.filter(
    (c) => c.kind === "form" && c.value !== "Shapeshift",
  );
  if (specificFormConds.some((c) => c.state === "met")) {
    const matchesAnyMetForm = specificFormConds.some(
      (c) => c.value !== undefined && slot.forms.has(c.value),
    );
    if (!matchesAnyMetForm) return false;
  }

  // Weapon constraints on this line: if met by the build, restrict to slots using that weapon
  const weaponConds = line.conditions.filter((c) => c.kind === "weapon");
  if (weaponConds.some((c) => c.state === "met")) {
    const matchesAnyMetWeapon = weaponConds.some(
      (c) => c.value !== undefined && slot.weapons.has(c.value),
    );
    if (!matchesAnyMetWeapon) return false;
  }

  return true;
}

/**
 * The data does not say what a creature does, so only bonuses count that help every one of them.
 */
function helpsCreature(
  { kind, damageType, sourceDamageType }: ParsedOffensiveEffect,
  { skillTypes, damageTypes }: SkillEffectProfile,
): boolean {
  if (!skillTypes.some((type) => /^Creates.*(?:Minion|Companion)$/.test(type))) {
    return false;
  }
  // Offerings are minions as well, but they do not fight.
  if (skillTypes.includes("Offering")) return false;
  switch (kind) {
    case "genericDamage":
    case "crit":
    case "attackAndCastSpeed":
      return true;
    case "damageType":
      return damageType !== undefined && damageTypes.has(damageType);
    case "extraDamage":
      return sourceDamageType === undefined || damageTypes.has(sourceDamageType);
    default:
      return false;
  }
}

const isAboutEmpoweredAttacks = ({ conditions }: ParsedPassiveStatLine) =>
  conditions.some(({ value }) => value === EMPOWERED_ATTACKS);

/** Every hit builds up Stun, even if the skill is not made for it. */
function buildsUpStun(
  { mechanic }: ParsedOffensiveEffect,
  { isAttack, isDamaging }: SkillEffectProfile,
  { skillParts }: SkillDefinition,
): boolean {
  if (mechanic !== "Stun" || !isAttack || !isDamaging) return false;
  const hits = (skillParts ?? []).filter(({ dealsHitDamage }) => dealsHitDamage);
  return (
    hits.length === 0 ||
    hits.some(({ blockedMechanics = [] }) => !blockedMechanics.includes("Stun"))
  );
}

/** How a line helps a skill, no matter which skill of the gem it reaches. */
function matchLineEffectToSlot(
  line: ParsedPassiveStatLine,
  effect: ParsedOffensiveEffect,
  slot: ResolvedSlotProfile,
  build: BuildTraits,
): "direct" | "enables" | "payoff" | undefined {
  if (effect.topicNeeds) {
    // Also through socketed skills and supports, which the profile leaves out.
    const parts = build.slots.get(slot.slot.id)?.parts ?? [];
    return effect.topicNeeds.some(
      ({ skill, build: source }) =>
        (source === undefined || build.traces.has(source)) &&
        parts.some((part) => skill.every((trace) => part.has(trace))),
    )
      ? "direct"
      : undefined;
  }
  const isForCreature = line.target === "minion" || line.target === "companion";
  const isForEmpowered = isAboutEmpoweredAttacks(line);
  let isDirect = false;
  for (const skill of [slot, ...slot.secondaryEffects]) {
    if (!lineMatchesSlotConstraints(line, skill)) continue;
    const role =
      matchEffectToSlot(effect, skill) ??
      (isForEmpowered && buildsUpStun(effect, skill, slot.skill) ? "direct" : undefined) ??
      (isForCreature && helpsCreature(effect, skill) ? "direct" : undefined);
    if (role === "enables" || role === "payoff") return role;
    isDirect ||= role === "direct";
  }
  return isDirect ? "direct" : undefined;
}

function matchEffectToSlot(
  effect: ParsedOffensiveEffect,
  slot: SkillEffectProfile,
): "direct" | "enables" | "payoff" | undefined {
  switch (effect.kind) {
    case "genericDamage":
      return slot.isDamaging ? "direct" : undefined;
    case "attackDamage":
      return slot.isAttack ? "direct" : undefined;
    case "meleeDamage":
      return slot.isMelee ? "direct" : undefined;
    case "rangedDamage":
      return slot.isRanged ? "direct" : undefined;
    case "projectileDamage":
      return slot.isProjectile ? "direct" : undefined;
    case "spellDamage":
      return slot.isSpell && slot.isDamaging ? "direct" : undefined;
    case "areaDamage":
      return slot.isArea && slot.isDamaging ? "direct" : undefined;
    case "attackAreaDamage":
      return slot.isAttack && slot.isArea && slot.isDamaging ? "direct" : undefined;
    case "damageOverTime":
      return slot.isDamageOverTime ? "direct" : undefined;
    case "damageType":
      return effect.damageType &&
        slot.isDamaging &&
        slot.damageTypes.has(effect.damageType)
        ? "direct"
        : undefined;
    case "extraDamage":
      if (!slot.isDamaging) return undefined;
      if (
        effect.sourceDamageType &&
        !slot.damageTypes.has(effect.sourceDamageType)
      ) {
        return undefined;
      }
      return "direct";
    case "penetration":
      return effect.damageType &&
        slot.isDamaging &&
        slot.damageTypes.has(effect.damageType)
        ? "direct"
        : undefined;
    case "skillSpeed":
      return "direct";
    case "attackSpeed":
    case "castSpeed":
    case "attackAndCastSpeed":
      return ((slot.isAttack && effect.kind !== "castSpeed") ||
        (slot.isSpell && effect.kind !== "attackSpeed")) &&
        slot.hasAttackOrCastTime &&
        (!effect.damageType || slot.damageTypes.has(effect.damageType))
        ? "direct"
        : undefined;
    case "skillLevel":
      if (effect.requiredAttribute) {
        return slot.attributes.has(effect.requiredAttribute) ? "direct" : undefined;
      }
      return effect.damageType && slot.damageTypes.has(effect.damageType)
        ? "direct"
        : undefined;
    case "crit":
      return slot.isDamaging && slot.hasAttackOrCastTime ? "direct" : undefined;
    case "accuracy":
      return slot.isAttack && slot.hasAttackOrCastTime ? "direct" : undefined;
    case "areaOfEffect":
      return slot.isArea ? "direct" : undefined;
    case "attackAreaOfEffect":
      return slot.isAttack && slot.isArea ? "direct" : undefined;
    case "projectile":
      return slot.isProjectile ? "direct" : undefined;
    case "cooldown":
      return slot.hasCooldown ? "direct" : undefined;
    case "duration":
      return slot.hasDuration ? "direct" : undefined;
    case "warcry":
      return slot.isWarcry ? "direct" : undefined;
    case "mark":
      return slot.isMark ? "direct" : undefined;
    case "curse":
      return slot.isCurse ? "direct" : undefined;
    case "herald":
      return slot.isHerald ? "direct" : undefined;
    case "strike":
      return slot.isStrike ? "direct" : undefined;
    case "slam":
      return slot.isSlam ? "direct" : undefined;
    case "channelling":
      return slot.isChannelling ? "direct" : undefined;
    case "mechanic": {
      if (!effect.mechanic) return undefined;
      if (slot.produces.has(effect.mechanic)) return "enables";
      if (slot.consumes.has(effect.mechanic)) return "payoff";
      return undefined;
    }
    // Needs the whole slot, see `matchLineEffectToSlot`.
    case "topic":
      return undefined;
  }
}

const DEFENSIVE_FOCUS_TAGS = new Set([
  "Life",
  "Armour",
  "Evasion",
  "EnergyShield",
  "Block",
  "Mana",
]);

function collectMatchedFocusGoals(
  lines: readonly ParsedPassiveStatLine[],
  focusTags: readonly string[],
): string[] {
  const matched = new Set<string>();
  const offensiveLines = lines.filter((l) => l.domain === "offensive");
  if (offensiveLines.length === 0) return [];

  for (const tag of focusTags) {
    if (DEFENSIVE_FOCUS_TAGS.has(tag)) continue;

    for (const line of offensiveLines) {
      const hasForm = (name: string) =>
        line.conditions.some((c) => c.kind === "form" && c.value === name);
      const hasWeapon = (name: string) =>
        line.conditions.some((c) => c.kind === "weapon" && c.value === name);
      const hasEffectKind = (kind: OffensiveEffectKind) =>
        line.offensiveEffects.some((e) => e.kind === kind);
      const hasDamageType = (dt: PassiveDamageType) =>
        line.offensiveEffects.some(
          (e) =>
            (e.kind === "damageType" ||
              e.kind === "extraDamage" ||
              e.kind === "penetration" ||
              e.kind === "skillLevel" ||
              e.kind === "attackSpeed" ||
              e.kind === "castSpeed" ||
              e.kind === "attackAndCastSpeed") &&
            (e.damageType === dt ||
              (e.damageType === "Elemental" &&
                (dt === "Cold" || dt === "Fire" || dt === "Lightning"))),
        );
      const hasMechanic = (m: MechanicTag) =>
        line.offensiveEffects.some(
          (e) => e.kind === "mechanic" && e.mechanic === m,
        );

      let isMatch = false;
      switch (tag) {
        case "Wolf":
          isMatch = hasForm("Wolf") || hasForm("Shapeshift");
          break;
        case "Bear":
          isMatch = hasForm("Bear") || hasForm("Shapeshift");
          break;
        case "Wyvern":
          isMatch = hasForm("Wyvern") || hasForm("Shapeshift");
          break;
        case "Shapeshift":
          isMatch =
            hasForm("Shapeshift") ||
            hasForm("Wolf") ||
            hasForm("Bear") ||
            hasForm("Wyvern");
          break;
        case "Bow":
          isMatch = hasWeapon("Bow") || hasWeapon("Quiver");
          break;
        case "Crossbow":
          isMatch = hasWeapon("Crossbow");
          break;
        case "Quarterstaff":
          isMatch = hasWeapon("Quarterstaff");
          break;
        case "Spear":
          isMatch = hasWeapon("Spear");
          break;
        case "Melee":
          isMatch =
            hasEffectKind("meleeDamage") ||
            hasEffectKind("strike") ||
            hasEffectKind("slam");
          break;
        case "Ranged":
          isMatch =
            hasEffectKind("rangedDamage") ||
            hasEffectKind("projectileDamage") ||
            hasEffectKind("projectile");
          break;
        case "Spell":
          isMatch =
            hasEffectKind("spellDamage") || hasEffectKind("castSpeed");
          break;
        case "Physical":
          isMatch = hasDamageType("Physical");
          break;
        case "Cold":
          isMatch = hasDamageType("Cold");
          break;
        case "Fire":
          isMatch = hasDamageType("Fire");
          break;
        case "Lightning":
          isMatch = hasDamageType("Lightning");
          break;
        case "Chaos":
          isMatch = hasDamageType("Chaos");
          break;
        case "Crit":
          isMatch = hasEffectKind("crit");
          break;
        case "AoE":
          isMatch =
            hasEffectKind("areaDamage") || hasEffectKind("areaOfEffect");
          break;
        case "Projectiles":
          isMatch =
            hasEffectKind("projectileDamage") || hasEffectKind("projectile");
          break;
        case "Speed":
          isMatch =
            hasEffectKind("skillSpeed") ||
            hasEffectKind("attackSpeed") ||
            hasEffectKind("castSpeed") ||
            hasEffectKind("attackAndCastSpeed");
          break;
        case "Warcry":
          isMatch = hasEffectKind("warcry");
          break;
        case "Minions":
          isMatch = line.target === "minion";
          break;
        case "Totem":
          isMatch = line.target === "totem";
          break;
        default:
          // Mechanic tags (Freeze, Chill, Shock, Ignite, Bleed, Poison, Stun, ArmourBreak, Rage, Mark, Curse, ...)
          isMatch = hasMechanic(tag as MechanicTag);
          break;
      }

      if (isMatch) {
        matched.add(tag);
        break;
      }
    }
  }

  return [...matched];
}

// ---------------------------------------------------------------------------
// Core Assessment & Grouping (#204)
// ---------------------------------------------------------------------------

interface RankedNodeEntry {
  readonly fit: PassiveFit;
  readonly weightedSkillCount: number;
  readonly primaryGoalHits: number;
  readonly otherGoalHits: number;
  readonly comboMechanics: readonly MechanicTag[];
  readonly slotBenefitCounts: ReadonlyMap<string, number>;
}

function compareRankedEntries(a: RankedNodeEntry, b: RankedNodeEntry): number {
  // 1. fits vor situational
  const statusRank = (s: PassiveFitStatus): number =>
    s === "fits" ? 0 : s === "situational" ? 1 : 2;
  const sDiff = statusRank(a.fit.status) - statusRank(b.fit.status);
  if (sDiff !== 0) return sDiff;

  // 2. Zahl der gestützten Skills (payoff & clear doppelt)
  if (b.weightedSkillCount !== a.weightedSkillCount) {
    return b.weightedSkillCount - a.weightedSkillCount;
  }

  // 3. Treffer auf primaryIdentity oder primaryDamage
  if (b.primaryGoalHits !== a.primaryGoalHits) {
    return b.primaryGoalHits - a.primaryGoalHits;
  }

  // 4. Zahl weiterer Profilziele
  if (b.otherGoalHits !== a.otherGoalHits) {
    return b.otherGoalHits - a.otherGoalHits;
  }

  // 5. weniger Nachteile, dann kleinere ID
  if (a.fit.drawbacks.length !== b.fit.drawbacks.length) {
    return a.fit.drawbacks.length - b.fit.drawbacks.length;
  }
  return a.fit.nodeId - b.fit.nodeId;
}

/** The English condition of a stat line, e.g. "if you've been Hit Recently". */
export function quoteCondition(
  text: string,
  conditions: readonly PassiveCondition[],
): string {
  const clause = (text.match(
    /\b(?:while|if|when|against|after|during|per(?!\s+second\b)|for\s+(?:each|every)|on\s+kill)\b.*$/i,
  ) ??
    // "... of each Elemental Damage Type you have been Hit with Recently"
    text.match(/\byou(?:'ve|\s+have)\b.*\brecently\b/i))?.[0];
  // In "Skills used while Readied have 10% increased ..." the condition ends before the effect.
  if (clause) return clause.replace(/^(while\s+Readied)\s.*$/i, "$1");
  const value = conditions.find((c) => c.value !== undefined)?.value ?? "";
  // Only the heading above the line says so.
  if (value === TRAPS_BY_STEALTH) return value;
  const start = text.toLowerCase().indexOf(value.toLowerCase());
  return start < 0 || value === ""
    ? text
    : text.slice(start, start + value.length);
}

/** Quotes what a stat line that only works at times depends on. */
export function quoteSituation(
  stats: readonly string[],
  { statIndex, conditions }: ParsedPassiveStatLine,
): string {
  return quoteCondition(
    getSentenceText(stats, statIndex),
    conditions.filter(({ state }) => state === "situational"),
  );
}

/** Why nobody can allocate the node yet. */
export const getLockedReason = (
  unlock: PassiveCondition | undefined,
): PassiveFitReason | undefined =>
  unlock?.state === "missing"
    ? {
        code: "passive.missingCondition",
        params: {
          kind: unlock.kind,
          ...(unlock.value !== undefined ? { value: unlock.value } : {}),
        },
      }
    : undefined;

/** `assessPassivesInSteps` in one go. Takes up to 200 milliseconds the first time. */
export function assessPassives(input: AssessPassivesInput): AssessPassivesResult {
  return finishSteps(assessPassivesInSteps(input));
}

/**
 * Evaluates all main-tree Notables & Keystones against the active BuildPlan's
 * skills, active support variants, macro combos, and profile priorities.
 */
export function* assessPassivesInSteps(
  input: AssessPassivesInput,
): Steps<AssessPassivesResult> {
  const { tree, buildPlan, catalog } = input;
  const getBuild = createChargeViews(input, (view) => {
    const profiles = buildSlotProfiles(buildPlan, catalog, tree, view);
    const traits = collectBuildTraits(input, view);
    const curatedBuild: CuratedBuild = {
      traits,
      slots: profiles.slots,
      focusTags: buildPlan.focusTags,
    };
    return { ...profiles, traits, curatedBuild };
  });
  // Weights and order are the same for every passive.
  const { slots } = getBuild({ stats: [] });
  const slotById = new Map<string, ResolvedSlotProfile>(
    slots.map((s) => [s.slot.id, s]),
  );
  const slotOrderById = new Map<string, number>(
    slots.map((s, idx) => [s.slot.id, idx]),
  );

  // Active macro combos (aggregated producer + consumer slots per mechanic)
  const macroCombos = analyzeMacroCombos(buildPlan, catalog);
  const comboByMechanic = new Map<
    MechanicTag,
    { readonly producerSlotIds: Set<string>; readonly consumerSlotIds: Set<string> }
  >();
  for (const link of macroCombos.links) {
    let agg = comboByMechanic.get(link.mechanic);
    if (!agg) {
      agg = { producerSlotIds: new Set(), consumerSlotIds: new Set() };
      comboByMechanic.set(link.mechanic, agg);
    }
    agg.producerSlotIds.add(link.producerSlotId);
    agg.consumerSlotIds.add(link.consumerSlotId);
  }

  // Effective primary priorities (explicit or deterministic fallback)
  const effectivePriorities = resolveBuildProfilePriorities(
    buildPlan.focusTags,
    buildPlan.profilePriorities,
  );
  const primaryGoalSet = new Set<string>();
  if (effectivePriorities.primaryIdentity.value) {
    primaryGoalSet.add(effectivePriorities.primaryIdentity.value);
  }
  if (effectivePriorities.primaryDamage.value) {
    primaryGoalSet.add(effectivePriorities.primaryDamage.value);
  }

  const fits = new Map<number, PassiveFit>();
  const rankedActive: RankedNodeEntry[] = [];
  const rankedWouldFit: RankedNodeEntry[] = [];

  yield;
  for (const rawNode of tree.dataset.nodes) {
    if (rawNode.kind !== "notable" && rawNode.kind !== "keystone") continue;
    if (rawNode.ascendancyName) continue;
    yield;

    const node = resolvePassiveNodeForClass(rawNode, buildPlan.meta.className);
    const { slots: viewedSlots, context, traits, curatedBuild } = getBuild(node);
    // The combos know the charges you gain, a source names the one from before the swap.
    const comboGains =
      getChargeView(node) === "source" ? macroCombos.chargeGains : NO_CHARGE_CHANGES;
    const unlockCond = evaluateNodeUnlockCondition(node, context);

    const effectiveLines = parsePassiveStatLines(node.stats, context);

    let sentences: readonly PassiveSentence[] | undefined;
    const getSentences = () =>
      (sentences ??= analyzePassiveSentences(node.stats, effectiveLines, traits));
    const reaches = (line: ParsedPassiveStatLine, { slot }: ResolvedSlotProfile) =>
      getSentences().some(
        (sentence) =>
          sentence.statIndexes.includes(line.statIndex) &&
          reachesSlot(sentence, slot.id, traits),
      );

    const drawbacks: number[] = [];
    const allConditions: PassiveCondition[] = [];
    if (unlockCond) {
      allConditions.push(unlockCond);
    }

    let hasAnyRecognizedLine = false;

    const metBenefits: PassiveSkillBenefit[] = [];
    const situationalBenefits: PassiveSkillBenefit[] = [];
    const blockedBenefits: PassiveSkillBenefit[] = [];
    const metComboMechanicsHit = new Set<MechanicTag>();
    const situationalComboMechanicsHit = new Set<MechanicTag>();
    const blockedComboMechanicsHit = new Set<MechanicTag>();
    const metSlotBenefitCounts = new Map<string, number>();
    const situationalSlotBenefitCounts = new Map<string, number>();
    const blockedSlotBenefitCounts = new Map<string, number>();

    for (const line of effectiveLines) {
      if (line.domain !== "unknown") {
        hasAnyRecognizedLine = true;
      }
      if (line.isDrawback) {
        drawbacks.push(line.statIndex);
        continue;
      }
      for (const c of line.conditions) {
        allConditions.push(c);
      }

      if (line.domain !== "offensive" || slots.length === 0) {
        continue;
      }

      // Determine line-level condition state
      const lineHasMissing = line.conditions.some((c) => c.state === "missing");
      const lineHasOpen = line.conditions.some((c) => c.state === "open");
      const lineHasSituational = line.conditions.some(
        (c) => c.state === "situational",
      );
      const lineBlocked = lineHasMissing || lineHasOpen;

      // Match this line against slots (max 1 benefit per slot per statIndex)
      const matchedSlotsForLine = new Set<string>();
      const targetBenefits = lineBlocked
        ? blockedBenefits
        : lineHasSituational
          ? situationalBenefits
          : metBenefits;
      const targetComboSet = lineBlocked
        ? blockedComboMechanicsHit
        : lineHasSituational
          ? situationalComboMechanicsHit
          : metComboMechanicsHit;
      const targetSlotCounts = lineBlocked
        ? blockedSlotBenefitCounts
        : lineHasSituational
          ? situationalSlotBenefitCounts
          : metSlotBenefitCounts;

      for (const slotProfile of viewedSlots) {
        let bestRole: "direct" | "enables" | "payoff" | undefined;
        for (const effect of line.offensiveEffects) {
          const role = matchLineEffectToSlot(line, effect, slotProfile, traits);
          if (!role || !reaches(line, slotProfile)) continue;

          if (effect.kind === "mechanic" && effect.mechanic && !effect.isGroupMember) {
            const [mechanic] = getGainedMechanics([effect.mechanic], comboGains);
            if (mechanic && comboByMechanic.has(mechanic)) targetComboSet.add(mechanic);
          }

          // Prefer enables/payoff over direct when a single stat line matches both
          if (
            !bestRole ||
            (bestRole === "direct" && (role === "enables" || role === "payoff"))
          ) {
            bestRole = role;
          }
        }

        if (bestRole && !matchedSlotsForLine.has(slotProfile.slot.id)) {
          matchedSlotsForLine.add(slotProfile.slot.id);
          targetBenefits.push({
            slotId: slotProfile.slot.id,
            skillId: slotProfile.skill.id,
            role: bestRole,
            statIndex: line.statIndex,
          });
          targetSlotCounts.set(
            slotProfile.slot.id,
            (targetSlotCounts.get(slotProfile.slot.id) ?? 0) + 1,
          );
        }
      }
    }

    const unlockBlocked = unlockCond !== undefined && unlockCond.state === "missing";

    // Determine status & effective benefits (blocked lines never inflate fits/situational)
    let status: PassiveFitStatus;
    let benefits: PassiveSkillBenefit[] = [];
    let comboMechanicsHit: ReadonlySet<MechanicTag> = new Set();
    let slotBenefitCounts: ReadonlyMap<string, number> = new Map();

    if (slots.length === 0) {
      status = hasAnyRecognizedLine ? "noFit" : "unknown";
    } else if (!unlockBlocked && metBenefits.length > 0) {
      status = "fits";
      benefits = metBenefits;
      comboMechanicsHit = metComboMechanicsHit;
      slotBenefitCounts = metSlotBenefitCounts;
    } else if (!unlockBlocked && situationalBenefits.length > 0) {
      status = "situational";
      benefits = situationalBenefits;
      comboMechanicsHit = situationalComboMechanicsHit;
      slotBenefitCounts = situationalSlotBenefitCounts;
    } else if (
      (unlockBlocked && (metBenefits.length > 0 || situationalBenefits.length > 0)) ||
      blockedBenefits.length > 0
    ) {
      status = "wouldFit";
      benefits =
        metBenefits.length > 0
          ? metBenefits
          : situationalBenefits.length > 0
            ? situationalBenefits
            : blockedBenefits;
      comboMechanicsHit =
        metBenefits.length > 0
          ? metComboMechanicsHit
          : situationalBenefits.length > 0
            ? situationalComboMechanicsHit
            : blockedComboMechanicsHit;
      slotBenefitCounts =
        metBenefits.length > 0
          ? metSlotBenefitCounts
          : situationalBenefits.length > 0
            ? situationalSlotBenefitCounts
            : blockedSlotBenefitCounts;
    } else if (!hasAnyRecognizedLine) {
      status = "unknown";
    } else {
      status = "noFit";
    }

    const curated = findReplacingEntry(tree.dataset, node);
    if (curated) {
      const { offense } = rateMainTreePassive(
        curated,
        node,
        {},
        curatedBuild,
        getLockedReason(unlockCond),
      );
      status = offense.status;
      benefits = [...offense.benefits];
      comboMechanicsHit = new Set();
      slotBenefitCounts = new Map(benefits.map(({ slotId }) => [slotId, 1]));
    }

    // Distinct supported skills & weighted count
    const distinctSlotIds = new Set<string>(benefits.map((b) => b.slotId));
    let weightedSkillCount = 0;
    for (const slotId of distinctSlotIds) {
      weightedSkillCount += slotById.get(slotId)?.weight ?? 1;
    }

    // The entry covers every line, and `fitsWhen` names the conditions.
    const dedupedConditions = dedupeConditions(
      curated ? (unlockCond ? [unlockCond] : []) : allConditions,
    );
    const benefitStatIndices = new Set<number>(
      curated ? [] : benefits.map((b) => b.statIndex),
    );
    const effectiveBenefitLines = effectiveLines.filter((l) =>
      benefitStatIndices.has(l.statIndex),
    );
    const matchedGoals =
      status === "fits" || status === "situational" || status === "wouldFit"
        ? collectMatchedFocusGoals(effectiveBenefitLines, buildPlan.focusTags)
        : [];

    let primaryGoalHits = 0;
    let otherGoalHits = 0;
    for (const goal of matchedGoals) {
      if (primaryGoalSet.has(goal)) {
        primaryGoalHits += 1;
      } else {
        otherGoalHits += 1;
      }
    }

    // Monotonic numeric score aligned with the 5-level sort order
    const statusScoreBase =
      status === "fits"
        ? 1_000_000
        : status === "situational"
          ? 500_000
          : status === "wouldFit"
            ? 100_000
            : 0;
    const score =
      statusScoreBase === 0
        ? 0
        : statusScoreBase +
          weightedSkillCount * 10_000 +
          primaryGoalHits * 1_000 +
          otherGoalHits * 100 -
          drawbacks.length * 10;

    // Language-neutral reasons
    const reasons: PassiveFitReason[] = [];
    if (status === "fits" || status === "situational") {
      if (comboMechanicsHit.size > 0) {
        for (const mech of [...comboMechanicsHit].sort()) {
          reasons.push({
            code: "passive.supportsCombo",
            params: { mechanic: mech },
          });
        }
      }
      if (distinctSlotIds.size > 0) {
        reasons.push({
          code: "passive.supportsSkills",
          params: { count: String(distinctSlotIds.size) },
        });
      }
      for (const goal of matchedGoals) {
        reasons.push({
          code: primaryGoalSet.has(goal)
            ? "passive.matchesPrimaryGoal"
            : "passive.matchesGoal",
          params: { goal },
        });
      }
      if (status === "situational" && !curated) {
        reasons.push({
          code: "passive.situational",
          params: { condition: quoteSituation(node.stats, effectiveBenefitLines[0]!) },
        });
      }
      // "Warcry Skills have ..." always helps, "Empowered Attacks deal ..." other skills at times.
      const alsoAtTimes = new Map<string, Set<string>>();
      for (const { slotId, statIndex } of curated ? [] : situationalBenefits) {
        if (distinctSlotIds.has(slotId)) continue;
        const condition = quoteSituation(
          node.stats,
          effectiveLines.find((line) => line.statIndex === statIndex)!,
        );
        const slotIds = alsoAtTimes.get(condition) ?? new Set();
        alsoAtTimes.set(condition, slotIds.add(slotId));
      }
      for (const [condition, slotIds] of alsoAtTimes) {
        reasons.push({
          code: "passive.alsoAtTimes",
          params: { slotIds: [...slotIds].join(), condition },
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
          code: "passive.missingCondition",
          params: {
            kind: missingCond?.kind ?? "state",
            ...(missingCond?.value !== undefined
              ? { value: missingCond.value }
              : {}),
          },
        });
      }
    }

    const fit: PassiveFit = {
      nodeId: node.id,
      status,
      benefits,
      matchedGoals,
      conditions: dedupedConditions,
      enemyStates:
        status === "fits" || status === "situational"
          ? collectEnemyStates(effectiveBenefitLines, context)
          : [],
      drawbacks,
      score,
      reasons,
    };

    fits.set(node.id, fit);

    const entry: RankedNodeEntry = {
      fit,
      weightedSkillCount,
      primaryGoalHits,
      otherGoalHits,
      comboMechanics: [...comboMechanicsHit].sort(),
      slotBenefitCounts,
    };

    if (status === "fits" || status === "situational") {
      rankedActive.push(entry);
    } else if (status === "wouldFit") {
      rankedWouldFit.push(entry);
    }
  }

  // Deterministic ranking
  rankedActive.sort(compareRankedEntries);
  rankedWouldFit.sort(compareRankedEntries);

  // Grouping (empty when no skills)
  const groups: PassiveGroup[] = [];
  if (slots.length > 0 && rankedActive.length > 0) {
    const comboBuckets = new Map<MechanicTag, number[]>();
    const multiSkillBucket: number[] = [];
    const skillBuckets = new Map<string, number[]>();

    const multiSkillThreshold = Math.max(2, Math.ceil(slots.length / 2));

    for (const entry of rankedActive) {
      // 1. Combo group (only if node supports a mechanic with both producer & consumer)
      if (entry.comboMechanics.length > 0) {
        const chosenMechanic = entry.comboMechanics[0]!;
        let bucket = comboBuckets.get(chosenMechanic);
        if (!bucket) {
          bucket = [];
          comboBuckets.set(chosenMechanic, bucket);
        }
        bucket.push(entry.fit.nodeId);
        continue;
      }

      // 2. Multi-skill group (at least half of active slots, minimum 2)
      if (entry.slotBenefitCounts.size >= multiSkillThreshold) {
        multiSkillBucket.push(entry.fit.nodeId);
        continue;
      }

      // 3. Strongest supported skill
      let bestSlotId: string | undefined;
      let bestWeight = -1;
      let bestCount = -1;
      let bestOrder = Number.MAX_SAFE_INTEGER;

      for (const [slotId, count] of entry.slotBenefitCounts) {
        const w = slotById.get(slotId)?.weight ?? 1;
        const order = slotOrderById.get(slotId) ?? Number.MAX_SAFE_INTEGER;
        if (
          w > bestWeight ||
          (w === bestWeight && count > bestCount) ||
          (w === bestWeight && count === bestCount && order < bestOrder)
        ) {
          bestSlotId = slotId;
          bestWeight = w;
          bestCount = count;
          bestOrder = order;
        }
      }

      if (bestSlotId) {
        let bucket = skillBuckets.get(bestSlotId);
        if (!bucket) {
          bucket = [];
          skillBuckets.set(bestSlotId, bucket);
        }
        bucket.push(entry.fit.nodeId);
      }
    }

    // Emit combo groups (sorted by node count desc, then mechanic asc)
    const sortedCombos = [...comboBuckets.entries()].sort(
      ([mechA, nodesA], [mechB, nodesB]) =>
        nodesB.length - nodesA.length || mechA.localeCompare(mechB, "en"),
    );
    for (const [mechanic, nodeIds] of sortedCombos) {
      const agg = comboByMechanic.get(mechanic);
      if (!agg) continue;
      groups.push({
        kind: "combo",
        mechanic,
        producerSlotIds: [...agg.producerSlotIds],
        consumerSlotIds: [...agg.consumerSlotIds],
        nodeIds,
      });
    }

    // Emit multiSkill group
    if (multiSkillBucket.length > 0) {
      groups.push({
        kind: "multiSkill",
        nodeIds: multiSkillBucket,
      });
    }

    // Emit single-skill groups in build slot order
    for (const slotProfile of slots) {
      const nodeIds = skillBuckets.get(slotProfile.slot.id);
      if (nodeIds && nodeIds.length > 0) {
        groups.push({
          kind: "skill",
          slotId: slotProfile.slot.id,
          nodeIds,
        });
      }
    }
  }

  return {
    fits,
    groups,
    wouldFit: rankedWouldFit.map((e) => e.fit.nodeId),
  };
}
