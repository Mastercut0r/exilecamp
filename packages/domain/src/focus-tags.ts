import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

export const FOCUS_TAG_CATEGORIES = [
  "archetype",
  "damage",
  "playstyle",
  "synergy",
  "defense",
] as const;
export type FocusTagCategory = (typeof FOCUS_TAG_CATEGORIES)[number];

export const PROFILE_SECTIONS = [
  "identity",
  "damage",
  "synergy",
  "defense",
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const OFFENSIVE_PROFILE_TAG_GROUPS = [
  "archetype",
  "combatStyle",
  "damage",
  "mechanic",
  "playstyleTrait",
] as const;
export type OffensiveProfileTagGroup =
  (typeof OFFENSIVE_PROFILE_TAG_GROUPS)[number];

export const PROFILE_TAG_GROUPS = [
  ...OFFENSIVE_PROFILE_TAG_GROUPS,
  "defense",
] as const;
export type ProfileTagGroup = (typeof PROFILE_TAG_GROUPS)[number];

export interface FocusTagCategoryMeta {
  readonly id: FocusTagCategory;
  readonly label: LocalizedText;
}

export interface ProfileSectionMeta {
  readonly id: ProfileSection;
  readonly label: LocalizedText;
  readonly groups: readonly ProfileTagGroup[];
}

export interface ProfileTagGroupMeta {
  readonly id: ProfileTagGroup;
  readonly section: ProfileSection;
  readonly label: LocalizedText;
}

export interface FocusTagDefinition {
  readonly id: string;
  readonly category: FocusTagCategory;
  readonly profileSection: ProfileSection;
  readonly profileGroup: ProfileTagGroup;
  /**
   * Optional umbrella tag ID that this concrete tag specializes
   * (e.g. concrete shapeshift forms specialize `"Shapeshift"`).
   */
  readonly parentTagId?: string;
  readonly label: LocalizedText;
}

export const FOCUS_TAG_CATEGORY_META: readonly FocusTagCategoryMeta[] = [
  {
    id: "archetype",
    label: { en: "Archetype & Form", de: "Archetyp & Form" },
  },
  {
    id: "damage",
    label: { en: "Damage Type", de: "Schadenstyp" },
  },
  {
    id: "playstyle",
    label: { en: "Playstyle", de: "Spielstil" },
  },
  {
    id: "synergy",
    label: { en: "Ailments & Synergies", de: "Beeinträchtigungen & Synergien" },
  },
  {
    id: "defense",
    label: { en: "Defense", de: "Defensive" },
  },
] as const;

export const PROFILE_SECTION_META: readonly ProfileSectionMeta[] = [
  {
    id: "identity",
    label: { en: "Identity", de: "Identität" },
    groups: ["archetype", "combatStyle"],
  },
  {
    id: "damage",
    label: { en: "Damage", de: "Schaden" },
    groups: ["damage"],
  },
  {
    id: "synergy",
    label: { en: "Synergies", de: "Synergien" },
    groups: ["mechanic", "playstyleTrait"],
  },
  {
    id: "defense",
    label: { en: "Defense", de: "Defensive" },
    groups: ["defense"],
  },
] as const;

export const PROFILE_TAG_GROUP_META: readonly ProfileTagGroupMeta[] = [
  {
    id: "archetype",
    section: "identity",
    label: { en: "Archetype & Form", de: "Archetyp & Form" },
  },
  {
    id: "combatStyle",
    section: "identity",
    label: { en: "Combat Style", de: "Kampfstil" },
  },
  {
    id: "damage",
    section: "damage",
    label: { en: "Damage Type", de: "Schadenstyp" },
  },
  {
    id: "mechanic",
    section: "synergy",
    label: { en: "Ailments & Synergies", de: "Beeinträchtigungen & Synergien" },
  },
  {
    id: "playstyleTrait",
    section: "synergy",
    label: { en: "Playstyle Traits", de: "Spielstil-Eigenschaften" },
  },
  {
    id: "defense",
    section: "defense",
    label: { en: "Defense", de: "Defensive" },
  },
] as const;

export const FOCUS_TAG_CATALOG: readonly FocusTagDefinition[] = [
  // Archetype & Form (Identity)
  {
    id: "Shapeshift",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    label: { en: "Shapeshift", de: "Gestaltwandeln" },
  },
  {
    id: "Bear",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    parentTagId: "Shapeshift",
    label: { en: "Bear", de: "Bär" },
  },
  {
    id: "Wolf",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    parentTagId: "Shapeshift",
    label: { en: "Wolf", de: "Werwolf" },
  },
  {
    id: "Wyvern",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    parentTagId: "Shapeshift",
    label: { en: "Wyvern", de: "Lindwurm" },
  },
  {
    id: "Minion",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    label: { en: "Minion", de: "Kreaturen" },
  },
  {
    id: "Totem",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    label: { en: "Totem", de: "Totem" },
  },
  {
    id: "Warcry",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    label: { en: "Warcry", de: "Kriegsschrei" },
  },
  {
    id: "Companion",
    category: "archetype",
    profileSection: "identity",
    profileGroup: "archetype",
    label: { en: "Companion", de: "Gefährten" },
  },

  // Damage Type (Damage)
  {
    id: "Physical",
    category: "damage",
    profileSection: "damage",
    profileGroup: "damage",
    label: { en: "Physical", de: "Physisch" },
  },
  {
    id: "Fire",
    category: "damage",
    profileSection: "damage",
    profileGroup: "damage",
    label: { en: "Fire", de: "Feuer" },
  },
  {
    id: "Cold",
    category: "damage",
    profileSection: "damage",
    profileGroup: "damage",
    label: { en: "Cold", de: "Kälte" },
  },
  {
    id: "Lightning",
    category: "damage",
    profileSection: "damage",
    profileGroup: "damage",
    label: { en: "Lightning", de: "Blitz" },
  },
  {
    id: "Chaos",
    category: "damage",
    profileSection: "damage",
    profileGroup: "damage",
    label: { en: "Chaos", de: "Chaos" },
  },

  // Playstyle (Combat Styles in Identity; Complementary Traits in Synergies)
  {
    id: "Melee",
    category: "playstyle",
    profileSection: "identity",
    profileGroup: "combatStyle",
    label: { en: "Melee", de: "Nahkampf" },
  },
  {
    id: "Ranged",
    category: "playstyle",
    profileSection: "identity",
    profileGroup: "combatStyle",
    label: { en: "Ranged", de: "Fernkampf" },
  },
  {
    id: "Spell",
    category: "playstyle",
    profileSection: "identity",
    profileGroup: "combatStyle",
    label: { en: "Spell", de: "Zauber" },
  },
  {
    id: "Projectile",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Projectile", de: "Projektil" },
  },
  {
    id: "Area",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Area / AoE", de: "Wirkungsbereich" },
  },
  {
    id: "Slam",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Slam", de: "Hieb" },
  },
  {
    id: "Strike",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Strike", de: "Schlag" },
  },
  {
    id: "Channelling",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Channelling", de: "Kanalisieren" },
  },
  {
    id: "DoT",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Damage over Time", de: "Schaden über Zeit" },
  },
  {
    id: "Crit",
    category: "playstyle",
    profileSection: "synergy",
    profileGroup: "playstyleTrait",
    label: { en: "Critical Hits", de: "Kritische Treffer" },
  },

  // Ailments & Synergies (Synergies)
  {
    id: "Freeze",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Freeze", de: "Einfrieren" },
  },
  {
    id: "Ignite",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Ignite", de: "Entzünden" },
  },
  {
    id: "Shock",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Shock", de: "Schock" },
  },
  {
    id: "Bleed",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Bleed", de: "Blutung" },
  },
  {
    id: "Poison",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Poison", de: "Gift" },
  },
  {
    id: "Stun",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Stun", de: "Betäubung" },
  },
  {
    id: "ArmourBreak",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Armour Break", de: "Rüstungsbruch" },
  },
  {
    id: "Rage",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Rage", de: "Rausch" },
  },
  {
    id: "Charges",
    category: "synergy",
    profileSection: "synergy",
    profileGroup: "mechanic",
    label: { en: "Charges", de: "Ladungen" },
  },

  // Defense (Defense)
  {
    id: "Armour",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Armour", de: "Rüstung" },
  },
  {
    id: "Evasion",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Evasion", de: "Ausweichen" },
  },
  {
    id: "EnergyShield",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Energy Shield", de: "Energieschild" },
  },
  {
    id: "Block",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Block", de: "Blocken" },
  },
  {
    id: "Life",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Life", de: "Leben" },
  },
  {
    id: "Mana",
    category: "defense",
    profileSection: "defense",
    profileGroup: "defense",
    label: { en: "Mana", de: "Mana" },
  },
] as const;

const FOCUS_TAG_BY_ID: ReadonlyMap<string, FocusTagDefinition> = new Map(
  FOCUS_TAG_CATALOG.map((tag) => [tag.id, tag]),
);

const FOCUS_TAG_INDEX_BY_ID: ReadonlyMap<string, number> = new Map(
  FOCUS_TAG_CATALOG.map((tag, index) => [tag.id, index]),
);

const PROFILE_SECTION_META_BY_ID: ReadonlyMap<
  ProfileSection,
  ProfileSectionMeta
> = new Map(PROFILE_SECTION_META.map((meta) => [meta.id, meta]));

const PROFILE_TAG_GROUP_META_BY_ID: ReadonlyMap<
  ProfileTagGroup,
  ProfileTagGroupMeta
> = new Map(PROFILE_TAG_GROUP_META.map((meta) => [meta.id, meta]));

export interface BuildProfilePriorities {
  readonly primaryIdentity?: string;
  readonly primaryDamage?: string;
}

export type ProfilePrioritySource = "explicit" | "derived" | "none";

export interface ResolvedProfilePriority {
  /** Effective priority tag ID (explicit selection if valid, otherwise deterministic default). */
  readonly value: string | undefined;
  /** Validated explicit priority tag ID stored on the build profile, if any. */
  readonly explicit: string | undefined;
  /** Deterministically derived default priority tag ID from selected tags alone, if any. */
  readonly derived: string | undefined;
  /** Distinguishes explicit user selection from deterministic fallback or absent selection. */
  readonly source: ProfilePrioritySource;
  /** Selected candidate tag IDs eligible for this priority slot in fixed catalog order. */
  readonly candidates: readonly string[];
}

export interface ResolvedBuildProfilePriorities {
  readonly primaryIdentity: ResolvedProfilePriority;
  readonly primaryDamage: ResolvedProfilePriority;
}

export function getFocusTagDefinition(
  tagId: string,
): FocusTagDefinition | undefined {
  return FOCUS_TAG_BY_ID.get(tagId);
}

export function getFocusTagLabel(
  tagId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const definition = FOCUS_TAG_BY_ID.get(tagId);
  if (!definition) {
    return tagId;
  }
  return resolveLocalizedText(definition.label, locale) ?? definition.id;
}

export function getFocusTagsByCategory(
  category: FocusTagCategory,
): readonly FocusTagDefinition[] {
  return FOCUS_TAG_CATALOG.filter((tag) => tag.category === category);
}

export function getProfileSectionMeta(
  section: ProfileSection,
): ProfileSectionMeta {
  const meta = PROFILE_SECTION_META_BY_ID.get(section);
  if (!meta) {
    throw new Error(`Unknown profile section: ${String(section)}`);
  }
  return meta;
}

export function getProfileTagGroupMeta(
  group: ProfileTagGroup,
): ProfileTagGroupMeta {
  const meta = PROFILE_TAG_GROUP_META_BY_ID.get(group);
  if (!meta) {
    throw new Error(`Unknown profile tag group: ${String(group)}`);
  }
  return meta;
}

export function getFocusTagsByProfileSection(
  section: ProfileSection,
): readonly FocusTagDefinition[] {
  return FOCUS_TAG_CATALOG.filter((tag) => tag.profileSection === section);
}

export function getFocusTagsByProfileGroup(
  group: ProfileTagGroup,
): readonly FocusTagDefinition[] {
  return FOCUS_TAG_CATALOG.filter((tag) => tag.profileGroup === group);
}

export function getFocusTagProfileSection(
  tagId: string,
): ProfileSection | undefined {
  return FOCUS_TAG_BY_ID.get(tagId)?.profileSection;
}

export function getFocusTagProfileGroup(
  tagId: string,
): ProfileTagGroup | undefined {
  return FOCUS_TAG_BY_ID.get(tagId)?.profileGroup;
}

export function isIdentityPriorityTag(tagId: string): boolean {
  return FOCUS_TAG_BY_ID.get(tagId)?.profileSection === "identity";
}

export function isDamagePriorityTag(tagId: string): boolean {
  return FOCUS_TAG_BY_ID.get(tagId)?.profileSection === "damage";
}

/**
 * Returns the set of selected umbrella tag IDs that are currently specialized by
 * at least one selected concrete child tag (e.g. `"Shapeshift"` when `"Wolf"` is selected).
 */
export function getSubsumedUmbrellaTagIds(
  selectedTags: ReadonlySet<string>,
): ReadonlySet<string> {
  const subsumed = new Set<string>();
  for (const tag of FOCUS_TAG_CATALOG) {
    if (
      tag.parentTagId !== undefined &&
      selectedTags.has(tag.id) &&
      selectedTags.has(tag.parentTagId)
    ) {
      subsumed.add(tag.parentTagId);
    }
  }
  return subsumed;
}

function toNormalizedTagSet(tags: readonly string[]): Set<string> {
  const normalized = new Set<string>();
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      normalized.add(trimmed);
    }
  }
  return normalized;
}

/**
 * Cleans explicit profile priorities against the active `focusTags`.
 * Only selected tag IDs belonging to the matching section (`identity` / `damage`) are retained.
 * Returns `undefined` when neither priority is validly set so Schema v1 JSON stays compact.
 */
export function sanitizeBuildProfilePriorities(
  focusTags: readonly string[],
  priorities: BuildProfilePriorities | undefined,
): BuildProfilePriorities | undefined {
  if (!priorities) return undefined;

  const selectedSet = toNormalizedTagSet(focusTags);
  const rawIdentity = priorities.primaryIdentity?.trim();
  const rawDamage = priorities.primaryDamage?.trim();

  const validIdentity =
    rawIdentity &&
    selectedSet.has(rawIdentity) &&
    isIdentityPriorityTag(rawIdentity)
      ? rawIdentity
      : undefined;

  const validDamage =
    rawDamage && selectedSet.has(rawDamage) && isDamagePriorityTag(rawDamage)
      ? rawDamage
      : undefined;

  if (!validIdentity && !validDamage) {
    return undefined;
  }

  return {
    ...(validIdentity ? { primaryIdentity: validIdentity } : {}),
    ...(validDamage ? { primaryDamage: validDamage } : {}),
  };
}

/**
 * Deterministically resolves both explicit and derived priorities for a build profile
 * without reordering `focusTags`.
 *
 * Derivation order:
 * - `primaryIdentity`: concrete form before its umbrella tag, then fixed `FOCUS_TAG_CATALOG` order.
 * - `primaryDamage`: fixed `FOCUS_TAG_CATALOG` order.
 */
export function resolveBuildProfilePriorities(
  focusTags: readonly string[],
  explicitPriorities?: BuildProfilePriorities,
): ResolvedBuildProfilePriorities {
  const selectedSet = toNormalizedTagSet(focusTags);
  const sanitized = sanitizeBuildProfilePriorities(focusTags, explicitPriorities);
  const subsumedUmbrellas = getSubsumedUmbrellaTagIds(selectedSet);

  const identityCandidates: string[] = [];
  const damageCandidates: string[] = [];

  for (const tag of FOCUS_TAG_CATALOG) {
    if (!selectedSet.has(tag.id)) continue;
    if (tag.profileSection === "identity") {
      identityCandidates.push(tag.id);
    } else if (tag.profileSection === "damage") {
      damageCandidates.push(tag.id);
    }
  }

  // Concrete form before its umbrella tag, then fixed catalog order.
  const derivedIdentity = [...identityCandidates].sort((a, b) => {
    const aDemoted = subsumedUmbrellas.has(a) ? 1 : 0;
    const bDemoted = subsumedUmbrellas.has(b) ? 1 : 0;
    if (aDemoted !== bDemoted) return aDemoted - bDemoted;
    return (
      (FOCUS_TAG_INDEX_BY_ID.get(a) ?? Number.MAX_SAFE_INTEGER) -
      (FOCUS_TAG_INDEX_BY_ID.get(b) ?? Number.MAX_SAFE_INTEGER)
    );
  })[0];

  const derivedDamage = damageCandidates[0];

  const explicitIdentity = sanitized?.primaryIdentity;
  const effectiveIdentity = explicitIdentity ?? derivedIdentity;
  const identitySource: ProfilePrioritySource = explicitIdentity
    ? "explicit"
    : derivedIdentity
      ? "derived"
      : "none";

  const explicitDamage = sanitized?.primaryDamage;
  const effectiveDamage = explicitDamage ?? derivedDamage;
  const damageSource: ProfilePrioritySource = explicitDamage
    ? "explicit"
    : derivedDamage
      ? "derived"
      : "none";

  return {
    primaryIdentity: {
      value: effectiveIdentity,
      explicit: explicitIdentity,
      derived: derivedIdentity,
      source: identitySource,
      candidates: identityCandidates,
    },
    primaryDamage: {
      value: effectiveDamage,
      explicit: explicitDamage,
      derived: derivedDamage,
      source: damageSource,
      candidates: damageCandidates,
    },
  };
}
