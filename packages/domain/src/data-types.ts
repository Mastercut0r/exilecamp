import type { CuratedPassive } from "./curated-passives.js";
import type { LocalizedText } from "./i18n.js";

export const GENERATED_DATA_SCHEMA_VERSION = 1 as const;

export const SUPPORT_INTENTS = [
  "damage",
  "clearAoe",
  "controlSynergy",
  "utilityDefense",
] as const;
export type SupportIntent = (typeof SUPPORT_INTENTS)[number];

export const MECHANIC_TAGS = [
  "ArmourBreak",
  "Bleed",
  "Blind",
  "Chill",
  "Corpse",
  "Curse",
  "Daze",
  "Detonate",
  "Electrocute",
  "Empower",
  "EnduranceCharge",
  "Exposure",
  "Freeze",
  "FrenzyCharge",
  "Glory",
  "Hinder",
  "Ignite",
  "Infusion",
  "Maim",
  "Mark",
  "Parried",
  "Pin",
  "Poison",
  "PowerCharge",
  "Rage",
  "Shock",
  "Stun",
] as const;
export type MechanicTag = (typeof MECHANIC_TAGS)[number];

export const SUPPORT_EFFECT_KINDS = [
  "moreDamage",
  "accuracy",
  "damageOverTime",
  "enemyDamageTaken",
  "projectileModifier",
  "reloadSpeed",
  "increasedDamage",
  "addedDamage",
  "gemLevel",
  "penetration",
  "crit",
  "moreSpeed",
  "increasedSpeed",
  "areaOfEffect",
  "additionalProjectiles",
  "chain",
  "fork",
  "pierce",
  "aftershock",
  "additionalHits",
  "additionalUses",
  "higherLimit",
  "fasterDetonation",
  "remnantEffect",
  "additionalRemnants",
  "remnantPickupRange",
  "remnantsForAllies",
  "remnantBuff",
  "ailmentBuildup",
  "armourBreak",
  "stunBuildup",
  "duration",
  "cooldownRecovery",
  "manaEfficiency",
  "leechRecovery",
  "defense",
  "trigger",
  "chargeGeneration",
  "comboPayoff",
] as const;
export type SupportEffectKind = (typeof SUPPORT_EFFECT_KINDS)[number];

export interface SupportEffectSummary {
  readonly kind: SupportEffectKind;
  readonly value?: number;
  readonly statId?: string;
  readonly label: string;
}

export const SUPPORT_DRAWBACK_KINDS = [
  "manaMultiplier",
  "lessDamage",
  "lessSpeed",
  "lessArea",
  "addedCooldown",
  "usageCondition",
  "cannotInflictAilment",
  "cannotDealDamageType",
  "consumesResource",
  "limitRestriction",
  "other",
] as const;
export type SupportDrawbackKind = (typeof SUPPORT_DRAWBACK_KINDS)[number];

export interface SupportDrawback {
  readonly kind: SupportDrawbackKind;
  readonly value?: number;
  readonly statId?: string;
  readonly label: string;
}

export const SCALING_GLOSSARY_CATEGORIES = [
  "multiplicative",
  "additive",
  "baseScaling",
  "mechanic",
  "tradeoff",
] as const;
export type ScalingGlossaryCategory =
  (typeof SCALING_GLOSSARY_CATEGORIES)[number];

export const SCALING_GLOSSARY_KEYS = [
  ...SUPPORT_EFFECT_KINDS,
  ...SUPPORT_DRAWBACK_KINDS,
  "reducedDamage",
  "reducedSpeed",
] as const;
export type ScalingGlossaryKey = (typeof SCALING_GLOSSARY_KEYS)[number];

export interface ScalingGlossaryEntry {
  readonly key: ScalingGlossaryKey;
  readonly category: ScalingGlossaryCategory;
  readonly title: LocalizedText;
  readonly summary: LocalizedText;
  readonly ruleOfThumb?: LocalizedText;
}

export interface IngameKeywordEntry {
  /** Canonical RePoE / PoE 2 KeywordPopups key (e.g. "Freeze", "AoESkill", "ArmourBreak"). */
  readonly id: string;
  /** Official PoE 2 keyword title (English baseline; extensible for future localization). */
  readonly term: LocalizedText;
  /** Official PoE 2 explanation text with normalized LF breaks and `[Key|Label]`/`[Key]` markup. */
  readonly description: LocalizedText;
}

export interface GeneratedDatasetMeta {
  readonly schemaVersion: typeof GENERATED_DATA_SCHEMA_VERSION;
  readonly sourceRepo: string;
  readonly sourceRef: string;
  readonly treeVersion: string;
}

export interface StatValue {
  readonly id: string;
  readonly value: number;
}

export interface SkillCoreEffectGroup {
  /** Optional statSet label (e.g. "Base", "Impact", "Explosion") for multi-phase skills. */
  readonly label?: string;
  /** Localized human-readable core effect lines (constant stats exact, scaling stats Lv. 1–20). */
  readonly lines: readonly LocalizedText[];
}

export type SkillPartConversionElement = "Cold" | "Fire" | "Lightning" | "Chaos";

export interface SkillPartPhysicalConversion {
  readonly element: SkillPartConversionElement;
  readonly percent: number;
}

export interface SkillPartMechanics {
  /** Optional PoB2 statSet label (e.g. "Buff", "Explosion", "Normal Strikes"). */
  readonly label?: string;
  /** False when this part explicitly deals no hit damage (`baseFlags.hit === false`, `base_deal_no_damage`, or `display_statset_no_hit_damage`). */
  readonly dealsHitDamage: boolean;
  /** True when this part explicitly deals damage over time (`base_*_damage_to_deal_per_minute` or `base_decay_to_inflict_per_minute`). */
  readonly dealsDamageOverTime?: true;
  /** Deterministic physical-to-elemental/chaos conversions declared on this statSet. */
  readonly physicalConversion?: readonly SkillPartPhysicalConversion[];
  /** Mechanics explicitly blocked on this skill part via `never_*` / `cannot_*` stats. */
  readonly blockedMechanics?: readonly MechanicTag[];
  /** Mechanics explicitly produced/inflicted by this skill part from structured stats. */
  readonly produces?: readonly MechanicTag[];
  /** Explicit freeze buildup signal on this part (`active_skill_hit_damage_freeze_multiplier_+%_final`). */
  readonly freezeBuildup?: "none" | "possible";
  /** True when this part can freeze enemies Primed for Freeze (`has_freeze_cull`). */
  readonly freezesPrimed?: true;
}

export interface MetaSocketRules {
  /** PoB2 hidden support effect ID governing socketed active skills (e.g. "SupportWolfPouncePlayer"). */
  readonly supportEffectId: string;
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT required on socketed active skills. */
  readonly requireSkillTypes: readonly string[];
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT excluded on socketed active skills. */
  readonly excludeSkillTypes: readonly string[];
  /** Additional SkillTypes granted to socketed active skills (e.g. Triggered, Aura, UsedByTotem). */
  readonly addSkillTypes: readonly string[];
}

/**
 * A further active skill granted by the same gem that PoB2 models as its own
 * effect (e.g. Lunar Blessing's Moonbeam). It shares the gem's level and is
 * supported independently of the main skill.
 */
export interface SecondarySkillDefinition {
  /** PoB2 effect ID, also the key into `skill-levels.json`. */
  readonly effectId: string;
  readonly name: string;
  /** Display name without `{0}` placeholders. Absent if the game shows none. */
  readonly localizedName?: LocalizedText;
  readonly skillTypes: readonly string[];
  readonly castTime?: number;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
  readonly skillParts?: readonly SkillPartMechanics[];
}

export interface SkillDefinition {
  readonly id: string;
  readonly name: string;
  readonly localizedName: LocalizedText;
  readonly gemId: string;
  readonly grantedEffectId: string;
  /** Relative WebP icon path resolved via RePoE PoE 2 CDN (e.g. Art/2DArt/SkillIcons/4k/...webp). */
  readonly iconPath?: string;
  readonly gemType: string;
  readonly tier: number;
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly weaponRequirements: readonly string[];
  readonly tags: readonly string[];
  readonly tagString: string;
  readonly skillTypes: readonly string[];
  readonly description: string;
  readonly castTime?: number;
  readonly baseManaCost?: number;
  readonly spiritReservation?: number;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
  /** Structured per-statSet mechanics extracted deterministically from PoB2 statSets. */
  readonly skillParts?: readonly SkillPartMechanics[];
  /** Further active skills of this gem in PoB2 order, without support effects. */
  readonly secondarySkills?: readonly SecondarySkillDefinition[];
  /** A timed Chaos DoT and Decay in the same stat set. */
  readonly timedChaosDoT?: true;
  /** Verified launch pattern from complete PoB stat sets, before display deduplication. */
  readonly projectileLaunch?:
    | { readonly kind: "fireInfusionRing"; readonly fixedFirebolts: number }
    | { readonly kind: "coldInfusionNova" };
  /**
   * Localized mechanical core effects extracted from PoB2 statSets and translated
   * via official PoE 2 stat descriptions (constant stats + Lv. 1–20 scaling ranges).
   */
  readonly coreEffects?: readonly SkillCoreEffectGroup[];
  /** Localized additional effects granted at 20% gem quality. */
  readonly qualityEffects?: readonly LocalizedText[];
  /** Mechanics reliably produced/applied by this skill (auto + curated). */
  readonly produces: readonly MechanicTag[];
  /** Mechanics consumed or required as payoff by this skill (auto + curated). */
  readonly consumes: readonly MechanicTag[];
  /**
   * Present on Meta skills (e.g. Pounce, Hand of Chayula, Blasphemy, Cast on Critical)
   * that allow socketing compatible active skills into their gem sockets.
   */
  readonly metaSocketRules?: MetaSocketRules;
  readonly curatedNotes?: LocalizedText;
  readonly isCurated: boolean;
}

export interface SupportDefinition {
  readonly id: string;
  readonly name: string;
  readonly localizedName: LocalizedText;
  readonly gemId: string;
  readonly grantedEffectId: string;
  /** Relative WebP icon path resolved via RePoE PoE 2 CDN (e.g. Art/2DArt/SkillIcons/Support/4k/...webp). */
  readonly iconPath?: string;
  readonly gemFamily: string;
  readonly tier: number;
  readonly isLineage: boolean;
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly tags: readonly string[];
  readonly tagString: string;
  readonly description: string;
  readonly localizedDescription?: LocalizedText;
  readonly manaMultiplier: number;
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT (order is significant). */
  readonly requireSkillTypes: readonly string[];
  /** Postfix/RPN expression of SkillType names + AND/OR/NOT (order is significant). */
  readonly excludeSkillTypes: readonly string[];
  readonly addSkillTypes: readonly string[];
  readonly ignoreMinionTypes: boolean;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
  /** High-level player intent categories for discovery & filtering. */
  readonly intents: readonly SupportIntent[];
  /** Transparent, structured positive effects used by the variant comparison engine. */
  readonly effects: readonly SupportEffectSummary[];
  /** Explicit costs, penalties, and behavioral restrictions. */
  readonly drawbacks: readonly SupportDrawback[];
  /** Additional mechanics this support enables a skill to produce. */
  readonly addsProduces: readonly MechanicTag[];
  /** Additional mechanics this support causes a skill to consume. */
  readonly addsConsumes: readonly MechanicTag[];
  /**
   * Optional mechanic prerequisites required to trigger this support's effect
   * (e.g. `["Stun"]` for Enduring Impact's "on Heavy Stun", `["ArmourBreak"]`
   * for Break Endurance's "on Full Armour Break", `["Freeze"]` for Cold Exposure).
   */
  readonly triggerMechanics?: readonly MechanicTag[];
  readonly feelSummary?: LocalizedText;
  readonly curatedNotes?: LocalizedText;
  readonly isCurated: boolean;
}

export type PassiveNodeKind =
  | "small"
  | "notable"
  | "keystone"
  | "jewel"
  | "classStart"
  | "ascendancy"
  | "ascendancyStart";

export interface PassiveUnlock {
  readonly ascendancyName?: string;
  /** Alle Knoten müssen geskillt sein. */
  readonly nodeIds: readonly number[];
}

export interface PassiveClassVariant {
  readonly name?: string;
  readonly localizedName?: LocalizedText;
  readonly stats?: readonly string[];
  /** Dateiname unter /passive-icons/, z. B. "avoidchilling.png" */
  readonly iconFile?: string;
}

/** One of several options of a passive node, of which the player picks one. */
export interface PassiveChoice {
  /** PoB2 effect ID, or the node ID if `ownNode` is set. */
  readonly id: number;
  /**
   * The option is a node of its own next to the choice node and also stands in `nodes`. Without it
   * the option has no node, and its name and stats replace those of the choice node.
   */
  readonly ownNode?: true;
  readonly name: string;
  readonly localizedName?: LocalizedText;
  readonly stats: readonly string[];
  /** Dateiname unter /passive-icons/, z. B. "avoidchilling.png" */
  readonly iconFile?: string;
}

/** The node only exists while a certain option of another node is chosen. */
export interface PassiveChoiceRequirement {
  /** The node with the `choices`. */
  readonly nodeId: number;
  /**
   * `PassiveChoice.id` of that option. Without it the node is a placeholder that the game shows
   * while nothing is chosen. It can never be allocated.
   */
  readonly choiceId?: number;
}

/** Who gets the effect. Without an actor it is the player. */
export type PassiveStatEffectActor = "minion" | "enemy" | "allies";

/** One modifier that PoB2 reads from a stat line. */
export interface PassiveStatEffect {
  /** PoB2 name, e.g. "EnemyFreezeBuildup". Its meaning is defined in `passive-stat-effects.ts`. */
  readonly name: string;
  /** PoB2 modifier type, e.g. "INC", "MORE", "BASE" or "FLAG". */
  readonly type: string;
  readonly value: number | boolean;
  readonly actor?: PassiveStatEffectActor;
  /** Gem levels and quality, e.g. "level:cold", or the damage of explosions, e.g. "explode:fire". */
  readonly keyword?: string;
  /** Only for explosions: percent of the enemy's Life dealt as damage. `value` is their chance. */
  readonly lifePercent?: number;
  /** Names of PoB2's ModFlags and KeywordFlags, e.g. "Attack" or "Poison". */
  readonly flags?: readonly string[];
  /** The skill needs all of these types. */
  readonly skillTypes?: readonly string[];
  readonly excludedSkillTypes?: readonly string[];
  /** Only this one skill, e.g. "Parry". */
  readonly skillName?: string;
}

export interface PassiveNode {
  readonly id: number;
  readonly name: string;
  readonly localizedName?: LocalizedText;
  readonly kind: PassiveNodeKind;
  readonly stats: readonly string[];
  /** Symmetrized, sorted adjacency list of connected passive node IDs. */
  readonly neighbors: readonly number[];
  readonly x: number;
  readonly y: number;
  readonly ascendancyName?: string;
  /** Notable of an ascendancy. Its `kind` stays "ascendancy", main-tree notables have "notable". */
  readonly ascendancyNotable?: true;
  readonly classesStart?: readonly string[];
  readonly anointOnly?: true;
  readonly recipe?: readonly string[];
  readonly decorative?: true;
  readonly unlock?: PassiveUnlock;
  /** Variants the game picks by class or ascendancy (e.g. "Abyssal Lich"), not the player. */
  readonly classVariants?: Readonly<Record<string, PassiveClassVariant>>;
  /** Options the player picks from, only for ascendancy nodes. */
  readonly choices?: readonly PassiveChoice[];
  /** Only for ascendancy nodes, e.g. "Deadly Current" (Master at Arms) needs Brinerot. */
  readonly choiceRequirement?: PassiveChoiceRequirement;
  /** Costs no ascendancy point. Free quest rewards outside the ascendancies are not marked. */
  readonly freeAllocate?: true;
  /** At most one of the connected nodes with this mark per weapon set, e.g. "Weapon Mastery: Ruin". */
  readonly onePerWeaponSet?: true;
  /** Dateiname unter /passive-icons/, z. B. "avoidchilling.png" */
  readonly iconFile?: string;
}

export interface PassiveClassDefinition {
  readonly name: string;
  readonly startNodeId: number;
  readonly ascendancies: readonly string[];
}

export interface PassiveTreeBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** Skill that a passive grants and that PoB2 does not know. Only its name and text are known. */
export interface DescribedSkill {
  readonly name: string;
  readonly localizedName: LocalizedText;
  readonly localizedDescription: LocalizedText;
}

export interface GeneratedSkillsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly skillTypes: readonly string[];
  readonly skills: readonly SkillDefinition[];
  /** From `data/curated/granted-skills.yaml`, sorted by name. */
  readonly describedSkills?: readonly DescribedSkill[];
  /**
   * Skill ID -> German description of the game. Explained terms stand as `[Id|label]`. Skills without
   * a certain counterpart are missing. Only for display, all rules read `SkillDefinition.description`.
   */
  readonly germanDescriptions?: Readonly<Record<string, string>>;
}

/**
 * A value per gem level: a plain number when it never changes, otherwise one
 * entry per level starting at gem level 1.
 */
export type LevelSeries = number | readonly number[];

export interface SkillLevelStat {
  readonly id: string;
  readonly values: LevelSeries;
}

export interface SkillLevelPart {
  /** PoB2 statSet label, matching `SkillPartMechanics.label`. */
  readonly label?: string;
  /** Attack damage as a factor of weapon damage (1.25 = 125%). */
  readonly damageMultiplier?: LevelSeries;
  /** Stats that carry a value in the level table, one entry per ID, in PoB2 order. */
  readonly stats: readonly SkillLevelStat[];
}

export interface SkillLevelTable {
  readonly effectId: string;
  /** Highest gem level in the data. Fixed-level skills only have constant values. */
  readonly maxLevel: number;
  readonly cooldownSeconds?: LevelSeries;
  readonly storedUses?: LevelSeries;
  readonly manaCost?: LevelSeries;
  /** More or less attack speed than the weapon (-25 = 75% of its speed). */
  readonly attackSpeedModifierPercent?: LevelSeries;
  readonly parts: readonly SkillLevelPart[];
}

export interface GeneratedSkillLevelsDataset {
  readonly meta: GeneratedDatasetMeta;
  /** One table per main or secondary skill effect, sorted by `effectId`. */
  readonly tables: readonly SkillLevelTable[];
}

export interface GeneratedSupportsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly supports: readonly SupportDefinition[];
}

export interface GeneratedTreeDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly classes: readonly PassiveClassDefinition[];
  readonly bounds: PassiveTreeBounds;
  readonly nodes: readonly PassiveNode[];
  /**
   * Stat line -> what PoB2 reads from it, for notables and keystones of the main tree and for all
   * ascendancy nodes. Only lines that PoB2 interprets completely. A sentence over several lines has
   * one entry, joined with spaces as `splitStatSentences` returns it.
   */
  readonly statEffects?: Readonly<Record<string, readonly PassiveStatEffect[]>>;
  /**
   * "Grants Skill: …" line of an ascendancy node -> ID in the skill catalog. Lines without a
   * catalog entry are missing.
   */
  readonly grantedSkills?: Readonly<Record<string, string>>;
  /**
   * English stat line of a node, class variant, or option -> the German text of the game. Explained
   * terms stand as `[Id|label]`. Also has the conditions that the planner quotes, e.g. "while
   * Surrounded". Lines without a certain counterpart are missing. Only for display, all ratings
   * read the English lines.
   */
  readonly germanStatTexts?: Readonly<Record<string, string>>;
  /** From `data/curated/passives.yaml`, sorted by node ID and name. */
  readonly curatedPassives?: readonly CuratedPassive[];
}

export interface GeneratedScalingGlossaryDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly entries: readonly ScalingGlossaryEntry[];
}

export interface GeneratedKeywordsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly sourceRepo: string;
  readonly sourceRef: string;
  readonly entries: readonly IngameKeywordEntry[];
}

export const PROFILE_RULE_KINDS = ["typicalAilmentSource"] as const;
export type ProfileRuleKind = (typeof PROFILE_RULE_KINDS)[number];

export const PROFILE_RULE_APPLICATION_MODES = [
  "hitContribution",
  "explicitChanceRequired",
] as const;
export type ProfileRuleApplicationMode =
  (typeof PROFILE_RULE_APPLICATION_MODES)[number];

export const PROFILE_RULE_PROVENANCE_SOURCES = [
  "poe2Keywords",
  "pob2GameData",
  "curatedGameplay",
] as const;
export type ProfileRuleProvenanceSource =
  (typeof PROFILE_RULE_PROVENANCE_SOURCES)[number];

export interface ProfileRuleProvenance {
  /** Primary verifiable evidence source type for this rule. */
  readonly source: ProfileRuleProvenanceSource;
  /** Official PoE 2 keyword IDs from `keywords.json` documenting the rule (deterministically sorted). */
  readonly keywordIds: readonly string[];
  /** Optional support IDs from `supports.json` illustrating explicit or alternative paths (deterministically sorted). */
  readonly exampleSupportIds?: readonly string[];
  /** Short audit note summarizing what was verified against the supported game data. */
  readonly note: string;
}

export interface ProfileRule {
  /** Stable, diff-friendly rule identifier (e.g. "ailment-source-shock"). */
  readonly id: string;
  /** Declarative rule category (no executable expressions or free deny lists). */
  readonly kind: ProfileRuleKind;
  /** Target focus tag ID from `FOCUS_TAG_CATALOG` (e.g. "Shock", "Poison"). */
  readonly targetFocusTag: string;
  /** Optional linked mechanic tag from `MECHANIC_TAGS` so analyzers can match explicit skill/support producers. */
  readonly mechanicTag?: MechanicTag;
  /**
   * Non-empty OR-list of typical source focus tag IDs from `FOCUS_TAG_CATALOG`
   * (e.g. `["Lightning"]` for Shock, `["Chaos", "Physical"]` for Poison).
   * Represents typical paths only — never exclusive requirements or proof of reliable application.
   */
  readonly typicalSourceFocusTags: readonly string[];
  /**
   * How the typical damage type relates to applying the ailment in PoE 2:
   * - `"hitContribution"`: hits of the typical damage type contribute to buildup/chance,
   *   but a damage focus tag alone does not guarantee reliable application.
   * - `"explicitChanceRequired"`: hits only scale ailment magnitude; inflicting the ailment
   *   always requires an explicit chance/application source.
   */
  readonly applicationMode: ProfileRuleApplicationMode;
  /**
   * Indicates that explicit mechanic evidence (such as a skill's `produces` or a support's
   * `addsProduces` matching `mechanicTag`, or an alternative conversion/ground effect)
   * takes precedence over the typical damage-tag heuristic.
   */
  readonly allowAlternativeSources: boolean;
  /** Bilingual player-facing explanation of the typical path, limits, and alternative sources. */
  readonly rationale: LocalizedText;
  /** Auditable domain provenance referencing verified game data. */
  readonly provenance: ProfileRuleProvenance;
}

export interface GeneratedProfileRulesDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly rules: readonly ProfileRule[];
}
