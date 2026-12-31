import {
  MECHANIC_TAGS,
  type IngameKeywordEntry,
  type MechanicTag,
} from "./data-types.js";
import { resolveLocalizedText, type SupportedLocale } from "./i18n.js";

/**
 * Exhaustive mapping from internal `MechanicTag` values to canonical PoE 2
 * `KeywordPopups` IDs from `repoe-fork/poe2` (`data/keywords.json`).
 */
export const MECHANIC_TAG_TO_KEYWORD_ID: Readonly<Record<MechanicTag, string>> =
  {
    ArmourBreak: "ArmourBreak",
    Bleed: "Bleeding",
    Blind: "Blind",
    Chill: "Chill",
    Corpse: "Corpse",
    Curse: "Curse",
    Daze: "Daze",
    Detonate: "Detonator",
    Electrocute: "Electrocute",
    Empower: "Empowered",
    EnduranceCharge: "Charges",
    Exposure: "Exposure",
    Freeze: "Freeze",
    FrenzyCharge: "Charges",
    Glory: "Glory",
    Hinder: "Hinder",
    Ignite: "Ignite",
    Infusion: "ElementalInfusion",
    Maim: "Maim",
    Mark: "Mark",
    Parried: "ParriedDebuff",
    Pin: "Pinned",
    Poison: "Poison",
    PowerCharge: "Charges",
    Rage: "Rage",
    Shock: "Shock",
    Stun: "Stun",
  };

/**
 * Mapping from normalized skill/support/focus tags (lowercase, spaces/hyphens
 * converted to underscores) to canonical PoE 2 `KeywordPopups` IDs.
 *
 * Tags without an accurate skill/gameplay keyword in PoE 2 (e.g. `repeatable`,
 * or `pack` which refers to monster packs in KeywordPopups) are intentionally
 * omitted so they do not display misleading tooltips.
 */
export const SKILL_TAG_TO_KEYWORD_ID: Readonly<Record<string, string>> = {
  active_blocking: "ActiveBlocking",
  ailment: "Ailments",
  ailments: "Ailments",
  ammunition: "Ammunition",
  aoe: "AoESkill",
  area: "AoESkill",
  area_of_effect: "AoESkill",
  armour: "Armour",
  armour_break: "ArmourBreak",
  attack: "Attack",
  aura: "Aura",
  banner: "Banner",
  bear: "Bear",
  bleed: "Bleeding",
  bleeding: "Bleeding",
  blind: "Blind",
  bone: "BoneSkill",
  buff: "Buff",
  chain: "Chain",
  chaining: "Chain",
  channelling: "Channelling",
  chaos: "Chaos",
  charge: "Charges",
  charges: "Charges",
  chill: "Chill",
  cold: "Cold",
  command: "Command",
  companion: "Companion",
  conditional: "Conditional",
  corpse: "Corpse",
  crit: "Critical",
  critical: "Critical",
  curse: "Curse",
  daze: "Daze",
  detonate: "Detonator",
  detonator: "Detonator",
  dexterity: "Dexterity",
  duration: "DurationSkill",
  elemental: "ElementalDamage",
  empower: "Empowered",
  empowered: "Empowered",
  endurance_charge: "Charges",
  energy_shield: "EnergyShield",
  es: "EnergyShield",
  evasion: "Evasion",
  exposure: "Exposure",
  fire: "Fire",
  fragment: "Fragment",
  freeze: "Freeze",
  frenzy_charge: "Charges",
  glory: "Glory",
  grenade: "Grenade",
  hazard: "Hazard",
  herald: "Herald",
  hinder: "Hinder",
  ignite: "Ignite",
  infusion: "ElementalInfusion",
  intelligence: "Intelligence",
  invocation: "Invocation",
  lightning: "Lightning",
  lineage: "LineageSupports",
  link: "Link",
  maim: "Maim",
  mark: "Mark",
  melee: "Melee",
  merging: "Merging",
  meta: "Meta",
  minion: "Minion",
  nova: "Nova",
  orb: "Orb",
  parried: "ParriedDebuff",
  payoff: "Payoff",
  persistent: "Persistent",
  physical: "Physical",
  pin: "Pinned",
  pinned: "Pinned",
  plant: "Plant",
  poison: "Poison",
  power_charge: "Charges",
  projectile: "Projectile",
  rage: "Rage",
  remnant: "Remnant",
  shapeshift: "Shapeshift",
  shock: "Shock",
  slam: "Slam",
  spell: "Spell",
  spirit: "Spirit",
  stages: "GainsStages",
  storm: "Storm",
  strength: "Strength",
  strike: "Strike",
  stun: "Stun",
  sustained: "Sustained",
  sword: "Sword",
  totem: "Totem",
  trap: "Trap",
  travel: "Travel",
  trigger: "Trigger",
  undead: "Undead",
  warcry: "Warcry",
  werewolf: "Werewolf",
  wind: "Wind",
  wolf: "Werewolf",
  wyvern: "Wyvern",
};

/**
 * Small alias table for minor typos or plural keys found in PoE 2's raw
 * `[Key|Label]` cross-reference markup.
 */
const RAW_REFERENCE_ALIASES: Readonly<Record<string, string>> = {
  Hits: "Hit",
  Elemental: "ElementalDamage",
};

/**
 * Official PoE 2 combat-state and mechanic `KeywordPopups` IDs that appear
 * frequently in support descriptions and explanations (even when they do not
 * correspond to a `MechanicTag` or `SkillTag`).
 */
export const COMBAT_STATE_KEYWORD_SEED_IDS: readonly string[] = [
  "AncestralBoost",
  "CriticalWeakness",
  "CullingStrike",
  "Guard",
  "HeavyStun",
  "Immobilised",
  "Impale",
  "Intimidate",
  "LowLife",
  "Presence",
  "Recently",
  "Surrounded",
  "Thorns",
  "UnholyMight",
  "Withered",
];

/**
 * Deterministically sorted list of canonical PoE 2 keyword IDs used as seeds
 * when building `data/generated/keywords.json`.
 */
export const INGAME_KEYWORD_SEED_IDS: readonly string[] = Array.from(
  new Set([
    ...MECHANIC_TAGS.map((tag) => MECHANIC_TAG_TO_KEYWORD_ID[tag]),
    ...Object.values(SKILL_TAG_TO_KEYWORD_ID),
    ...COMBAT_STATE_KEYWORD_SEED_IDS,
  ]),
).sort((a, b) => a.localeCompare(b, "en"));

export type IngameKeywordCollection =
  | readonly IngameKeywordEntry[]
  | ReadonlyMap<string, IngameKeywordEntry>;

export interface ResolvedIngameKeyword {
  readonly id: string;
  readonly term: string;
  readonly description: string;
}

export type IngameKeywordTextSegment =
  | {
      readonly kind: "text";
      readonly text: string;
    }
  | {
      readonly kind: "reference";
      readonly keywordId: string;
      readonly label: string;
      /** True when `keywordId` exists in the keyword index and can be drilled into. */
      readonly resolvable: boolean;
    };

export interface ParsedIngameKeywordParagraph {
  readonly segments: readonly IngameKeywordTextSegment[];
}

const KEYWORD_REF_RE = /\[([^\]|]+?)(?:\|([^\]]+?))?\]/g;

export function normalizeTagForKeywordLookup(rawTag: string): string {
  return rawTag
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_");
}

export function resolveKeywordReferenceAlias(rawKey: string): string {
  const trimmed = rawKey.trim();
  return RAW_REFERENCE_ALIASES[trimmed] ?? trimmed;
}

export function resolveMechanicKeywordId(mechanic: MechanicTag): string {
  return MECHANIC_TAG_TO_KEYWORD_ID[mechanic];
}

export function resolveSkillTagKeywordId(tag: string): string | undefined {
  const directLower = tag
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_");
  if (!directLower) {
    return undefined;
  }
  if (SKILL_TAG_TO_KEYWORD_ID[directLower]) {
    return SKILL_TAG_TO_KEYWORD_ID[directLower];
  }

  const camelNormalized = normalizeTagForKeywordLookup(tag);
  return SKILL_TAG_TO_KEYWORD_ID[camelNormalized];
}

export function buildIngameKeywordIndex(
  entries: readonly IngameKeywordEntry[],
): ReadonlyMap<string, IngameKeywordEntry> {
  const map = new Map<string, IngameKeywordEntry>();
  for (const entry of entries) {
    map.set(entry.id, entry);
  }
  return map;
}

function getRawKeywordEntry(
  keywordId: string,
  keywords: IngameKeywordCollection,
): IngameKeywordEntry | undefined {
  const canonicalId = resolveKeywordReferenceAlias(keywordId);
  if (keywords instanceof Map) {
    return keywords.get(canonicalId);
  }
  return (keywords as readonly IngameKeywordEntry[]).find(
    (entry) => entry.id === canonicalId,
  );
}

export function resolveLocalizedIngameKeyword(
  entry: IngameKeywordEntry,
  locale: SupportedLocale,
): ResolvedIngameKeyword {
  return {
    id: entry.id,
    term: resolveLocalizedText(entry.term, locale) ?? entry.term.en,
    description:
      resolveLocalizedText(entry.description, locale) ?? entry.description.en,
  };
}

export function lookupIngameKeywordById(
  keywordId: string | undefined,
  keywords: IngameKeywordCollection,
  locale: SupportedLocale,
): ResolvedIngameKeyword | undefined {
  if (!keywordId) return undefined;
  const entry = getRawKeywordEntry(keywordId, keywords);
  if (!entry) return undefined;
  return resolveLocalizedIngameKeyword(entry, locale);
}

export function lookupMechanicKeyword(
  mechanic: MechanicTag | undefined,
  keywords: IngameKeywordCollection,
  locale: SupportedLocale,
): ResolvedIngameKeyword | undefined {
  if (!mechanic) return undefined;
  return lookupIngameKeywordById(
    resolveMechanicKeywordId(mechanic),
    keywords,
    locale,
  );
}

export function lookupSkillTagKeyword(
  tag: string | undefined,
  keywords: IngameKeywordCollection,
  locale: SupportedLocale,
): ResolvedIngameKeyword | undefined {
  if (!tag) return undefined;
  const directId = resolveSkillTagKeywordId(tag);
  if (directId) {
    return lookupIngameKeywordById(directId, keywords, locale);
  }
  return undefined;
}

/**
 * Extracts all canonical cross-reference keyword IDs referenced inside a raw
 * PoE 2 keyword description string (supporting both `[Key|Label]` and `[Key]`).
 */
export function extractIngameKeywordReferences(
  rawText: string,
): readonly string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(KEYWORD_REF_RE.source, "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    const rawKey = match[1];
    if (!rawKey) continue;
    const canonicalId = resolveKeywordReferenceAlias(rawKey);
    if (!seen.has(canonicalId)) {
      seen.add(canonicalId);
      refs.push(canonicalId);
    }
  }
  return refs;
}

/**
 * Parses a single line/block of PoE 2 keyword explanation text containing
 * `[Key|Label]` and `[Key]` cross-references into structured segments without
 * leaving raw bracket markup in rendered UI text.
 */
export function parseIngameKeywordText(
  rawText: string,
  keywords?: IngameKeywordCollection,
): readonly IngameKeywordTextSegment[] {
  const segments: IngameKeywordTextSegment[] = [];
  const regex = new RegExp(KEYWORD_REF_RE.source, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: "text",
        text: rawText.slice(lastIndex, match.index),
      });
    }

    const rawKey = (match[1] ?? "").trim();
    const explicitLabel = match[2]?.trim();
    const keywordId = resolveKeywordReferenceAlias(rawKey);
    const label = explicitLabel && explicitLabel.length > 0 ? explicitLabel : rawKey;
    const resolvable = keywords
      ? getRawKeywordEntry(keywordId, keywords) !== undefined
      : false;

    segments.push({
      kind: "reference",
      keywordId,
      label,
      resolvable,
    });

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < rawText.length) {
    segments.push({
      kind: "text",
      text: rawText.slice(lastIndex),
    });
  }

  return segments;
}

/**
 * Normalizes line breaks and splits a PoE 2 keyword explanation into
 * paragraphs of structured `IngameKeywordTextSegment`s.
 */
export function parseIngameKeywordParagraphs(
  rawText: string,
  keywords?: IngameKeywordCollection,
): readonly ParsedIngameKeywordParagraph[] {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) {
    return [];
  }

  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => ({
      segments: parseIngameKeywordText(line, keywords),
    }));
}
