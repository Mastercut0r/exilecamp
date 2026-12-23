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
  "accuracy",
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
  readonly classesStart?: readonly string[];
  readonly anointOnly?: true;
  readonly recipe?: readonly string[];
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

export interface GeneratedSkillsDataset {
  readonly meta: GeneratedDatasetMeta;
  readonly skillTypes: readonly string[];
  readonly skills: readonly SkillDefinition[];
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
