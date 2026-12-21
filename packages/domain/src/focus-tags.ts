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

export interface FocusTagCategoryMeta {
  readonly id: FocusTagCategory;
  readonly label: LocalizedText;
}

export interface FocusTagDefinition {
  readonly id: string;
  readonly category: FocusTagCategory;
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
    label: { en: "Ailments & Synergies", de: "Ailments & Synergien" },
  },
  {
    id: "defense",
    label: { en: "Defense", de: "Defensive" },
  },
] as const;

export const FOCUS_TAG_CATALOG: readonly FocusTagDefinition[] = [
  // Archetype & Form
  { id: "Shapeshift", category: "archetype", label: { en: "Shapeshift", de: "Gestaltwandeln" } },
  { id: "Bear", category: "archetype", label: { en: "Bear", de: "Bär" } },
  { id: "Wolf", category: "archetype", label: { en: "Wolf", de: "Wolf" } },
  { id: "Wyvern", category: "archetype", label: { en: "Wyvern", de: "Wyvern" } },
  { id: "Minion", category: "archetype", label: { en: "Minion", de: "Kreaturen" } },
  { id: "Totem", category: "archetype", label: { en: "Totem", de: "Totem" } },
  { id: "Warcry", category: "archetype", label: { en: "Warcry", de: "Kriegsschrei" } },
  { id: "Companion", category: "archetype", label: { en: "Companion", de: "Begleiter" } },

  // Damage Type
  { id: "Physical", category: "damage", label: { en: "Physical", de: "Physisch" } },
  { id: "Fire", category: "damage", label: { en: "Fire", de: "Feuer" } },
  { id: "Cold", category: "damage", label: { en: "Cold", de: "Kälte" } },
  { id: "Lightning", category: "damage", label: { en: "Lightning", de: "Blitz" } },
  { id: "Chaos", category: "damage", label: { en: "Chaos", de: "Chaos" } },

  // Playstyle
  { id: "Melee", category: "playstyle", label: { en: "Melee", de: "Nahkampf" } },
  { id: "Ranged", category: "playstyle", label: { en: "Ranged", de: "Fernkampf" } },
  { id: "Spell", category: "playstyle", label: { en: "Spell", de: "Zauber" } },
  { id: "Projectile", category: "playstyle", label: { en: "Projectile", de: "Projektil" } },
  { id: "Area", category: "playstyle", label: { en: "Area / AoE", de: "Fläche / AoE" } },
  { id: "Slam", category: "playstyle", label: { en: "Slam", de: "Schmetterschlag" } },
  { id: "Strike", category: "playstyle", label: { en: "Strike", de: "Hieb" } },
  { id: "Channelling", category: "playstyle", label: { en: "Channelling", de: "Kanalisieren" } },
  { id: "DoT", category: "playstyle", label: { en: "Damage over Time", de: "Schaden über Zeit" } },
  { id: "Crit", category: "playstyle", label: { en: "Critical Hits", de: "Kritische Treffer" } },

  // Ailments & Synergies
  { id: "Freeze", category: "synergy", label: { en: "Freeze", de: "Einfrieren" } },
  { id: "Ignite", category: "synergy", label: { en: "Ignite", de: "Entzünden" } },
  { id: "Shock", category: "synergy", label: { en: "Shock", de: "Schock" } },
  { id: "Bleed", category: "synergy", label: { en: "Bleed", de: "Blutung" } },
  { id: "Poison", category: "synergy", label: { en: "Poison", de: "Gift" } },
  { id: "Stun", category: "synergy", label: { en: "Stun", de: "Betäubung" } },
  { id: "ArmourBreak", category: "synergy", label: { en: "Armour Break", de: "Rüstungsbruch" } },
  { id: "Rage", category: "synergy", label: { en: "Rage", de: "Wut" } },
  { id: "Charges", category: "synergy", label: { en: "Charges", de: "Ladungen" } },

  // Defense
  { id: "Armour", category: "defense", label: { en: "Armour", de: "Rüstung" } },
  { id: "Evasion", category: "defense", label: { en: "Evasion", de: "Ausweichen" } },
  { id: "EnergyShield", category: "defense", label: { en: "Energy Shield", de: "Energieschild" } },
  { id: "Block", category: "defense", label: { en: "Block", de: "Blocken" } },
  { id: "Life", category: "defense", label: { en: "Life", de: "Leben" } },
  { id: "Mana", category: "defense", label: { en: "Mana", de: "Mana" } },
] as const;

const FOCUS_TAG_BY_ID: ReadonlyMap<string, FocusTagDefinition> = new Map(
  FOCUS_TAG_CATALOG.map((tag) => [tag.id, tag]),
);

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
