import type { SkillRole } from "./build-plan.js";
import type { SkillDefinition } from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import {
  getSkillBoardCategory,
  isSpiritBoardSkill,
  type SkillBoardCategory,
} from "./skill-categorization.js";

export const DAMAGE_TYPE_FILTERS = [
  "physical",
  "fire",
  "cold",
  "lightning",
  "chaos",
] as const;
export type DamageTypeFilter = (typeof DAMAGE_TYPE_FILTERS)[number];

export interface DamageTypeFilterMeta {
  readonly id: DamageTypeFilter;
  readonly focusTagId: string;
  readonly label: LocalizedText;
}

export const DAMAGE_TYPE_FILTER_META: readonly DamageTypeFilterMeta[] = [
  {
    id: "physical",
    focusTagId: "Physical",
    label: { en: "Physical", de: "Physisch" },
  },
  { id: "fire", focusTagId: "Fire", label: { en: "Fire", de: "Feuer" } },
  { id: "cold", focusTagId: "Cold", label: { en: "Cold", de: "Kälte" } },
  {
    id: "lightning",
    focusTagId: "Lightning",
    label: { en: "Lightning", de: "Blitz" },
  },
  { id: "chaos", focusTagId: "Chaos", label: { en: "Chaos", de: "Chaos" } },
] as const;

export const SKILL_ARCHETYPE_IDS = [
  "shapeshift",
  "melee",
  "elementalSpells",
  "occultPhysicalSpells",
  "ranged",
  "minionsTotems",
  "warcryUtility",
  "spiritBuffs",
  "all",
] as const;
export type SkillArchetypeId = (typeof SKILL_ARCHETYPE_IDS)[number];

export interface SkillSubformDefinition {
  readonly id: string;
  readonly label: LocalizedText;
  readonly focusTags: readonly string[];
  readonly matches: (skill: SkillDefinition) => boolean;
}

export interface SkillArchetypeDefinition {
  readonly id: SkillArchetypeId;
  readonly label: LocalizedText;
  readonly description: LocalizedText;
  readonly focusTags: readonly string[];
  readonly preferredRoles: readonly SkillRole[];
  readonly subforms: readonly SkillSubformDefinition[];
  readonly matches: (skill: SkillDefinition) => boolean;
}

export interface SkillArchetypeOption {
  readonly definition: SkillArchetypeDefinition;
  readonly skillCount: number;
  readonly isHighlighted: boolean;
  readonly matchedFocusTags: readonly string[];
  readonly subforms: readonly SkillSubformOption[];
}

export interface SkillSubformOption {
  readonly definition: SkillSubformDefinition;
  readonly skillCount: number;
  readonly isHighlighted: boolean;
}

export interface SkillFilterInput {
  readonly archetypeId?: SkillArchetypeId | null;
  readonly subformId?: string | null;
  readonly damageType?: DamageTypeFilter | null;
  /** Optional board-category scope/pre-filter (`"active"` vs. `"spirit"`). */
  readonly boardCategory?: SkillBoardCategory | null;
  readonly searchQuery?: string;
  readonly focusTags?: readonly string[];
  readonly role?: SkillRole;
  readonly locale?: SupportedLocale;
}

export interface RankedSkillResult {
  readonly skill: SkillDefinition;
  readonly score: number;
  readonly matchedFocusTags: readonly string[];
  readonly isProfileMatch: boolean;
}

function hasTag(skill: SkillDefinition, tag: string): boolean {
  const lower = tag.toLowerCase();
  return skill.tags.includes(lower);
}

function hasSkillType(skill: SkillDefinition, skillType: string): boolean {
  return skill.skillTypes.includes(skillType);
}

function isSpellSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "spell") || skill.gemType === "Spell";
}

function isShapeshiftSkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "shapeshift") ||
    hasSkillType(skill, "Shapeshift") ||
    isBearSkill(skill) ||
    isWolfSkill(skill) ||
    isWyvernSkill(skill)
  );
}

function isBearSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "bear") || hasSkillType(skill, "Bear");
}

function isWolfSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "wolf") || hasSkillType(skill, "Wolf");
}

function isWyvernSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "wyvern") || hasSkillType(skill, "Wyvern");
}

function isMeleeSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "melee") || hasSkillType(skill, "Melee");
}

function isRangedSkill(skill: SkillDefinition): boolean {
  return (
    (hasTag(skill, "attack") &&
      (hasTag(skill, "projectile") ||
        hasTag(skill, "bow") ||
        hasTag(skill, "crossbow") ||
        hasTag(skill, "ammunition"))) ||
    hasTag(skill, "bow") ||
    hasTag(skill, "crossbow")
  );
}

function isElementalSpellSkill(skill: SkillDefinition): boolean {
  return (
    isSpellSkill(skill) &&
    (hasTag(skill, "fire") ||
      hasTag(skill, "cold") ||
      hasTag(skill, "lightning"))
  );
}

function isOccultPhysicalSpellSkill(skill: SkillDefinition): boolean {
  return (
    isSpellSkill(skill) &&
    (hasTag(skill, "chaos") ||
      hasTag(skill, "physical") ||
      hasTag(skill, "curse") ||
      hasTag(skill, "bone") ||
      hasTag(skill, "duration"))
  );
}

function isMinionOrTotemSkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "minion") ||
    hasTag(skill, "totem") ||
    hasTag(skill, "companion") ||
    skill.gemType === "Minion" ||
    skill.gemType === "Totem"
  );
}

function isWarcryOrUtilitySkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "warcry") ||
    hasTag(skill, "mark") ||
    hasTag(skill, "curse") ||
    hasTag(skill, "travel") ||
    hasTag(skill, "guard") ||
    hasTag(skill, "banner") ||
    skill.gemType === "Warcry" ||
    skill.gemType === "Mark" ||
    skill.gemType === "Banner" ||
    skill.gemType === "Blocking"
  );
}

function isSpiritOrBuffSkill(skill: SkillDefinition): boolean {
  return isSpiritBoardSkill(skill);
}

export const SKILL_ARCHETYPES: readonly SkillArchetypeDefinition[] = [
  {
    id: "shapeshift",
    label: { en: "Shapeshift", de: "Gestaltwandeln" },
    description: {
      en: "Bear, Wolf & Wyvern primal forms",
      de: "Bär-, Wolf- & Wyvern-Formen",
    },
    focusTags: ["Shapeshift", "Bear", "Wolf", "Wyvern"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isShapeshiftSkill,
    subforms: [
      {
        id: "bear",
        label: { en: "Bear", de: "Bär" },
        focusTags: ["Bear"],
        matches: (skill) => isShapeshiftSkill(skill) && isBearSkill(skill),
      },
      {
        id: "wolf",
        label: { en: "Wolf", de: "Wolf" },
        focusTags: ["Wolf"],
        matches: (skill) => isShapeshiftSkill(skill) && isWolfSkill(skill),
      },
      {
        id: "wyvern",
        label: { en: "Wyvern", de: "Wyvern" },
        focusTags: ["Wyvern"],
        matches: (skill) => isShapeshiftSkill(skill) && isWyvernSkill(skill),
      },
    ],
  },
  {
    id: "melee",
    label: { en: "Melee", de: "Nahkampf" },
    description: {
      en: "Slams, Strikes & close-quarters attacks",
      de: "Schmetterschläge, Hiebe & Nahkampf-Angriffe",
    },
    focusTags: ["Melee", "Slam", "Strike", "Stun", "ArmourBreak", "Rage"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isMeleeSkill,
    subforms: [
      {
        id: "slam",
        label: { en: "Slam", de: "Schmetterschlag" },
        focusTags: ["Slam"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "slam"),
      },
      {
        id: "strike",
        label: { en: "Strike", de: "Hieb" },
        focusTags: ["Strike"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "strike"),
      },
      {
        id: "meleeArea",
        label: { en: "Area / AoE", de: "Fläche / AoE" },
        focusTags: ["Area"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "area"),
      },
    ],
  },
  {
    id: "elementalSpells",
    label: { en: "Elemental Spells", de: "Elementarzauber" },
    description: {
      en: "Fire, Cold & Lightning spellcasting",
      de: "Feuer-, Kälte- & Blitz-Zauber",
    },
    focusTags: ["Spell", "Fire", "Cold", "Lightning", "Freeze", "Ignite", "Shock"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isElementalSpellSkill,
    subforms: [
      {
        id: "fireSpell",
        label: { en: "Fire", de: "Feuer" },
        focusTags: ["Fire", "Ignite"],
        matches: (skill) => isElementalSpellSkill(skill) && hasTag(skill, "fire"),
      },
      {
        id: "coldSpell",
        label: { en: "Cold", de: "Kälte" },
        focusTags: ["Cold", "Freeze"],
        matches: (skill) => isElementalSpellSkill(skill) && hasTag(skill, "cold"),
      },
      {
        id: "lightningSpell",
        label: { en: "Lightning", de: "Blitz" },
        focusTags: ["Lightning", "Shock"],
        matches: (skill) =>
          isElementalSpellSkill(skill) && hasTag(skill, "lightning"),
      },
    ],
  },
  {
    id: "ranged",
    label: { en: "Ranged & Projectiles", de: "Fernkampf & Projektile" },
    description: {
      en: "Bows, Crossbows & projectile attacks",
      de: "Bögen, Armbrüste & Projektil-Angriffe",
    },
    focusTags: ["Ranged", "Projectile", "Poison", "Bleed"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isRangedSkill,
    subforms: [
      {
        id: "projectileAttack",
        label: { en: "Projectiles", de: "Projektile" },
        focusTags: ["Projectile"],
        matches: (skill) =>
          isRangedSkill(skill) && hasTag(skill, "projectile"),
      },
      {
        id: "ammunition",
        label: { en: "Crossbow / Ammo", de: "Armbrust / Munition" },
        focusTags: ["Ranged"],
        matches: (skill) =>
          isRangedSkill(skill) &&
          (hasTag(skill, "ammunition") || hasTag(skill, "crossbow")),
      },
    ],
  },
  {
    id: "occultPhysicalSpells",
    label: { en: "Chaos & Physical Spells", de: "Chaos- & Physische Zauber" },
    description: {
      en: "Chaos DoTs, curses & physical spellcasting",
      de: "Chaos-DoTs, Flüche & physische Zauber",
    },
    focusTags: ["Spell", "Chaos", "Physical", "DoT", "Poison"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isOccultPhysicalSpellSkill,
    subforms: [
      {
        id: "chaosSpell",
        label: { en: "Chaos", de: "Chaos" },
        focusTags: ["Chaos"],
        matches: (skill) =>
          isOccultPhysicalSpellSkill(skill) && hasTag(skill, "chaos"),
      },
      {
        id: "physicalSpell",
        label: { en: "Physical", de: "Physisch" },
        focusTags: ["Physical"],
        matches: (skill) =>
          isOccultPhysicalSpellSkill(skill) && hasTag(skill, "physical"),
      },
    ],
  },
  {
    id: "minionsTotems",
    label: { en: "Minions & Totems", de: "Kreaturen & Totems" },
    description: {
      en: "Summoned minions, companions & totems",
      de: "Beschworene Kreaturen, Begleiter & Totems",
    },
    focusTags: ["Minion", "Totem", "Companion"],
    preferredRoles: ["clear", "setup", "spirit"],
    matches: isMinionOrTotemSkill,
    subforms: [
      {
        id: "minion",
        label: { en: "Minions", de: "Kreaturen" },
        focusTags: ["Minion"],
        matches: (skill) =>
          hasTag(skill, "minion") || skill.gemType === "Minion",
      },
      {
        id: "totem",
        label: { en: "Totems", de: "Totems" },
        focusTags: ["Totem"],
        matches: (skill) => hasTag(skill, "totem") || skill.gemType === "Totem",
      },
      {
        id: "companion",
        label: { en: "Companions", de: "Begleiter" },
        focusTags: ["Companion"],
        matches: (skill) => hasTag(skill, "companion"),
      },
    ],
  },
  {
    id: "warcryUtility",
    label: { en: "Warcry, Marks & Utility", de: "Kriegsschreie, Male & Utility" },
    description: {
      en: "Warcries, curses, marks, guard & travel skills",
      de: "Kriegsschreie, Flüche, Male, Schutz- & Bewegungs-Skills",
    },
    focusTags: ["Warcry"],
    preferredRoles: ["utility", "setup"],
    matches: isWarcryOrUtilitySkill,
    subforms: [
      {
        id: "warcry",
        label: { en: "Warcry", de: "Kriegsschrei" },
        focusTags: ["Warcry"],
        matches: (skill) =>
          hasTag(skill, "warcry") || skill.gemType === "Warcry",
      },
      {
        id: "curseMark",
        label: { en: "Curse & Mark", de: "Fluch & Mal" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "curse") ||
          hasTag(skill, "mark") ||
          skill.gemType === "Mark",
      },
      {
        id: "mobility",
        label: { en: "Mobility & Guard", de: "Bewegung & Schutz" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "travel") ||
          hasTag(skill, "guard") ||
          skill.gemType === "Blocking",
      },
    ],
  },
  {
    id: "spiritBuffs",
    label: { en: "Spirit & Persistent Buffs", de: "Spirit & Dauerhafte Buffs" },
    description: {
      en: "Spirit reservations, heralds, auras & meta triggers",
      de: "Spirit-Reservierungen, Herolde, Auren & Meta-Trigger",
    },
    focusTags: ["Armour", "Evasion", "EnergyShield", "Block", "Life", "Mana"],
    preferredRoles: ["spirit", "utility"],
    matches: isSpiritOrBuffSkill,
    subforms: [
      {
        id: "spiritReserved",
        label: { en: "Spirit Reservation", de: "Spirit-Reservierung" },
        focusTags: [],
        matches: (skill) =>
          skill.spiritReservation !== undefined && skill.spiritReservation > 0,
      },
      {
        id: "metaTrigger",
        label: { en: "Meta & Trigger", de: "Meta & Trigger" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "meta") ||
          hasTag(skill, "trigger") ||
          skill.gemType === "Meta",
      },
    ],
  },
  {
    id: "all",
    label: { en: "All Skills", de: "Alle Skills" },
    description: {
      en: "Browse or search every active skill without archetype filter",
      de: "Alle aktiven Skills ohne Archetyp-Filter durchsuchen",
    },
    focusTags: [],
    preferredRoles: [],
    matches: () => true,
    subforms: [],
  },
] as const;

const ARCHETYPE_BY_ID: ReadonlyMap<SkillArchetypeId, SkillArchetypeDefinition> =
  new Map(SKILL_ARCHETYPES.map((def) => [def.id, def]));

export function getSkillArchetypeById(
  id: SkillArchetypeId,
): SkillArchetypeDefinition | undefined {
  return ARCHETYPE_BY_ID.get(id);
}

/**
 * Checks whether a given skill matches a focus tag from `FOCUS_TAG_CATALOG` (or custom tag).
 */
export function skillMatchesFocusTag(
  skill: SkillDefinition,
  focusTag: string,
): boolean {
  const normalized = focusTag.trim().toLowerCase();
  if (normalized.length === 0) return false;

  if (skill.tags.includes(normalized)) return true;
  if (skill.skillTypes.some((st) => st.toLowerCase() === normalized)) {
    return true;
  }
  if (skill.produces.some((m) => m.toLowerCase() === normalized)) return true;
  if (skill.consumes.some((m) => m.toLowerCase() === normalized)) return true;

  switch (normalized) {
    case "ranged":
      return isRangedSkill(skill);
    case "dot":
      return (
        hasTag(skill, "duration") &&
        (hasTag(skill, "chaos") ||
          hasTag(skill, "fire") ||
          hasTag(skill, "physical"))
      );
    case "crit":
      return hasTag(skill, "critical") || hasTag(skill, "crit");
    case "charges":
      return (
        skill.produces.some((m) => m.endsWith("Charge")) ||
        skill.consumes.some((m) => m.endsWith("Charge"))
      );
    case "armourbreak":
      return (
        skill.produces.includes("ArmourBreak") ||
        skill.consumes.includes("ArmourBreak")
      );
    case "energyshield":
      return hasTag(skill, "energyshield") || hasTag(skill, "es");
    default:
      return false;
  }
}

/**
 * Returns top-down archetype options with skill counts and build-profile highlighting.
 * Highlighted archetypes are sorted first while keeping all archetypes selectable.
 *
 * Works without a required `role` (for the free Macro Board skill picker) and
 * optionally scopes counts & highlighting to a `boardCategory` (`"active"` or `"spirit"`).
 */
export function getSkillArchetypeOptions(
  skills: readonly SkillDefinition[],
  options?: {
    readonly focusTags?: readonly string[];
    readonly role?: SkillRole;
    readonly boardCategory?: SkillBoardCategory | null;
  },
): readonly SkillArchetypeOption[] {
  const focusSet = new Set(
    (options?.focusTags ?? []).map((tag) => tag.trim().toLowerCase()),
  );
  const targetRole = options?.role;
  const targetBoardCategory = options?.boardCategory ?? null;
  const scopedSkills = targetBoardCategory
    ? skills.filter(
        (skill) => getSkillBoardCategory(skill) === targetBoardCategory,
      )
    : skills;

  const built = SKILL_ARCHETYPES.map((definition, index) => {
    const matchingSkills = scopedSkills.filter(definition.matches);
    const matchedFocusTags = definition.focusTags.filter((tag) =>
      focusSet.has(tag.toLowerCase()),
    );

    const directContextMatch =
      ((targetRole === "spirit" || targetBoardCategory === "spirit") &&
        definition.id === "spiritBuffs") ||
      (targetRole === "utility" && definition.id === "warcryUtility");

    const isHighlighted =
      definition.id !== "all" &&
      (matchedFocusTags.length > 0 || directContextMatch);

    const subforms: SkillSubformOption[] = definition.subforms.map((sub) => ({
      definition: sub,
      skillCount: matchingSkills.filter(sub.matches).length,
      isHighlighted: sub.focusTags.some((tag) =>
        focusSet.has(tag.toLowerCase()),
      ),
    }));

    return {
      option: {
        definition,
        skillCount: matchingSkills.length,
        isHighlighted,
        matchedFocusTags,
        subforms,
      } satisfies SkillArchetypeOption,
      index,
      matchWeight:
        (directContextMatch ? 3 : 0) + matchedFocusTags.length * 2,
    };
  });

  return built
    .sort((a, b) => {
      if (a.option.definition.id === "all") return 1;
      if (b.option.definition.id === "all") return -1;
      if (a.option.isHighlighted !== b.option.isHighlighted) {
        return a.option.isHighlighted ? -1 : 1;
      }
      if (a.matchWeight !== b.matchWeight) {
        return b.matchWeight - a.matchWeight;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.option);
}

function getRoleAffinityScore(skill: SkillDefinition, role: SkillRole): number {
  switch (role) {
    case "spirit":
      if (skill.spiritReservation !== undefined && skill.spiritReservation > 0) {
        return 4;
      }
      if (isSpiritBoardSkill(skill)) return 3;
      return 0;
    case "utility":
      if (isWarcryOrUtilitySkill(skill)) return 3;
      return 0;
    case "payoff":
      if (hasTag(skill, "payoff") || skill.consumes.length > 0) return 3;
      if (hasTag(skill, "slam") || hasTag(skill, "channelling")) return 1;
      return 0;
    case "setup":
      if (skill.produces.length > 0) return 3;
      if (hasTag(skill, "warcry") || hasTag(skill, "curse") || hasTag(skill, "mark")) {
        return 2;
      }
      return 0;
    case "clear":
      if (
        (hasTag(skill, "area") || hasTag(skill, "projectile") || hasTag(skill, "nova")) &&
        (hasTag(skill, "attack") || isSpellSkill(skill))
      ) {
        return 2;
      }
      return 0;
  }
}

function matchesSearchQuery(
  skill: SkillDefinition,
  rawQuery: string,
): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return true;

  const haystack = [
    skill.name,
    skill.localizedName.en,
    skill.localizedName.de ?? "",
    skill.gemType,
    skill.tagString,
    ...skill.tags,
    ...skill.weaponRequirements,
    ...skill.produces,
    ...skill.consumes,
    skill.description,
  ]
    .join(" ")
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

/**
 * Filters and ranks active skills for the top-down skill picker.
 * Never locks out skills outside the build profile; profile tags only boost and highlight matches.
 */
export function filterAndRankSkills(
  skills: readonly SkillDefinition[],
  input: SkillFilterInput,
): readonly RankedSkillResult[] {
  const archetype = input.archetypeId
    ? getSkillArchetypeById(input.archetypeId)
    : undefined;
  const subform =
    archetype && input.subformId
      ? archetype.subforms.find((item) => item.id === input.subformId)
      : undefined;

  const damageType = input.damageType ?? null;
  const boardCategory = input.boardCategory ?? null;
  const searchQuery = input.searchQuery?.trim() ?? "";
  const focusTags = input.focusTags ?? [];
  const locale = input.locale ?? DEFAULT_LOCALE;

  const ranked: RankedSkillResult[] = [];

  for (const skill of skills) {
    if (boardCategory && getSkillBoardCategory(skill) !== boardCategory) {
      continue;
    }
    if (archetype && !archetype.matches(skill)) continue;
    if (subform && !subform.matches(skill)) continue;
    if (damageType && !hasTag(skill, damageType)) continue;
    if (searchQuery.length > 0 && !matchesSearchQuery(skill, searchQuery)) {
      continue;
    }

    const matchedFocusTags = focusTags.filter((tag) =>
      skillMatchesFocusTag(skill, tag),
    );
    const focusScore = matchedFocusTags.length * 4;
    const roleScore = input.role ? getRoleAffinityScore(skill, input.role) : 0;

    ranked.push({
      skill,
      score: focusScore + roleScore,
      matchedFocusTags,
      isProfileMatch: matchedFocusTags.length > 0,
    });
  }

  return ranked.sort((a, b) => {
    if (a.score !== b.score) {
      return b.score - a.score;
    }
    const nameA =
      resolveLocalizedText(a.skill.localizedName, locale) ?? a.skill.name;
    const nameB =
      resolveLocalizedText(b.skill.localizedName, locale) ?? b.skill.name;
    const cmp = nameA.localeCompare(nameB);
    if (cmp !== 0) return cmp;
    return a.skill.id.localeCompare(b.skill.id);
  });
}

const LOW_PRIORITY_DISPLAY_TAGS: ReadonlySet<string> = new Set([
  "strength",
  "dexterity",
  "intelligence",
  "repeatable",
  "sustained",
  "conditional",
]);

const HIGH_PRIORITY_DISPLAY_TAGS: readonly string[] = [
  "shapeshift",
  "bear",
  "wolf",
  "wyvern",
  "fire",
  "cold",
  "lightning",
  "chaos",
  "physical",
  "melee",
  "spell",
  "attack",
  "projectile",
  "area",
  "slam",
  "strike",
  "payoff",
  "minion",
  "totem",
  "warcry",
  "persistent",
  "aura",
  "channelling",
  "travel",
  "curse",
  "mark",
];

/**
 * Selects the most informative gameplay tags for compact display on a Macro Board skill card.
 */
export function getKeySkillTags(
  skill: SkillDefinition,
  maxTags = 5,
): readonly string[] {
  const uniqueTags = Array.from(new Set(skill.tags));
  const prioritized = uniqueTags
    .filter((tag) => !LOW_PRIORITY_DISPLAY_TAGS.has(tag))
    .sort((a, b) => {
      const idxA = HIGH_PRIORITY_DISPLAY_TAGS.indexOf(a);
      const idxB = HIGH_PRIORITY_DISPLAY_TAGS.indexOf(b);
      const rankA = idxA === -1 ? HIGH_PRIORITY_DISPLAY_TAGS.length : idxA;
      const rankB = idxB === -1 ? HIGH_PRIORITY_DISPLAY_TAGS.length : idxB;
      if (rankA !== rankB) return rankA - rankB;
      return a.localeCompare(b);
    });

  if (prioritized.length >= maxTags) {
    return prioritized.slice(0, maxTags);
  }

  const fallback = uniqueTags.filter((tag) =>
    LOW_PRIORITY_DISPLAY_TAGS.has(tag),
  );
  return [...prioritized, ...fallback].slice(0, maxTags);
}
