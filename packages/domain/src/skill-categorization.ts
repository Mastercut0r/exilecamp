import type { MechanicTag, SkillDefinition } from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

/**
 * The two structural board sections mirroring PoE 2's natural skill split:
 * - `"active"`: hotbar skills (attacks, spells, warcries, marks, curses, totems, utility)
 * - `"spirit"`: persistent reservations, heralds, auras, triggers, and companions
 */
export const SKILL_BOARD_CATEGORIES = ["active", "spirit"] as const;
export type SkillBoardCategory = (typeof SKILL_BOARD_CATEGORIES)[number];

export interface SkillBoardCategoryMeta {
  readonly id: SkillBoardCategory;
  readonly label: LocalizedText;
  readonly description: LocalizedText;
}

export const SKILL_BOARD_CATEGORY_META: readonly SkillBoardCategoryMeta[] = [
  {
    id: "active",
    label: { en: "Active Skills", de: "Aktive Skills" },
    description: {
      en: "Hotbar attacks, spells, warcries, marks, curses, totems, and utility skills.",
      de: "Aktive Angriffe, Zauber, Kriegsschreie, Male, Flüche, Totems und Utility-Skills.",
    },
  },
  {
    id: "spirit",
    label: { en: "Spirit & Persistent Buffs", de: "Wille & dauerhafte Stärkungen" },
    description: {
      en: "Persistent spirit reservations, heralds, auras, triggers, and companions.",
      de: "Dauerhafte Wille-Reservierungen, Herolde, Auren, Trigger und Gefährten.",
    },
  },
] as const;

const SKILL_BOARD_CATEGORY_META_BY_ID: ReadonlyMap<
  SkillBoardCategory,
  SkillBoardCategoryMeta
> = new Map(SKILL_BOARD_CATEGORY_META.map((meta) => [meta.id, meta]));

export function getSkillBoardCategoryMeta(
  category: SkillBoardCategory,
): SkillBoardCategoryMeta {
  const meta = SKILL_BOARD_CATEGORY_META_BY_ID.get(category);
  if (!meta) {
    throw new Error(`Unknown skill board category: ${String(category)}`);
  }
  return meta;
}

export function getSkillBoardCategoryLabel(
  category: SkillBoardCategory,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const meta = getSkillBoardCategoryMeta(category);
  return resolveLocalizedText(meta.label, locale) ?? meta.id;
}

/**
 * The 4 primary support-ranking focuses selectable for any skill on either board section.
 * Stored in `BuildSkillSlot.role` (Schema v1 compatible) and designed so future
 * multi-focus tags can be added without breaking existing plans.
 */
export const SKILL_FOCUSES = ["clear", "setup", "payoff", "utility"] as const;
export type SkillFocus = (typeof SKILL_FOCUSES)[number];

export interface SkillFocusMeta {
  readonly id: SkillFocus;
  readonly label: LocalizedText;
  readonly shortLabel: LocalizedText;
  readonly description: LocalizedText;
}

export const SKILL_FOCUS_META: readonly SkillFocusMeta[] = [
  {
    id: "clear",
    label: { en: "Clear / Allrounder", de: "Clear / Allrounder" },
    shortLabel: { en: "Clear", de: "Clear" },
    description: {
      en: "Primary pack-clearing and everyday mapping skills.",
      de: "Haupt-Skills für schnellen Clear und Allround-Kampf.",
    },
  },
  {
    id: "setup",
    label: { en: "Setup / Generator", de: "Setup / Generator" },
    shortLabel: { en: "Setup", de: "Setup" },
    description: {
      en: "Skills that apply ailments, armour break, rage, or charges.",
      de: "Skills, die Beeinträchtigungen, Rüstungsbruch, Rausch oder Ladungen erzeugen.",
    },
  },
  {
    id: "payoff",
    label: { en: "Boss / Payoff", de: "Boss / Payoff" },
    shortLabel: { en: "Payoff", de: "Payoff" },
    description: {
      en: "Heavy single-target hitters and combo finishers.",
      de: "Starke Einzelziel-Skills und Kombo-Finisher.",
    },
  },
  {
    id: "utility",
    label: { en: "Utility / Mobility", de: "Utility / Mobility" },
    shortLabel: { en: "Utility", de: "Utility" },
    description: {
      en: "Movement, curses, marks, warcries, and defensive tools.",
      de: "Bewegung, Flüche, Male, Kriegsschreie und Defensive.",
    },
  },
] as const;

const SKILL_FOCUS_SET: ReadonlySet<string> = new Set(SKILL_FOCUSES);
const SKILL_FOCUS_META_BY_ID: ReadonlyMap<SkillFocus, SkillFocusMeta> = new Map(
  SKILL_FOCUS_META.map((meta) => [meta.id, meta]),
);

export function isSkillFocus(value: string): value is SkillFocus {
  return SKILL_FOCUS_SET.has(value);
}

export function getSkillFocusMeta(focus: SkillFocus): SkillFocusMeta {
  const meta = SKILL_FOCUS_META_BY_ID.get(focus);
  if (!meta) {
    throw new Error(`Unknown skill focus: ${String(focus)}`);
  }
  return meta;
}

export function getSkillFocusLabel(
  focus: SkillFocus,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const meta = getSkillFocusMeta(focus);
  return resolveLocalizedText(meta.label, locale) ?? meta.id;
}

export function getSkillFocusShortLabel(
  focus: SkillFocus,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const meta = getSkillFocusMeta(focus);
  return resolveLocalizedText(meta.shortLabel, locale) ?? meta.id;
}

export type SkillCategorizationInput = Pick<
  SkillDefinition,
  "gemType" | "spiritReservation" | "tags" | "skillTypes"
>;

export type SkillFocusInferenceInput = Pick<
  SkillDefinition,
  "gemType" | "spiritReservation" | "tags" | "skillTypes" | "produces" | "consumes"
>;

function hasTag(
  skill: Pick<SkillDefinition, "tags">,
  tag: string,
): boolean {
  const lower = tag.toLowerCase();
  return skill.tags.includes(lower);
}

function hasSkillType(
  skill: Pick<SkillDefinition, "skillTypes">,
  skillType: string,
): boolean {
  return skill.skillTypes.includes(skillType);
}

/**
 * Deterministically determines whether a skill belongs in the "Spirit & Persistent Buffs"
 * section of the Macro Board.
 *
 * Uses objective PoE 2 game-data signals:
 * - Explicit `spiritReservation > 0`
 * - `Persistent` / `HasReservation` flags (covers item-granted auras & variable-cost spirit gems like Blasphemy)
 * - `Aura` / `Herald` tags or skillTypes
 * - Pure `gemType === "Meta"` skills
 *
 * Intentionally avoids treating active skills that merely hold a Meta socket
 * (e.g. Pounce, Ferocious Roar, Hand of Chayula, Spell Totem) or active cooldown
 * buffs (e.g. Emergency Reload, Blood Rage, Arctic Howl) as Spirit skills.
 */
export function isSpiritBoardSkill(skill: SkillCategorizationInput): boolean {
  if (skill.spiritReservation !== undefined && skill.spiritReservation > 0) {
    return true;
  }

  if (
    hasTag(skill, "persistent") ||
    hasSkillType(skill, "Persistent") ||
    hasSkillType(skill, "HasReservation")
  ) {
    return true;
  }

  if (
    hasTag(skill, "aura") ||
    hasSkillType(skill, "Aura") ||
    hasTag(skill, "herald") ||
    hasSkillType(skill, "Herald")
  ) {
    return true;
  }

  if (skill.gemType === "Meta") {
    return true;
  }

  return false;
}

/**
 * Partitions every PoE 2 skill deterministically into `"active"` or `"spirit"`.
 */
export function getSkillBoardCategory(
  skill: SkillCategorizationInput,
): SkillBoardCategory {
  return isSpiritBoardSkill(skill) ? "spirit" : "active";
}

const DEDICATED_SETUP_MECHANICS: ReadonlySet<MechanicTag> = new Set([
  "ArmourBreak",
  "Blind",
  "Curse",
  "Empower",
  "EnduranceCharge",
  "Exposure",
  "FrenzyCharge",
  "Hinder",
  "Infusion",
  "Mark",
  "PowerCharge",
  "Rage",
]);

/**
 * Many spammable PoE 2 clear spells (e.g. Spark, Arc, Fireball, Ice Nova) can
 * optionally consume elemental Infusions without being dedicated single-target
 * payoff finishers.
 */
const GENERIC_CONSUMABLE_MECHANICS: ReadonlySet<MechanicTag> = new Set([
  "Infusion",
]);

/**
 * Deterministically infers a sensible initial primary `SkillFocus` (`clear`, `setup`,
 * `payoff`, `utility`) from objective PoE 2 skill metadata (`gemType`, `tags`,
 * `skillTypes`, `produces`, `consumes`).
 *
 * Works cleanly for both `"active"` and `"spirit"` board categories so offensive
 * spirit skills (e.g. Herald of Ice, Herald of Ash, Skeletal Arsonist) receive
 * damage/clear/payoff focus suggestions rather than generic utility.
 */
export function inferDefaultSkillFocus(
  skill: SkillFocusInferenceInput,
): SkillFocus {
  const spirit = isSpiritBoardSkill(skill);
  const isPayoffTagged =
    hasTag(skill, "payoff") || hasSkillType(skill, "Payoff");
  const hasPayoffConsume = skill.consumes.some(
    (mechanic) => !GENERIC_CONSUMABLE_MECHANICS.has(mechanic),
  );
  const hasHit = hasSkillType(skill, "Hit");
  const hasAreaOrProjectileCoverage =
    hasTag(skill, "area") ||
    hasSkillType(skill, "Area") ||
    hasTag(skill, "projectile") ||
    hasSkillType(skill, "Projectile") ||
    hasTag(skill, "chaining") ||
    hasSkillType(skill, "Chains") ||
    hasTag(skill, "nova") ||
    hasSkillType(skill, "Nova");

  if (spirit) {
    // 1. Heralds: payoff/clear for hit heralds, setup for pure debuff heralds (e.g. Herald of Plague)
    if (hasTag(skill, "herald") || hasSkillType(skill, "Herald")) {
      if (isPayoffTagged || skill.consumes.length > 0) {
        return "payoff";
      }
      if (hasHit && hasAreaOrProjectileCoverage) {
        return "clear";
      }
      if (skill.produces.length > 0) {
        return "setup";
      }
      return "utility";
    }

    // 2. Auras, Banners, Mobility Reservations & Meta Triggers (e.g. Overwhelming Presence, Blink, Cast on X)
    if (
      hasTag(skill, "aura") ||
      hasSkillType(skill, "Aura") ||
      hasTag(skill, "banner") ||
      hasSkillType(skill, "Banner") ||
      skill.gemType === "Banner" ||
      hasTag(skill, "travel") ||
      hasSkillType(skill, "Travel") ||
      hasTag(skill, "meta") ||
      hasSkillType(skill, "Meta") ||
      hasSkillType(skill, "TriggersOtherSkill") ||
      skill.gemType === "Meta"
    ) {
      return "utility";
    }

    // 3. Persistent Minions & Companions
    if (
      skill.gemType === "Minion" ||
      hasTag(skill, "minion") ||
      hasSkillType(skill, "Minion") ||
      hasTag(skill, "companion") ||
      hasSkillType(skill, "Companion")
    ) {
      if (isPayoffTagged) {
        return "payoff";
      }
      if (
        (hasTag(skill, "buff") || hasSkillType(skill, "Buff")) &&
        !hasHit &&
        (skill.gemType !== "Minion" || hasTag(skill, "companion"))
      ) {
        return "utility";
      }
      return "clear";
    }

    // 4. Offensive Persistent Triggers (e.g. Wind Dancer, Trail of Caltrops, Seething Metal)
    if ((isPayoffTagged || hasPayoffConsume) && hasHit) {
      return "payoff";
    }
    if (
      (hasHit || hasTag(skill, "attack") || hasSkillType(skill, "Attack")) &&
      hasAreaOrProjectileCoverage
    ) {
      return "clear";
    }

    // 5. Persistent Resource/Ailment Generators (e.g. Combat Frenzy, Siphon Elements)
    if (skill.produces.length > 0) {
      return "setup";
    }

    // 6. Default for defensive / scaling persistent buffs (Archmage, Ghost Dance, Arctic Armour, ...)
    return "utility";
  }

  // --- Active Board Skills ---

  // 1. Warcries: setup when empowering/generating mechanics (e.g. Arctic Howl, Ferocious Roar), else utility
  if (
    skill.gemType === "Warcry" ||
    hasTag(skill, "warcry") ||
    hasSkillType(skill, "Warcry")
  ) {
    if (
      hasSkillType(skill, "EmpowersOtherSkill") ||
      skill.produces.length > 0
    ) {
      return "setup";
    }
    return "utility";
  }

  // 2. Pure Curses, Marks, Guard & Active Blocking
  if (
    skill.gemType === "Mark" ||
    skill.gemType === "Blocking" ||
    hasTag(skill, "curse") ||
    hasSkillType(skill, "Curse") ||
    hasTag(skill, "guard") ||
    hasSkillType(skill, "Guard") ||
    hasTag(skill, "active_blocking") ||
    ((hasTag(skill, "mark") || hasSkillType(skill, "Mark")) &&
      !hasTag(skill, "attack") &&
      !hasSkillType(skill, "Attack"))
  ) {
    return "utility";
  }

  // 3. Explicit Payoff / Combo Finishers (e.g. Shred, Sunder, Snipe, Snap)
  if (isPayoffTagged) {
    return "payoff";
  }

  // 4. Mobility / Travel skills (e.g. Pounce, Disengage, Shield Charge) — excluding sustained channel slams
  if (
    (hasTag(skill, "travel") || hasSkillType(skill, "Travel")) &&
    !hasTag(skill, "channelling") &&
    !hasSkillType(skill, "Channel")
  ) {
    return "utility";
  }

  // 5. Explicit non-generic combo consumers (e.g. Furious Slam, Boneshatter, Rampage)
  if (hasPayoffConsume) {
    return "payoff";
  }

  // 6. Dedicated setup orbs, debuffs & mechanic generators (e.g. Frost Bomb, Orb of Storms, Maul)
  if (
    (hasTag(skill, "orb") || hasSkillType(skill, "Orb")) &&
    skill.produces.length > 0
  ) {
    return "setup";
  }
  if (
    skill.produces.some((mechanic) => DEDICATED_SETUP_MECHANICS.has(mechanic)) &&
    !hasTag(skill, "projectile") &&
    !hasSkillType(skill, "Projectile")
  ) {
    return "setup";
  }
  if (hasSkillType(skill, "Cooldown") && skill.produces.length > 0) {
    return "setup";
  }

  // 7. Cooldown burst hits & non-projectile channelling hits (e.g. Cross Slash, Perfect Strike)
  if (
    hasSkillType(skill, "Cooldown") &&
    hasHit &&
    (hasTag(skill, "attack") ||
      hasSkillType(skill, "Attack") ||
      hasTag(skill, "spell") ||
      hasSkillType(skill, "Spell"))
  ) {
    return "payoff";
  }
  if (
    (hasTag(skill, "channelling") || hasSkillType(skill, "Channel")) &&
    hasHit &&
    !hasTag(skill, "projectile") &&
    !hasSkillType(skill, "Projectile")
  ) {
    return "payoff";
  }

  // 8. Totems & active Minions
  if (
    skill.gemType === "Totem" ||
    hasTag(skill, "totem") ||
    hasSkillType(skill, "SummonsTotem")
  ) {
    return "clear";
  }

  // 9. General Attacks & Spells: AoE/Projectile/Chain -> clear; single-target -> setup/payoff
  if (
    hasHit ||
    hasTag(skill, "attack") ||
    hasSkillType(skill, "Attack") ||
    hasTag(skill, "spell") ||
    hasSkillType(skill, "Spell")
  ) {
    if (hasAreaOrProjectileCoverage) {
      return "clear";
    }
    if (skill.produces.length > 0) {
      return "setup";
    }
    return "payoff";
  }

  // 10. Non-hit active utilities/buffs
  if (skill.produces.length > 0) {
    return "setup";
  }
  return "utility";
}

/**
 * Resolves a slot's effective primary `SkillFocus` from a stored `role` value.
 * - Valid primary focuses (`clear`, `setup`, `payoff`, `utility`) are returned unchanged.
 * - Legacy `"spirit"` values are seamlessly mapped to `inferDefaultSkillFocus(skill)` when
 *   a `SkillDefinition` is provided, or `"utility"` as a safe fallback.
 */
export function resolveSkillFocus(
  role: SkillFocus | "spirit",
  skill?: SkillFocusInferenceInput,
): SkillFocus {
  if (isSkillFocus(role)) {
    return role;
  }
  return skill ? inferDefaultSkillFocus(skill) : "utility";
}
