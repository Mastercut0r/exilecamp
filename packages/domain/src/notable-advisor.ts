import {
  getActiveSupportVariant,
  type BuildPlan,
} from "./build-plan.js";
import type { ComboCatalog } from "./combo-graph.js";
import type {
  GeneratedTreeDataset,
  PassiveNode,
  PassiveUnlock,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

export const NOTABLE_GOAL_CATEGORIES = [
  "damage",
  "synergyAilments",
  "defense",
  "utilityAoeSpeed",
] as const;
export type NotableGoalCategory = (typeof NOTABLE_GOAL_CATEGORIES)[number];

export interface NotableGoalCategoryMeta {
  readonly id: NotableGoalCategory;
  readonly label: LocalizedText;
}

export const NOTABLE_GOAL_CATEGORY_META: readonly NotableGoalCategoryMeta[] = [
  {
    id: "damage",
    label: { en: "Damage", de: "Schaden" },
  },
  {
    id: "synergyAilments",
    label: { en: "Synergy & Ailments", de: "Synergie & Ailments" },
  },
  {
    id: "defense",
    label: { en: "Defense", de: "Defensive" },
  },
  {
    id: "utilityAoeSpeed",
    label: { en: "AoE / Speed / Utility", de: "AoE / Speed / Komfort" },
  },
] as const;

const GOAL_META_BY_ID: ReadonlyMap<
  NotableGoalCategory,
  NotableGoalCategoryMeta
> = new Map(NOTABLE_GOAL_CATEGORY_META.map((meta) => [meta.id, meta]));

export function getNotableGoalCategoryLabel(
  category: NotableGoalCategory,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const meta = GOAL_META_BY_ID.get(category);
  if (!meta) return category;
  return resolveLocalizedText(meta.label, locale) ?? meta.id;
}

export type NotableSortBy = "efficiency" | "relevance" | "distance";

export interface WeightedAdvisorTag {
  readonly tag: string;
  readonly weight: number;
}

export interface NotableAdvisorTagInput {
  /** Explicit focus or scaling tags (e.g. `BuildPlan.focusTags` or custom tags). */
  readonly tags?: readonly string[];
  /** Optional `BuildPlan` used to derive `focusTags`, skill tags, `className`, and `importedNodeIds`. */
  readonly buildPlan?: BuildPlan;
  /** Optional skill/support catalog (used when extracting tags from `buildPlan.skillSlots`). */
  readonly catalog?: ComboCatalog;
  /** Optional single slot ID inside `buildPlan` to focus scaling tags on one skill. */
  readonly slotId?: string;
  /**
   * Whether `buildPlan.focusTags` are merged when `slotId` is specified.
   * Defaults to `true` for build-wide queries and `false` for single-slot queries.
   */
  readonly includeBuildFocusTags?: boolean;
  /** Optional explicit skill definitions (when querying without a full `BuildPlan`). */
  readonly skills?: readonly SkillDefinition[];
  /** Optional explicit support definitions (adds `addsProduces` / `addsConsumes` mechanics). */
  readonly supports?: readonly SupportDefinition[];
}

export interface ResolvedAdvisorTags {
  readonly weightedTags: readonly WeightedAdvisorTag[];
  readonly tags: readonly string[];
}

export interface PassiveTreeBfsOptions {
  readonly allocatedNodeIds?: readonly number[];
  readonly plannedNodeIds?: readonly number[];
  readonly className?: string;
  readonly ascendancyName?: string;
  readonly startNodeId?: number;
}

export interface PassiveTreeBfsPath {
  readonly anchorNodeId: number;
  readonly pathNodeIds: readonly number[];
}

export interface PassiveTreeBfsResult {
  /** Sorted, deduplicated distance-0 BFS seed node IDs. */
  readonly sourceNodeIds: readonly number[];
  /** Total number of nodes visited (including sources). */
  readonly reachableCount: number;
  /** Exact passive point distance from the nearest source (`0` for sources, `undefined` if unreachable). */
  readonly getDistance: (nodeId: number) => number | undefined;
  /** Reconstructs the shortest path for a reachable node (`pathNodeIds.length === distance`). */
  readonly getPath: (nodeId: number) => PassiveTreeBfsPath | undefined;
}

export interface NotableAdvisorQuery
  extends NotableAdvisorTagInput,
    PassiveTreeBfsOptions {
  /** Optional maximum passive point distance (inclusive) for reachable recommendations. */
  readonly maxDistance?: number;
  /** Optional goal category filter (matches targets with at least one matching category). */
  readonly goalCategories?: readonly NotableGoalCategory[];
  /** Optional target kind filter for reachable recommendations. Defaults to `"all"`. */
  readonly nodeKind?: "all" | "notable" | "keystone";
  /** If true, omits targets with `relevanceScore === 0`. Defaults to `false`. */
  readonly onlyRelevant?: boolean;
  /** Primary sort order for reachable recommendations. Defaults to `"efficiency"`. */
  readonly sortBy?: NotableSortBy;
  /** Optional maximum number of reachable recommendations to return. */
  readonly limit?: number;
}

export interface NotableRecommendation {
  readonly node: PassiveNode;
  readonly nodeId: number;
  readonly kind: "notable" | "keystone";
  /** Exact minimum number of newly allocated passive points (`>= 1`). */
  readonly distance: number;
  /**
   * Ordered node IDs to allocate along the shortest path (first new step -> target `nodeId`).
   * Always satisfies `pathNodeIds.length === distance`.
   */
  readonly pathNodeIds: readonly number[];
  /** Already allocated / planned / class-start node ID where `pathNodeIds` attaches. */
  readonly anchorNodeId: number;
  /** Transparent relevance score against the active build/skill tags (`>= 0`). */
  readonly relevanceScore: number;
  /** Efficiency (`relevanceScore / distance`), rounded to 3 decimal places. */
  readonly efficiency: number;
  /** Canonical scaling tags that matched this node's stats. */
  readonly matchedTags: readonly string[];
  /** Goal categories inferred from this node's stats. */
  readonly goalCategories: readonly NotableGoalCategory[];
}

export interface AnointOnlyRecommendation {
  readonly node: PassiveNode;
  readonly nodeId: number;
  /** Liquid Emotion oil recipe required to anoint this notable. */
  readonly recipe: readonly string[];
  /** Transparent relevance score against the active build/skill tags (`>= 0`). */
  readonly relevanceScore: number;
  /** Canonical scaling tags that matched this node's stats. */
  readonly matchedTags: readonly string[];
  /** Goal categories inferred from this node's stats. */
  readonly goalCategories: readonly NotableGoalCategory[];
}

export interface NotableAdvisorResult {
  /** Sorted, deduplicated distance-0 BFS seed node IDs. */
  readonly sourceNodeIds: readonly number[];
  /** Ordered canonical scaling tags used for relevance scoring. */
  readonly activeTags: readonly string[];
  /** Total reachable, unallocated main-tree notables + keystones before filtering/limiting. */
  readonly totalReachableTargets: number;
  /** Ranked reachable main-tree notables and keystones with shortest paths. */
  readonly recommendations: readonly NotableRecommendation[];
  /** Anoint-only notables (`anointOnly: true`) evaluated separately with their recipes. */
  readonly anointOnly: readonly AnointOnlyRecommendation[];
}

interface TargetEntry {
  readonly denseIndex: number;
  readonly node: PassiveNode;
  readonly statsLower: readonly string[];
  readonly goalCategories: readonly NotableGoalCategory[];
}

interface ClassTargetView {
  readonly reachableTargets: readonly TargetEntry[];
  readonly anointOnlyTargets: readonly TargetEntry[];
  readonly reachableTagScoreCache: Map<string, Float32Array>;
  readonly anointTagScoreCache: Map<string, Float32Array>;
}

interface InternalTreeIndex {
  readonly dataset: GeneratedTreeDataset;
  readonly nodes: readonly PassiveNode[];
  readonly nodeCount: number;
  readonly idToIndex: ReadonlyMap<number, number>;
  readonly classStartByLowerName: ReadonlyMap<string, number>;
  /** Flat CSR-like adjacency arrays for allocation-free BFS. */
  readonly neighborOffsets: Int32Array;
  readonly neighborIndices: Int32Array;
  /** 1 for `classStart`, `ascendancy`, `ascendancyStart`, and `decorative` (never stepped into during BFS). */
  readonly blockedForTraversal: Uint8Array;
  /** 1 for `ascendancy` and `ascendancyStart` (never seeded into BFS). */
  readonly isAscendancy: Uint8Array;
  /** 1 for `classStart`. */
  readonly isClassStart: Uint8Array;
  /** 1 for `decorative` (`isOnlyImage`) nodes (never seeded into BFS). */
  readonly isDecorative: Uint8Array;
  /** Cached target views keyed by normalized class name (`""` for default/base). */
  readonly targetViewsByClass: Map<string, ClassTargetView>;
  /** Pre-collected dense indices of all notable & keystone nodes. */
  readonly targetNodeIndices: readonly number[];
}

export interface PassiveTreeIndex {
  readonly dataset: GeneratedTreeDataset;
  readonly nodeCount: number;
  readonly classStartByName: ReadonlyMap<string, number>;
  readonly getNodeById: (nodeId: number) => PassiveNode | undefined;
  readonly getClassStartNodeId: (className: string) => number | undefined;
}

const INTERNAL_BY_PUBLIC_INDEX = new WeakMap<
  PassiveTreeIndex,
  InternalTreeIndex
>();
const CACHED_INDEX_BY_DATASET = new WeakMap<
  GeneratedTreeDataset,
  PassiveTreeIndex
>();

interface TagMatchRule {
  readonly primary: RegExp;
  readonly secondary?: RegExp;
  /** If a stat line matches `excludeLine`, this tag rule ignores that stat line. */
  readonly excludeLine?: RegExp;
}

const GOAL_DAMAGE_RE =
  /\b(?:damage|critical|penetrates?|extra damage|attack speed|cast speed|skill speed|aftershock|exposure|impale|culling|overwhelm|bleeding|ignite|poison|shock|armour break|broken armour|rage|ancestrally boosted|damage over time)\b/i;

const GOAL_DAMAGE_DEFENSE_ONLY_RE =
  /\b(?:damage taken|damage reduction|applies to elemental damage|damage from hits|damage recoup|prevented)\b/i;

const GOAL_SYNERGY_AILMENTS_RE =
  /\b(?:freeze|frozen|chill|ignite|ignited|flammability|shock|shocked|electrocute|bleed|bleeding|poison|ailment|stun|heavy stun|immobilis|armour break|broken armour|break\b[^,]*\barmour|exposure|curse|mark|blind|maim|pin|daze|hinder|rage|power charge|frenzy charge|endurance charge|charge|corpse|detonate|wither|presence|intimidate|infusion|glory|parry|parried|companion|warcry|warcries|totem|minion)\b/i;

const GOAL_DEFENSE_RE =
  /\b(?:maximum life|life regeneration|life recovery|life leech|life on kill|life flask|armour|evasion|deflect|energy shield|block|resistance|resistances|chaos resistance|elemental resistance|stun threshold|ailment threshold|physical damage reduction|less damage taken|damage taken|recoup|ward|nightguard|guard|suppress|cannot be stunned|unaffected by|immune to)\b/i;

const GOAL_DEFENSE_PENETRATION_RE =
  /\b(?:penetrates?|enemy\b[^,]*\bresistances?|exposure|armour break|broken armour|break\b[^,]*\barmour)\b/i;

const GOAL_UTILITY_AOE_SPEED_RE =
  /\b(?:area of effect|movement speed|attack speed|cast speed|skill speed|cooldown|duration|mana|spirit|flask|projectile speed|additional projectile|chain|fork|pierce|range|accuracy|attribute|strength|dexterity|intelligence|sprinting|travel|reservation|efficiency|charm|skill slots|presence area|light radius)\b/i;

const STAT_LINE_NEGATION_RE =
  /\b(?:cannot inflict|never deal|cannot deal|cannot cause|cannot gain)\b/i;

const TAG_MATCH_RULES: Readonly<Record<string, TagMatchRule>> = {
  // Archetype & Form
  Shapeshift: {
    primary: /\b(?:shapeshift|shapeshifted|talisman|animal form)\b/i,
    secondary: /\b(?:beast|bear|wolf|wyvern)\b/i,
  },
  Bear: {
    primary: /\bbear\b/i,
  },
  Wolf: {
    primary: /\bwolf\b/i,
  },
  Wyvern: {
    primary: /\bwyvern\b/i,
  },
  Minion: {
    primary: /\bminions?\b/i,
    secondary: /\b(?:companions?|allies|reviv)\b/i,
  },
  Totem: {
    primary: /\btotems?\b/i,
  },
  Warcry: {
    primary: /\b(?:warcry|warcries|exerted)\b/i,
  },
  Companion: {
    primary: /\bcompanions?\b/i,
    secondary: /\b(?:minions?|allies|presence)\b/i,
  },

  // Damage Types
  Physical: {
    primary: /\bphysical\b/i,
  },
  Fire: {
    primary: /\bfire\b/i,
    secondary:
      /\b(?:elemental damage(?! taken)|elemental penetration|penetrates?[^,]*elemental|elemental ailments?|ignite|ignited|flammability)\b/i,
    excludeLine: /\b(?:non-fire|applies to elemental damage)\b/i,
  },
  Cold: {
    primary: /\bcold\b/i,
    secondary:
      /\b(?:elemental damage(?! taken)|elemental penetration|penetrates?[^,]*elemental|elemental ailments?|freeze|frozen|chill)\b/i,
    excludeLine: /\b(?:non-cold|applies to elemental damage)\b/i,
  },
  Lightning: {
    primary: /\blightning\b/i,
    secondary:
      /\b(?:elemental damage(?! taken)|elemental penetration|penetrates?[^,]*elemental|elemental ailments?|shock|shocked|electrocute)\b/i,
    excludeLine: /\b(?:non-lightning|applies to elemental damage)\b/i,
  },
  Chaos: {
    primary: /\bchaos\b/i,
    secondary: /\b(?:poison|wither)\b/i,
  },

  // Playstyle
  Attack: {
    primary: /\battacks?\b/i,
    secondary: /\b(?:weapons?|martial|accuracy|skill speed)\b/i,
  },
  Melee: {
    primary: /\bmelee\b/i,
    secondary: /\b(?:attack damage|attack speed|attacks? deal|martial weapon)\b/i,
    excludeLine: /\b(?:bow|crossbow|ranged|projectile|spear|wand|spell)\b/i,
  },
  Ranged: {
    primary: /\b(?:ranged|bows?|crossbows?)\b/i,
    secondary: /\b(?:projectiles?|spears?|quiver)\b/i,
  },
  Spell: {
    primary: /\b(?:spells?|cast speed)\b/i,
    secondary: /\b(?:wand|staff|focus|arcane)\b/i,
  },
  Projectile: {
    primary: /\bprojectiles?\b/i,
    secondary: /\b(?:chain|fork|pierce|bows?|crossbows?)\b/i,
  },
  Area: {
    primary: /\b(?:area of effect|area damage|area skills?|area hits?)\b/i,
    secondary: /\b(?:nova|aftershock|presence area)\b/i,
  },
  Slam: {
    primary: /\b(?:slams?|aftershock)\b/i,
    secondary: /\b(?:area damage|area of effect|heavy stun|ancestrally boosted)\b/i,
  },
  Strike: {
    primary: /\bstrikes?\b/i,
    secondary: /\bmelee\b/i,
  },
  Channelling: {
    primary: /\bchannell(?:ing|ed)\b/i,
  },
  DoT: {
    primary: /\b(?:damage over time|damaging ailments?|decay)\b/i,
    secondary: /\b(?:bleeding|poison|ignite)\b/i,
  },
  Crit: {
    primary: /\bcritical\b/i,
    excludeLine: /\b(?:never deal critical|cannot deal critical|reduced critical|extra damage from critical)\b/i,
  },
  Duration: {
    primary: /\b(?:skill effect duration|buff.*duration|debuff.*duration|ailment.*duration|duration)\b/i,
  },
  Trigger: {
    primary: /\b(?:trigger|triggered|invocation|invoked|meta skills?|energy)\b/i,
  },
  Aura: {
    primary: /\b(?:auras?|presence|spirit)\b/i,
  },
  Hazard: {
    primary: /\b(?:hazards?|grenades?|traps?)\b/i,
  },
  Banner: {
    primary: /\bbanners?\b/i,
  },

  // Weapons
  Bow: {
    primary: /\b(?:bows?|quiver)\b/i,
  },
  Crossbow: {
    primary: /\b(?:crossbows?|bolts?|reload|ammunition)\b/i,
  },
  Quarterstaff: {
    primary: /\bquarterstaves|quarterstaff\b/i,
  },
  Mace: {
    primary: /\bmaces?\b/i,
  },
  Sword: {
    primary: /\bswords?\b/i,
  },
  Axe: {
    primary: /\baxes?\b/i,
  },
  Spear: {
    primary: /\bspears?\b/i,
  },
  Dagger: {
    primary: /\bdaggers?\b/i,
  },
  Staff: {
    primary: /\bstaves|staff\b/i,
    excludeLine: /\bquarterstaff|quarterstaves\b/i,
  },
  Wand: {
    primary: /\bwands?\b/i,
  },
  Talisman: {
    primary: /\btalisman\b/i,
  },
  Unarmed: {
    primary: /\bunarmed\b/i,
  },

  // Ailments & Synergies (FocusTags + all 26 MechanicTags)
  Freeze: {
    primary: /\b(?:freeze|frozen)\b/i,
    secondary: /\b(?:chill|chilled|immobilis|elemental ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Chill: {
    primary: /\b(?:chill|chilled)\b/i,
    secondary: /\b(?:freeze|frozen|slow|elemental ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Ignite: {
    primary: /\b(?:ignite|ignited|flammability)\b/i,
    secondary: /\b(?:fire damage|elemental ailments?|damaging ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Shock: {
    primary: /\b(?:shock|shocked|electrocute)\b/i,
    secondary: /\b(?:lightning damage|elemental ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Bleed: {
    primary: /\b(?:bleed|bleeding)\b/i,
    secondary: /\b(?:aggravat|damaging ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Poison: {
    primary: /\bpoison(?:ed|ing|s)?\b/i,
    secondary: /\b(?:chaos damage|damaging ailments?)\b/i,
    excludeLine: STAT_LINE_NEGATION_RE,
  },
  Stun: {
    primary: /\b(?:stun buildup|heavy stun|stun duration|stunned enemies|daze)\b/i,
    secondary: /\b(?:stun|immobilis)\b/i,
    excludeLine: /\b(?:stun threshold|cannot be .*stunned|hits taken)\b/i,
  },
  ArmourBreak: {
    primary: /\b(?:armour break|broken armour|break\b[^,]*\barmour)\b/i,
  },
  Rage: {
    primary: /\brage\b/i,
  },
  Charges: {
    primary: /\b(?:power|frenzy|endurance)?\s*charges?\b/i,
    excludeLine: /\bflask charges?\b/i,
  },
  PowerCharge: {
    primary: /\bpower charges?\b/i,
    secondary: /\bcharges?\b/i,
    excludeLine: /\bflask charges?\b/i,
  },
  FrenzyCharge: {
    primary: /\bfrenzy charges?\b/i,
    secondary: /\bcharges?\b/i,
    excludeLine: /\bflask charges?\b/i,
  },
  EnduranceCharge: {
    primary: /\bendurance charges?\b/i,
    secondary: /\bcharges?\b/i,
    excludeLine: /\bflask charges?\b/i,
  },
  Exposure: {
    primary: /\bexposure\b/i,
    secondary: /\bpenetrates?\b/i,
  },
  Curse: {
    primary: /\bcurses?\b/i,
  },
  Mark: {
    primary: /\bmarks?\b/i,
  },
  Blind: {
    primary: /\bblind(?:ed|ing)?\b/i,
  },
  Maim: {
    primary: /\bmaim(?:ed|ing)?\b/i,
  },
  Pin: {
    primary: /\bpin(?:ned|ning)?\b/i,
    secondary: /\bimmobilis/i,
  },
  Daze: {
    primary: /\bdaze(?:d)?\b/i,
  },
  Hinder: {
    primary: /\bhinder(?:ed)?\b/i,
  },
  Corpse: {
    primary: /\bcorpses?\b/i,
  },
  Detonate: {
    primary: /\b(?:detonat|explode|explosion)\b/i,
  },
  Empower: {
    primary: /\b(?:empower|empowered|exerted|ancestrally boosted)\b/i,
  },
  Glory: {
    primary: /\bglory\b/i,
  },
  Infusion: {
    primary: /\binfusions?\b/i,
  },
  Parried: {
    primary: /\bparr(?:y|ied|ying)\b/i,
  },

  // Defense & Resources
  Armour: {
    primary: /\barmour\b/i,
    excludeLine: /\b(?:armour break|broken armour|break\b[^,]*\barmour)\b/i,
  },
  Evasion: {
    primary: /\b(?:evasion|deflect|deflection)\b/i,
  },
  EnergyShield: {
    primary: /\benergy shield\b/i,
  },
  Block: {
    primary:
      /\b(?:block|blocking|active block|raised shield|equipped shield|holding a shield|buckler)\b/i,
  },
  Life: {
    primary: /\b(?:maximum life|life regeneration|life recovery|life leech|life on kill|life flask|life recoup)\b/i,
    secondary: /\blife\b/i,
  },
  Mana: {
    primary: /\b(?:maximum mana|mana regeneration|mana cost|mana leech|mana on kill|mana flask|mana recovery|mana efficiency)\b/i,
    secondary: /\bmana\b/i,
  },
  Spirit: {
    primary: /\b(?:spirit|reservation efficiency)\b/i,
  },
};

const CANONICAL_TAG_ALIAS: Readonly<Record<string, string>> = {
  // Lowercase aliases -> canonical tag IDs in TAG_MATCH_RULES
  shapeshift: "Shapeshift",
  bear: "Bear",
  wolf: "Wolf",
  wyvern: "Wyvern",
  minion: "Minion",
  totem: "Totem",
  warcry: "Warcry",
  companion: "Companion",
  physical: "Physical",
  fire: "Fire",
  cold: "Cold",
  lightning: "Lightning",
  chaos: "Chaos",
  attack: "Attack",
  melee: "Melee",
  ranged: "Ranged",
  spell: "Spell",
  projectile: "Projectile",
  area: "Area",
  aoe: "Area",
  slam: "Slam",
  strike: "Strike",
  channelling: "Channelling",
  channeling: "Channelling",
  dot: "DoT",
  damageovertime: "DoT",
  crit: "Crit",
  critical: "Crit",
  duration: "Duration",
  trigger: "Trigger",
  aura: "Aura",
  hazard: "Hazard",
  grenade: "Hazard",
  trap: "Hazard",
  banner: "Banner",
  bow: "Bow",
  crossbow: "Crossbow",
  quarterstaff: "Quarterstaff",
  mace: "Mace",
  sword: "Sword",
  axe: "Axe",
  spear: "Spear",
  dagger: "Dagger",
  staff: "Staff",
  wand: "Wand",
  talisman: "Talisman",
  unarmed: "Unarmed",
  freeze: "Freeze",
  chill: "Chill",
  ignite: "Ignite",
  shock: "Shock",
  bleed: "Bleed",
  bleeding: "Bleed",
  poison: "Poison",
  stun: "Stun",
  armourbreak: "ArmourBreak",
  "armour break": "ArmourBreak",
  rage: "Rage",
  charges: "Charges",
  powercharge: "PowerCharge",
  frenzycharge: "FrenzyCharge",
  endurancecharge: "EnduranceCharge",
  exposure: "Exposure",
  curse: "Curse",
  mark: "Mark",
  blind: "Blind",
  maim: "Maim",
  pin: "Pin",
  daze: "Daze",
  hinder: "Hinder",
  corpse: "Corpse",
  detonate: "Detonate",
  detonator: "Detonate",
  empower: "Empower",
  glory: "Glory",
  infusion: "Infusion",
  parried: "Parried",
  parry: "Parried",
  armour: "Armour",
  armor: "Armour",
  evasion: "Evasion",
  energyshield: "EnergyShield",
  "energy shield": "EnergyShield",
  block: "Block",
  life: "Life",
  mana: "Mana",
  spirit: "Spirit",
};

function normalizeTag(rawTag: string): string | undefined {
  const trimmed = rawTag.trim();
  if (trimmed.length === 0) return undefined;
  if (TAG_MATCH_RULES[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  const aliased = CANONICAL_TAG_ALIAS[lower];
  if (aliased) return aliased;
  const compact = lower.replace(/[\s_-]+/g, "");
  return CANONICAL_TAG_ALIAS[compact] ?? trimmed;
}

function classifyGoalCategories(
  statsLower: readonly string[],
): NotableGoalCategory[] {
  let hasDamage = false;
  let hasSynergy = false;
  let hasDefense = false;
  let hasUtility = false;

  for (const stat of statsLower) {
    if (
      !hasDamage &&
      GOAL_DAMAGE_RE.test(stat) &&
      !GOAL_DAMAGE_DEFENSE_ONLY_RE.test(stat)
    ) {
      hasDamage = true;
    }
    if (!hasSynergy && GOAL_SYNERGY_AILMENTS_RE.test(stat)) hasSynergy = true;
    if (
      !hasDefense &&
      GOAL_DEFENSE_RE.test(stat) &&
      !GOAL_DEFENSE_PENETRATION_RE.test(stat)
    ) {
      hasDefense = true;
    }
    if (!hasUtility && GOAL_UTILITY_AOE_SPEED_RE.test(stat)) hasUtility = true;
  }

  const categories: NotableGoalCategory[] = [];
  if (hasDamage) categories.push("damage");
  if (hasSynergy) categories.push("synergyAilments");
  if (hasDefense) categories.push("defense");
  if (hasUtility) categories.push("utilityAoeSpeed");
  return categories;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scoreTargetAgainstTag(
  entry: TargetEntry,
  canonicalTag: string,
  fallbackRegex: RegExp | undefined,
): number {
  const rule = TAG_MATCH_RULES[canonicalTag];
  let primaryHits = 0;
  let secondaryHits = 0;

  if (rule) {
    for (const stat of entry.statsLower) {
      if (rule.excludeLine && rule.excludeLine.test(stat)) continue;
      if (rule.primary.test(stat)) {
        primaryHits += 1;
      } else if (rule.secondary && rule.secondary.test(stat)) {
        secondaryHits += 1;
      }
    }
  } else if (fallbackRegex) {
    for (const stat of entry.statsLower) {
      if (fallbackRegex.test(stat)) {
        primaryHits += 1;
      }
    }
  }

  if (primaryHits > 0) {
    return Math.min(1.7, 1 + (primaryHits - 1) * 0.35 + secondaryHits * 0.15);
  }
  if (secondaryHits > 0) {
    return Math.min(0.85, 0.55 + (secondaryHits - 1) * 0.15);
  }
  return 0;
}

function getTagScoreArray(
  entries: readonly TargetEntry[],
  cache: Map<string, Float32Array>,
  canonicalTag: string,
): Float32Array {
  const cached = cache.get(canonicalTag);
  if (cached) return cached;

  const fallbackRegex = TAG_MATCH_RULES[canonicalTag]
    ? undefined
    : new RegExp(`\\b${escapeRegExp(canonicalTag)}\\b`, "i");
  const scores = new Float32Array(entries.length);
  for (let i = 0; i < entries.length; i += 1) {
    scores[i] = scoreTargetAgainstTag(entries[i]!, canonicalTag, fallbackRegex);
  }
  cache.set(canonicalTag, scores);
  return scores;
}

function addWeaponTags(
  weaponReqs: readonly string[],
  addTag: (tag: string, weight: number) => void,
  weight: number,
): void {
  for (const req of weaponReqs) {
    const lower = req.toLowerCase();
    if (lower.includes("talisman") && !lower.includes("non-talisman")) {
      addTag("Talisman", weight);
    }
    if (lower.includes("bow") && !lower.includes("crossbow")) {
      addTag("Bow", weight);
    }
    if (lower.includes("crossbow")) {
      addTag("Crossbow", weight);
    }
    if (lower.includes("quarterstaff")) {
      addTag("Quarterstaff", weight);
    }
    if (lower.includes("mace")) {
      addTag("Mace", weight);
    }
    if (lower.includes("sword")) {
      addTag("Sword", weight);
    }
    if (lower.includes("axe")) {
      addTag("Axe", weight);
    }
    if (lower.includes("spear")) {
      addTag("Spear", weight);
    }
    if (lower.includes("dagger")) {
      addTag("Dagger", weight);
    }
    if (lower.includes("shield")) {
      addTag("Block", weight * 0.75);
    }
    if (lower.includes("unarmed")) {
      addTag("Unarmed", weight);
    }
  }
}

const IGNORED_RAW_SKILL_TAGS = new Set([
  "strength",
  "dexterity",
  "intelligence",
  "buff",
  "persistent",
  "sustained",
  "repeatable",
  "conditional",
  "travel",
  "meta",
  "payoff",
  "remnant",
  "nova",
  "ammunition",
  "support",
]);

function extractTagsFromSkill(
  skill: SkillDefinition,
  addTag: (tag: string, weight: number) => void,
  baseWeight: number,
): void {
  for (const rawTag of skill.tags) {
    const lower = rawTag.toLowerCase();
    if (IGNORED_RAW_SKILL_TAGS.has(lower)) continue;
    const canonical = normalizeTag(rawTag);
    if (canonical && TAG_MATCH_RULES[canonical]) {
      addTag(canonical, baseWeight);
    }
  }

  for (const skillType of skill.skillTypes) {
    const canonical = normalizeTag(skillType);
    if (canonical && TAG_MATCH_RULES[canonical]) {
      addTag(canonical, baseWeight);
    }
  }

  for (const mechanic of skill.produces) {
    const canonical = normalizeTag(mechanic);
    if (canonical) {
      addTag(canonical, baseWeight);
    }
  }

  for (const mechanic of skill.consumes) {
    const canonical = normalizeTag(mechanic);
    if (canonical) {
      addTag(canonical, baseWeight * 1.1);
    }
  }

  if (skill.spiritReservation && skill.spiritReservation > 0) {
    addTag("Spirit", baseWeight * 0.7);
  }

  addWeaponTags(skill.weaponRequirements, addTag, baseWeight * 0.85);
}

function extractTagsFromSupport(
  support: SupportDefinition,
  addTag: (tag: string, weight: number) => void,
  baseWeight: number,
): void {
  for (const mechanic of support.addsProduces) {
    const canonical = normalizeTag(mechanic);
    if (canonical) {
      addTag(canonical, baseWeight * 0.9);
    }
  }
  for (const mechanic of support.addsConsumes) {
    const canonical = normalizeTag(mechanic);
    if (canonical) {
      addTag(canonical, baseWeight * 0.95);
    }
  }
}

/**
 * Resolves a weighted, deduplicated list of canonical scaling tags from explicit
 * tags, a `BuildPlan` (entire build or a single `slotId`), and/or explicit skill
 * & support definitions.
 */
export function resolveNotableAdvisorTags(
  input: NotableAdvisorTagInput = {},
): ResolvedAdvisorTags {
  const weights = new Map<string, number>();
  const order: string[] = [];

  const addTag = (rawTag: string, weight: number, boostExisting = false) => {
    const canonical = normalizeTag(rawTag);
    if (!canonical) return;
    const prev = weights.get(canonical);
    if (prev === undefined) {
      order.push(canonical);
      weights.set(canonical, weight);
    } else if (boostExisting) {
      weights.set(canonical, Math.min(1.6, Math.max(prev, weight) + 0.3));
    } else if (weight > prev) {
      weights.set(canonical, weight);
    }
  };

  const hasSlotFocus = input.slotId !== undefined && input.slotId.trim().length > 0;
  const includeBuildFocusTags =
    input.includeBuildFocusTags ?? !hasSlotFocus;

  if (input.tags) {
    for (const tag of input.tags) {
      addTag(tag, 1.2);
    }
  }

  if (input.buildPlan && includeBuildFocusTags) {
    for (const tag of input.buildPlan.focusTags) {
      addTag(tag, 1.2);
    }
  }

  if (input.buildPlan && input.catalog) {
    const skillById = new Map(
      input.catalog.skills.map((skill) => [skill.id, skill]),
    );
    const supportById = new Map(
      input.catalog.supports.map((support) => [support.id, support]),
    );

    const targetSlots = hasSlotFocus
      ? input.buildPlan.skillSlots.filter((slot) => slot.id === input.slotId)
      : input.buildPlan.skillSlots;

    const skillWeight = hasSlotFocus ? 1.25 : 1.0;

    for (const slot of targetSlots) {
      if (!slot.skillId) continue;
      const skill = skillById.get(slot.skillId);
      if (skill) {
        extractTagsFromSkill(
          skill,
          (tag, w) => addTag(tag, w, true),
          skillWeight,
        );
      }

      const activeVariant = getActiveSupportVariant(slot);
      if (activeVariant) {
        for (const supportId of activeVariant.supportIds) {
          const support = supportById.get(supportId);
          if (support) {
            extractTagsFromSupport(
              support,
              (tag, w) => addTag(tag, w, true),
              skillWeight,
            );
          }
        }
      }
    }
  }

  if (input.skills) {
    for (const skill of input.skills) {
      extractTagsFromSkill(skill, (tag, w) => addTag(tag, w, true), 1.0);
    }
  }

  if (input.supports) {
    for (const support of input.supports) {
      extractTagsFromSupport(support, (tag, w) => addTag(tag, w, true), 1.0);
    }
  }

  // If a Charge sub-type is active, also gently recognize generic "Charges" stats.
  if (
    (weights.has("PowerCharge") ||
      weights.has("FrenzyCharge") ||
      weights.has("EnduranceCharge")) &&
    !weights.has("Charges")
  ) {
    addTag("Charges", 0.7);
  }

  const weightedTags: WeightedAdvisorTag[] = order.map((tag) => ({
    tag,
    weight: Math.round((weights.get(tag) ?? 1) * 100) / 100,
  }));

  return {
    weightedTags,
    tags: order,
  };
}

/**
 * Builds a reusable, dense-indexed representation of `GeneratedTreeDataset` for
 * sub-millisecond repeated Multi-Source BFS queries and notable scoring.
 */
export function buildPassiveTreeIndex(
  dataset: GeneratedTreeDataset,
): PassiveTreeIndex {
  const nodes = dataset.nodes;
  const nodeCount = nodes.length;
  const idToIndex = new Map<number, number>();
  const blockedForTraversal = new Uint8Array(nodeCount);
  const isAscendancy = new Uint8Array(nodeCount);
  const isClassStart = new Uint8Array(nodeCount);
  const isDecorative = new Uint8Array(nodeCount);

  let totalEdges = 0;
  for (let i = 0; i < nodeCount; i += 1) {
    const node = nodes[i]!;
    idToIndex.set(node.id, i);
    totalEdges += node.neighbors.length;
    if (node.kind === "classStart") {
      blockedForTraversal[i] = 1;
      isClassStart[i] = 1;
    } else if (
      node.kind === "ascendancy" ||
      node.kind === "ascendancyStart"
    ) {
      blockedForTraversal[i] = 1;
      isAscendancy[i] = 1;
    }
    if (node.decorative === true) {
      blockedForTraversal[i] = 1;
      isDecorative[i] = 1;
    }
  }

  const neighborOffsets = new Int32Array(nodeCount + 1);
  const neighborIndices = new Int32Array(totalEdges);
  let cursor = 0;

  for (let i = 0; i < nodeCount; i += 1) {
    neighborOffsets[i] = cursor;
    const neighbors = nodes[i]!.neighbors;
    for (let j = 0; j < neighbors.length; j += 1) {
      const nbIdx = idToIndex.get(neighbors[j]!);
      if (nbIdx !== undefined) {
        neighborIndices[cursor] = nbIdx;
        cursor += 1;
      }
    }
  }
  neighborOffsets[nodeCount] = cursor;

  const classStartByName = new Map<string, number>();
  const classStartByLowerName = new Map<string, number>();
  for (const cls of dataset.classes) {
    classStartByName.set(cls.name, cls.startNodeId);
    classStartByLowerName.set(cls.name.toLowerCase(), cls.startNodeId);
  }

  const targetNodeIndices: number[] = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const node = nodes[i]!;
    if (node.kind !== "notable" && node.kind !== "keystone") continue;
    targetNodeIndices.push(i);
  }

  const internal: InternalTreeIndex = {
    dataset,
    nodes,
    nodeCount,
    idToIndex,
    classStartByLowerName,
    neighborOffsets,
    neighborIndices,
    blockedForTraversal,
    isAscendancy,
    isClassStart,
    isDecorative,
    targetViewsByClass: new Map(),
    targetNodeIndices,
  };

  const publicIndex: PassiveTreeIndex = {
    dataset,
    nodeCount,
    classStartByName,
    getNodeById: (nodeId: number) => {
      const idx = idToIndex.get(nodeId);
      return idx === undefined ? undefined : nodes[idx];
    },
    getClassStartNodeId: (className: string) =>
      classStartByLowerName.get(className.trim().toLowerCase()),
  };

  INTERNAL_BY_PUBLIC_INDEX.set(publicIndex, internal);
  return publicIndex;
}

function resolveInternalIndex(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
): InternalTreeIndex {
  const maybeExisting = INTERNAL_BY_PUBLIC_INDEX.get(
    treeOrIndex as PassiveTreeIndex,
  );
  if (maybeExisting) return maybeExisting;

  const dataset = treeOrIndex as GeneratedTreeDataset;
  let cachedPublic = CACHED_INDEX_BY_DATASET.get(dataset);
  if (!cachedPublic) {
    cachedPublic = buildPassiveTreeIndex(dataset);
    CACHED_INDEX_BY_DATASET.set(dataset, cachedPublic);
  }
  return INTERNAL_BY_PUBLIC_INDEX.get(cachedPublic)!;
}

interface RawBfsOutput {
  readonly sourceNodeIds: readonly number[];
  readonly reachableCount: number;
  readonly dist: Int32Array;
  readonly parent: Int32Array;
  readonly anchor: Int32Array;
}

function buildClassTargetView(
  internal: InternalTreeIndex,
  className: string | undefined,
): ClassTargetView {
  const reachableTargets: TargetEntry[] = [];
  const anointOnlyTargets: TargetEntry[] = [];

  for (let t = 0; t < internal.targetNodeIndices.length; t += 1) {
    const denseIndex = internal.targetNodeIndices[t]!;
    const baseNode = internal.nodes[denseIndex]!;
    const node = resolvePassiveNodeForClass(baseNode, className);
    const statsLower = node.stats.map((stat) => stat.toLowerCase());
    const entry: TargetEntry = {
      denseIndex,
      node,
      statsLower,
      goalCategories: classifyGoalCategories(statsLower),
    };
    if (node.anointOnly === true) {
      anointOnlyTargets.push(entry);
    } else {
      reachableTargets.push(entry);
    }
  }

  return {
    reachableTargets,
    anointOnlyTargets,
    reachableTagScoreCache: new Map(),
    anointTagScoreCache: new Map(),
  };
}

function getTargetViewForClass(
  internal: InternalTreeIndex,
  className: string | undefined,
): ClassTargetView {
  const key = className?.trim().toLowerCase() ?? "";
  const cached = internal.targetViewsByClass.get(key);
  if (cached) return cached;

  if (key !== "") {
    let hasVariantForClass = false;
    for (let t = 0; t < internal.targetNodeIndices.length; t += 1) {
      const node = internal.nodes[internal.targetNodeIndices[t]!]!;
      if (resolvePassiveNodeForClass(node, className) !== node) {
        hasVariantForClass = true;
        break;
      }
    }
    if (!hasVariantForClass) {
      const baseView = getTargetViewForClass(internal, undefined);
      internal.targetViewsByClass.set(key, baseView);
      return baseView;
    }
  }

  const view = buildClassTargetView(internal, key === "" ? undefined : className);
  internal.targetViewsByClass.set(key, view);
  return view;
}

function isUnlockSatisfied(
  unlock: PassiveUnlock,
  ownedNodeIds: ReadonlySet<number>,
  normalizedAscendancy: string | undefined,
): boolean {
  if (
    unlock.ascendancyName &&
    normalizedAscendancy &&
    unlock.ascendancyName.toLowerCase() === normalizedAscendancy
  ) {
    return true;
  }
  if (unlock.nodeIds.length === 0) return false;
  for (let i = 0; i < unlock.nodeIds.length; i += 1) {
    if (!ownedNodeIds.has(unlock.nodeIds[i]!)) return false;
  }
  return true;
}

function runMultiSourceBfs(
  internal: InternalTreeIndex,
  options: PassiveTreeBfsOptions,
): RawBfsOutput {
  const {
    nodeCount,
    nodes,
    idToIndex,
    classStartByLowerName,
    neighborOffsets,
    neighborIndices,
    blockedForTraversal,
    isAscendancy,
    isClassStart,
    isDecorative,
  } = internal;

  const dist = new Int32Array(nodeCount);
  dist.fill(-1);
  const parent = new Int32Array(nodeCount);
  parent.fill(-1);
  const anchor = new Int32Array(nodeCount);
  anchor.fill(-1);
  const queue = new Int32Array(nodeCount);

  const ownClassStartId = options.className
    ? classStartByLowerName.get(options.className.trim().toLowerCase())
    : undefined;
  const normalizedAscendancy =
    options.ascendancyName?.trim().toLowerCase() || undefined;

  // All owned node IDs (including Ascendancy nodes such as 5571 The Unseen Path)
  // count toward unlock requirements, even though Ascendancy nodes are never BFS seeds.
  const ownedNodeIds = new Set<number>();
  const seedIndicesSet = new Set<number>();

  const tryAddSeed = (nodeId: number, allowForeignClassStart: boolean) => {
    const idx = idToIndex.get(nodeId);
    if (idx === undefined) return;
    // Never seed BFS from Ascendancy islands or decorative nodes.
    if (isAscendancy[idx] === 1 || isDecorative[idx] === 1) return;
    // If a class is explicitly known, never seed from a foreign classStart node.
    if (
      !allowForeignClassStart &&
      isClassStart[idx] === 1 &&
      ownClassStartId !== undefined &&
      nodeId !== ownClassStartId
    ) {
      return;
    }
    seedIndicesSet.add(idx);
  };

  if (options.allocatedNodeIds) {
    for (const id of options.allocatedNodeIds) {
      ownedNodeIds.add(id);
      tryAddSeed(id, false);
    }
  }
  if (options.plannedNodeIds) {
    for (const id of options.plannedNodeIds) {
      ownedNodeIds.add(id);
      tryAddSeed(id, false);
    }
  }

  // Own class start is always owned at 0 passive points in PoE 2.
  if (ownClassStartId !== undefined) {
    ownedNodeIds.add(ownClassStartId);
    tryAddSeed(ownClassStartId, true);
  } else if (seedIndicesSet.size === 0 && options.startNodeId !== undefined) {
    ownedNodeIds.add(options.startNodeId);
    tryAddSeed(options.startNodeId, true);
  }

  // Sort seed indices ascending for 100% deterministic BFS tie-breaking.
  const sortedSeedIndices = [...seedIndicesSet].sort((a, b) => a - b);
  const sourceNodeIds: number[] = [];

  let head = 0;
  let tail = 0;
  for (const seedIdx of sortedSeedIndices) {
    dist[seedIdx] = 0;
    parent[seedIdx] = -1;
    anchor[seedIdx] = seedIdx;
    queue[tail] = seedIdx;
    tail += 1;
    sourceNodeIds.push(nodes[seedIdx]!.id);
  }

  while (head < tail) {
    const curIdx = queue[head]!;
    head += 1;
    const nextDist = dist[curIdx]! + 1;
    const curAnchor = anchor[curIdx]!;
    const startEdge = neighborOffsets[curIdx]!;
    const endEdge = neighborOffsets[curIdx + 1]!;

    for (let e = startEdge; e < endEdge; e += 1) {
      const nbIdx = neighborIndices[e]!;
      if (dist[nbIdx] !== -1) continue;
      // Never step into foreign classStart nodes, Ascendancy islands, or decorative nodes.
      if (blockedForTraversal[nbIdx] === 1) continue;
      const nbUnlock = nodes[nbIdx]!.unlock;
      if (
        nbUnlock !== undefined &&
        !isUnlockSatisfied(nbUnlock, ownedNodeIds, normalizedAscendancy)
      ) {
        continue;
      }
      dist[nbIdx] = nextDist;
      parent[nbIdx] = curIdx;
      anchor[nbIdx] = curAnchor;
      queue[tail] = nbIdx;
      tail += 1;
    }
  }

  return {
    sourceNodeIds,
    reachableCount: tail,
    dist,
    parent,
    anchor,
  };
}

function reconstructPath(
  nodes: readonly PassiveNode[],
  dist: Int32Array,
  parent: Int32Array,
  anchor: Int32Array,
  targetIdx: number,
): PassiveTreeBfsPath {
  const distance = dist[targetIdx]!;
  const pathNodeIds = new Array<number>(distance);
  let cur = targetIdx;
  for (let step = distance - 1; step >= 0; step -= 1) {
    pathNodeIds[step] = nodes[cur]!.id;
    cur = parent[cur]!;
  }
  const anchorIdx = anchor[targetIdx]!;
  return {
    anchorNodeId: nodes[anchorIdx]!.id,
    pathNodeIds,
  };
}

/**
 * Runs a Multi-Source BFS over the symmetrized passive skill tree starting from
 * `allocatedNodeIds`, `plannedNodeIds`, and/or the character class start node.
 * Strictly blocks traversal across foreign `classStart` nodes and Ascendancy islands.
 */
export function computePassiveTreeBfs(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
  options: PassiveTreeBfsOptions = {},
): PassiveTreeBfsResult {
  const internal = resolveInternalIndex(treeOrIndex);
  const bfs = runMultiSourceBfs(internal, options);

  return {
    sourceNodeIds: bfs.sourceNodeIds,
    reachableCount: bfs.reachableCount,
    getDistance: (nodeId: number) => {
      const idx = internal.idToIndex.get(nodeId);
      if (idx === undefined) return undefined;
      const d = bfs.dist[idx]!;
      return d >= 0 ? d : undefined;
    },
    getPath: (nodeId: number) => {
      const idx = internal.idToIndex.get(nodeId);
      if (idx === undefined) return undefined;
      const d = bfs.dist[idx]!;
      if (d < 0) return undefined;
      return reconstructPath(internal.nodes, bfs.dist, bfs.parent, bfs.anchor, idx);
    },
  };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function scoreTargetList(
  entries: readonly TargetEntry[],
  cache: Map<string, Float32Array>,
  weightedTags: readonly WeightedAdvisorTag[],
): {
  readonly scores: Float32Array;
  readonly tagScoreArrays: readonly {
    readonly tag: string;
    readonly weight: number;
    readonly values: Float32Array;
  }[];
} {
  const scores = new Float32Array(entries.length);
  const tagScoreArrays = weightedTags.map((wt) => ({
    tag: wt.tag,
    weight: wt.weight,
    values: getTagScoreArray(entries, cache, wt.tag),
  }));

  for (let t = 0; t < tagScoreArrays.length; t += 1) {
    const { weight, values } = tagScoreArrays[t]!;
    for (let i = 0; i < entries.length; i += 1) {
      const raw = values[i]!;
      if (raw > 0) {
        scores[i] = scores[i]! + raw * weight;
      }
    }
  }

  return { scores, tagScoreArrays };
}

function collectMatchedTags(
  index: number,
  tagScoreArrays: readonly {
    readonly tag: string;
    readonly weight: number;
    readonly values: Float32Array;
  }[],
): string[] {
  const hits: { tag: string; contribution: number }[] = [];
  for (let t = 0; t < tagScoreArrays.length; t += 1) {
    const entry = tagScoreArrays[t]!;
    const raw = entry.values[index]!;
    if (raw > 0) {
      hits.push({ tag: entry.tag, contribution: raw * entry.weight });
    }
  }
  hits.sort(
    (a, b) =>
      b.contribution - a.contribution || a.tag.localeCompare(b.tag),
  );
  return hits.map((h) => h.tag);
}

function matchesGoalFilter(
  nodeGoals: readonly NotableGoalCategory[],
  filterSet: ReadonlySet<NotableGoalCategory> | undefined,
): boolean {
  if (!filterSet || filterSet.size === 0) return true;
  for (const goal of nodeGoals) {
    if (filterSet.has(goal)) return true;
  }
  return false;
}

/**
 * Multi-Source BFS Notable-Advisor Engine:
 * - Runs Multi-Source BFS from `allocatedNodeIds` + `plannedNodeIds` (or class start node)
 * - Computes exact passive point `distance`, shortest `pathNodeIds[]`, `anchorNodeId`,
 *   transparent `relevanceScore`, and `efficiency` (`relevanceScore / distance`)
 *   for every unallocated reachable main-tree Notable & Keystone
 * - Never traverses foreign `classStart` nodes or Ascendancy islands
 * - Separately evaluates all 17 `anointOnly` notables including their `recipe[]`
 */
export function adviseNotables(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
  query: NotableAdvisorQuery = {},
): NotableAdvisorResult {
  const internal = resolveInternalIndex(treeOrIndex);

  const effectiveAllocatedNodeIds =
    query.allocatedNodeIds ?? query.buildPlan?.meta.importedNodeIds;
  const effectiveClassName =
    query.className ?? query.buildPlan?.meta.className;
  const effectiveAscendancyName =
    query.ascendancyName ?? query.buildPlan?.meta.ascendancyName;

  const bfs = runMultiSourceBfs(internal, {
    allocatedNodeIds: effectiveAllocatedNodeIds,
    plannedNodeIds: query.plannedNodeIds,
    className: effectiveClassName,
    ascendancyName: effectiveAscendancyName,
    startNodeId: query.startNodeId,
  });

  const targetView = getTargetViewForClass(internal, effectiveClassName);

  const resolvedTags = resolveNotableAdvisorTags(query);
  const goalFilterSet =
    query.goalCategories && query.goalCategories.length > 0
      ? new Set(query.goalCategories)
      : undefined;
  const nodeKindFilter = query.nodeKind ?? "all";
  const onlyRelevant = query.onlyRelevant ?? false;
  const maxDistance = query.maxDistance;
  const sortBy = query.sortBy ?? "efficiency";

  // 1. Score & collect reachable main-tree notables & keystones
  const reachableScored = scoreTargetList(
    targetView.reachableTargets,
    targetView.reachableTagScoreCache,
    resolvedTags.weightedTags,
  );

  let totalReachableTargets = 0;
  const recommendations: NotableRecommendation[] = [];

  for (let i = 0; i < targetView.reachableTargets.length; i += 1) {
    const target = targetView.reachableTargets[i]!;
    const distance = bfs.dist[target.denseIndex]!;
    // Skip unreachable (-1) and already allocated/planned (0) targets.
    if (distance <= 0) continue;
    totalReachableTargets += 1;

    if (maxDistance !== undefined && distance > maxDistance) continue;
    if (nodeKindFilter !== "all" && target.node.kind !== nodeKindFilter) {
      continue;
    }
    if (!matchesGoalFilter(target.goalCategories, goalFilterSet)) continue;

    const relevanceScore = round3(reachableScored.scores[i]!);
    if (onlyRelevant && relevanceScore <= 0) continue;

    const efficiency = round3(relevanceScore / distance);
    const matchedTags =
      relevanceScore > 0
        ? collectMatchedTags(i, reachableScored.tagScoreArrays)
        : [];
    const { anchorNodeId, pathNodeIds } = reconstructPath(
      internal.nodes,
      bfs.dist,
      bfs.parent,
      bfs.anchor,
      target.denseIndex,
    );

    recommendations.push({
      node: target.node,
      nodeId: target.node.id,
      kind: target.node.kind as "notable" | "keystone",
      distance,
      pathNodeIds,
      anchorNodeId,
      relevanceScore,
      efficiency,
      matchedTags,
      goalCategories: target.goalCategories,
    });
  }

  recommendations.sort((a, b) => {
    if (sortBy === "distance") {
      return (
        a.distance - b.distance ||
        b.relevanceScore - a.relevanceScore ||
        b.efficiency - a.efficiency ||
        a.nodeId - b.nodeId
      );
    }
    if (sortBy === "relevance") {
      return (
        b.relevanceScore - a.relevanceScore ||
        a.distance - b.distance ||
        b.efficiency - a.efficiency ||
        a.nodeId - b.nodeId
      );
    }
    // Default: "efficiency" (when all relevance scores are 0, falls back cleanly to shortest distance)
    return (
      b.efficiency - a.efficiency ||
      b.relevanceScore - a.relevanceScore ||
      a.distance - b.distance ||
      a.nodeId - b.nodeId
    );
  });

  const finalRecommendations =
    query.limit !== undefined && query.limit >= 0
      ? recommendations.slice(0, query.limit)
      : recommendations;

  // 2. Separately evaluate all anoint-only notables with their recipes
  const anointScored = scoreTargetList(
    targetView.anointOnlyTargets,
    targetView.anointTagScoreCache,
    resolvedTags.weightedTags,
  );

  const anointOnly: AnointOnlyRecommendation[] = [];
  for (let i = 0; i < targetView.anointOnlyTargets.length; i += 1) {
    const target = targetView.anointOnlyTargets[i]!;
    if (!matchesGoalFilter(target.goalCategories, goalFilterSet)) continue;

    const relevanceScore = round3(anointScored.scores[i]!);
    if (onlyRelevant && relevanceScore <= 0) continue;

    const matchedTags =
      relevanceScore > 0
        ? collectMatchedTags(i, anointScored.tagScoreArrays)
        : [];

    anointOnly.push({
      node: target.node,
      nodeId: target.node.id,
      recipe: target.node.recipe ?? [],
      relevanceScore,
      matchedTags,
      goalCategories: target.goalCategories,
    });
  }

  anointOnly.sort(
    (a, b) =>
      b.relevanceScore - a.relevanceScore ||
      a.node.name.localeCompare(b.node.name) ||
      a.nodeId - b.nodeId,
  );

  return {
    sourceNodeIds: bfs.sourceNodeIds,
    activeTags: resolvedTags.tags,
    totalReachableTargets,
    recommendations: finalRecommendations,
    anointOnly,
  };
}
