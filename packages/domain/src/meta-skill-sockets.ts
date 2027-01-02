import { getGainedMechanics, NO_CHARGE_CHANGES, type ChargeGains } from "./charge-gains.js";
import type {
  MechanicTag,
  MetaSocketRules,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import { matchesGermanMechanicName } from "./mechanic-taxonomy.js";
import { matchesGermanTagName } from "./skill-tags.js";
import {
  checkSupportCompatibility,
  getSupportableSecondarySkills,
  getSupportedSkillEffects,
  matchesExcludeSkillTypes,
  matchesRequireSkillTypes,
  type SkillCompatibilityInput,
  type SupportCompatibilityInput,
  type SupportCompatibilityResult,
} from "./support-compatibility.js";
import { matchesGermanWeaponName } from "./weapon-names.js";

export type MetaSocketIncompatibilityReason =
  | "notAMetaSkill"
  | "cannotSocketSelf"
  | "alreadySocketed"
  | "missingRequiredSkillType"
  | "excludedSkillType"
  | "incompatibleWeapon";

export interface MetaSocketCompatibilityResult {
  readonly compatible: boolean;
  readonly reasons: readonly MetaSocketIncompatibilityReason[];
}

export type SupportTargetScope =
  | "mainOnly"
  /** Only secondary skills of the same gem, e.g. Lunar Blessing's Moonbeam. */
  | "secondaryOnly"
  /** The main skill and at least one secondary skill of the same gem. */
  | "mainAndSecondary"
  | "socketedOnly"
  | "all"
  | "mainAndPartial";

export interface SupportTargetAttribution {
  /** High-level scope describing whether the support affects the main skill, socketed active skill(s), or both. */
  readonly scope: SupportTargetScope;
  /** True if the support is RPN-compatible with the slot's main skill. */
  readonly supportsMainSkill: boolean;
  /** Ordered IDs of socketed active skills in this Meta slot that this support affects. */
  readonly supportedSocketedSkillIds: readonly string[];
  /** Total number of socketed active skills currently in the slot (0 for standard non-meta slots). */
  readonly totalSocketedSkillCount: number;
  /**
   * Effect IDs of this gem's secondary skills that this support affects. Only
   * present if the gem has secondary skills and is not a Meta skill.
   */
  readonly supportedSecondaryEffectIds?: readonly string[];
}

export interface ExploredMetaSocketSkill {
  readonly skill: SkillDefinition;
  readonly isSocketed: boolean;
  /** True if this active skill is already placed in another top-level slot of the active build. */
  readonly alreadyInBuildSlot: boolean;
  /** Open macro combo gaps that this active skill helps fill via `produces`. */
  readonly fillsMissingMechanics: readonly MechanicTag[];
  /** Active build focus tags matched by this skill. */
  readonly matchedFocusTags: readonly string[];
  /** Transparent recommendation score used for deterministic sorting. */
  readonly recommendationScore: number;
}

export interface MetaSocketSkillExplorerOptions {
  /** Active skill IDs currently socketed in this Meta skill variant. */
  readonly socketedSkillIds?: readonly string[];
  /** Active skill IDs already placed in top-level build slots (for non-blocking badge hints). */
  readonly buildSkillIds?: readonly string[];
  /** Active build focus tags (e.g. `["Cold", "Freeze", "Wolf"]`) used for transparent ranking. */
  readonly focusTags?: readonly string[];
  /** Open missing combo mechanics in the build (boosts skills with matching `produces`). */
  readonly missingMechanics?: readonly MechanicTag[];
  /** From `analyzeMacroCombos`. */
  readonly chargeGains?: ChargeGains;
  /** Free-text search query matching EN/DE name, tags, gemType, description, and curated notes. */
  readonly searchQuery?: string;
  /** Active UI locale for localized text search. */
  readonly locale?: SupportedLocale;
}

export type MetaSocketBehaviorMode =
  | "overridesDefault"
  | "addsToSkill"
  | "requiresSocketed";

export interface MetaSocketSkillExplorerResult {
  readonly isMetaSkill: boolean;
  /** Human-readable localized summary of what active skills this Meta skill accepts (e.g. "Mark skills"). */
  readonly ruleHint?: LocalizedText;
  /** Describes how socketed active skills interact with the Meta skill itself. */
  readonly behaviorMode?: MetaSocketBehaviorMode;
  /** Concise localized explanation of the Meta skill's socket behavior (override vs. additive vs. required). */
  readonly behaviorNote?: LocalizedText;
  /** Total compatible active skills before search filtering. */
  readonly totalCompatibleCount: number;
  /** Compatible active skills matching searchQuery, deterministically ranked. */
  readonly skills: readonly ExploredMetaSocketSkill[];
}

const GENERIC_ANY_WEAPON_TOKENS = new Set<string>([
  "anymartialweapon",
  "anyweapon",
]);

const GENERIC_MELEE_WEAPON_TOKENS = new Set<string>([
  "anymeleemartialweapon",
  "anymeleeweapon",
]);

const RANGED_OR_CASTER_ONLY_WEAPONS = new Set<string>([
  "bow",
  "crossbow",
  "wand",
  "staff",
  "sceptre",
  "focus",
]);

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Returns `true` when `skill` is a PoE 2 Meta skill whose gem sockets can hold
 * compatible active skills (e.g. Pounce, Hand of Chayula, Blasphemy, Cast on Critical).
 */
export function isMetaSocketSkill(
  skill: Pick<SkillDefinition, "metaSocketRules">,
): skill is Pick<SkillDefinition, "metaSocketRules"> & {
  readonly metaSocketRules: MetaSocketRules;
} {
  return skill.metaSocketRules !== undefined;
}

/**
 * Produces a concise, bilingual description of which active skills can be socketed
 * into a Meta skill, derived deterministically from PoB2 `metaSocketRules`.
 */
export function getMetaSocketRuleHint(
  skill: Pick<SkillDefinition, "metaSocketRules" | "weaponRequirements">,
): LocalizedText | undefined {
  const rules = skill.metaSocketRules;
  if (!rules) {
    return undefined;
  }

  const reqTokens = new Set(
    rules.requireSkillTypes.filter(
      (token) => token !== "AND" && token !== "OR" && token !== "NOT",
    ),
  );

  const hasCurse = reqTokens.has("AppliesCurse");
  const hasMark = reqTokens.has("Mark");
  const hasWarcry = reqTokens.has("Warcry");
  const hasSpell = reqTokens.has("Spell");
  const hasFire = reqTokens.has("Fire");
  const hasLightning = reqTokens.has("Lightning");
  const hasCold = reqTokens.has("Cold");
  const hasGrenade = reqTokens.has("Grenade");
  const hasBanner = reqTokens.has("Banner");
  const hasTrap = reqTokens.has("ThrowsTrap") || reqTokens.has("TriggeredByTrap");
  const hasShapeshift =
    reqTokens.has("Shapeshift") ||
    reqTokens.has("Bear") ||
    reqTokens.has("Wolf") ||
    reqTokens.has("Wyvern");
  const hasRanged =
    reqTokens.has("RangedAttack") || reqTokens.has("CrossbowAmmoSkill");
  const hasMelee = reqTokens.has("Melee");
  const hasAttack = reqTokens.has("Attack");

  if (hasCurse && hasMark) {
    return {
      en: "Curse & Mark skills",
      de: "Fluch- & Mal-Skills (Curses & Marks)",
    };
  }
  if (hasMelee && hasWarcry && hasMark) {
    return {
      en: "Melee, Warcry & Mark skills",
      de: "Nahkampf-, Kriegsschrei- & Mal-Skills",
    };
  }
  if (hasMark) {
    return {
      en: "Mark skills",
      de: "Mal-Skills (Marks)",
    };
  }
  if (hasCurse) {
    return {
      en: "Curse skills",
      de: "Fluch-Skills (Curses)",
    };
  }
  if (hasWarcry) {
    return {
      en: "Warcry skills",
      de: "Kriegsschrei-Skills (Warcries)",
    };
  }
  if (hasGrenade) {
    return {
      en: "Grenade skills",
      de: "Granaten-Skills",
    };
  }
  if (hasBanner) {
    return {
      en: "Banner skills",
      de: "Banner-Skills",
    };
  }
  if (hasTrap) {
    return {
      en: "Trap skills",
      de: "Fallen-Skills (Traps)",
    };
  }
  if (hasShapeshift) {
    return {
      en: "Shapeshift skills",
      de: "Gestaltwandler-Skills (Shapeshift)",
    };
  }
  if (hasSpell) {
    if (hasFire) {
      return {
        en: "Fire Spell skills",
        de: "Feuer-Zauber (Fire Spells)",
      };
    }
    if (hasLightning) {
      return {
        en: "Lightning Spell skills",
        de: "Blitz-Zauber (Lightning Spells)",
      };
    }
    if (hasCold) {
      return {
        en: "Cold Spell skills",
        de: "Kälte-Zauber (Cold Spells)",
      };
    }
    return {
      en: "Spell skills",
      de: "Zauber-Skills (Spells)",
    };
  }
  if (hasRanged) {
    return {
      en: "Projectile / Ranged Attack skills",
      de: "Projektil- / Fernkampf-Angriffe",
    };
  }
  if (hasAttack || hasMelee) {
    const hasMaceOnly =
      skill.weaponRequirements.length > 0 &&
      skill.weaponRequirements.every((w) => normalizeToken(w).includes("mace"));
    if (hasMaceOnly) {
      return {
        en: "Mace Attack skills",
        de: "Streitkolben-Angriffe (Mace Attacks)",
      };
    }
    if (hasMelee) {
      return {
        en: "Melee Attack skills",
        de: "Nahkampf-Angriffe (Melee Attacks)",
      };
    }
    return {
      en: "Attack skills",
      de: "Angriffs-Skills (Attacks)",
    };
  }

  return {
    en: "Compatible active skills",
    de: "Kompatible aktive Skills",
  };
}

/**
 * Classifies how socketed active skills interact with a Meta skill:
 * - `"overridesDefault"`: Replaces the Meta skill's built-in fallback effect (e.g. Pounce, Ferocious Roar).
 * - `"addsToSkill"`: Triggers in addition to the Meta skill's own hit/attack (e.g. Hand of Chayula).
 * - `"requiresSocketed"`: Container/trigger Meta skill that needs at least one socketed active skill (e.g. Blasphemy, Cast on Critical).
 */
export function getMetaSocketBehaviorMode(
  skill: Pick<SkillDefinition, "metaSocketRules" | "skillTypes" | "description">,
): MetaSocketBehaviorMode | undefined {
  if (!skill.metaSocketRules) {
    return undefined;
  }

  if (/\binstead\b/i.test(skill.description)) {
    return "overridesDefault";
  }

  if (
    skill.skillTypes.includes("Attack") &&
    skill.skillTypes.includes("Hit")
  ) {
    return "addsToSkill";
  }

  return "requiresSocketed";
}

/**
 * Produces a concise bilingual note explaining whether socketing an active skill
 * replaces a built-in default effect, adds to the skill's own attack, or is required
 * for the Meta skill to function.
 */
export function getMetaSocketBehaviorNote(
  skill: Pick<SkillDefinition, "metaSocketRules" | "skillTypes" | "description">,
): LocalizedText | undefined {
  const mode = getMetaSocketBehaviorMode(skill);
  if (!mode) {
    return undefined;
  }

  switch (mode) {
    case "overridesDefault":
      return {
        en: "Overrides this skill's built-in default effect when an active skill is socketed.",
        de: "Überschreibt den eingebauten Standard-Effekt dieses Skills, sobald ein aktiver Skill gesockelt wird.",
      };
    case "addsToSkill":
      return {
        en: "Triggers in addition to this skill's own attack — nothing is overwritten.",
        de: "Wird zusätzlich zum eigenen Angriff ausgelöst – kein Standard-Effekt wird überschrieben.",
      };
    case "requiresSocketed":
      return {
        en: "Requires at least one socketed active skill to take effect.",
        de: "Benötigt mindestens einen gesockelten aktiven Skill, um zu wirken.",
      };
  }
}

/**
 * Checks whether a candidate active skill's `weaponRequirements` are compatible
 * with a Meta skill's `weaponRequirements`.
 *
 * Skills without weapon requirements (e.g. Marks, Curses, Spells, Warcries) are
 * always compatible with any Meta skill (such as Pounce with Talisman or Hand of
 * Chayula with Quarterstaff). When both sides specify weapons, at least one
 * compatible weapon must overlap.
 */
function areWeaponRequirementsCompatible(
  metaWeapons: readonly string[],
  candidateWeapons: readonly string[],
): boolean {
  if (metaWeapons.length === 0 || candidateWeapons.length === 0) {
    return true;
  }

  const normalizedMeta = metaWeapons
    .map(normalizeToken)
    .filter((token) => token.length > 0);
  const normalizedCandidate = candidateWeapons
    .map(normalizeToken)
    .filter((token) => token.length > 0);

  if (normalizedMeta.length === 0 || normalizedCandidate.length === 0) {
    return true;
  }

  if (
    normalizedMeta.some((token) => GENERIC_ANY_WEAPON_TOKENS.has(token)) ||
    normalizedCandidate.some((token) => GENERIC_ANY_WEAPON_TOKENS.has(token))
  ) {
    return true;
  }

  if (normalizedMeta.some((token) => GENERIC_MELEE_WEAPON_TOKENS.has(token))) {
    return normalizedCandidate.some(
      (token) => !RANGED_OR_CASTER_ONLY_WEAPONS.has(token),
    );
  }

  if (
    normalizedCandidate.some((token) => GENERIC_MELEE_WEAPON_TOKENS.has(token))
  ) {
    return normalizedMeta.some(
      (token) => !RANGED_OR_CASTER_ONLY_WEAPONS.has(token),
    );
  }

  const metaSet = new Set(normalizedMeta);
  return normalizedCandidate.some((token) => metaSet.has(token));
}

/**
 * Evaluates whether `candidate` (an active skill) can be socketed inside
 * `metaSkill`'s gem sockets, using the exact PoB2 RPN `metaSocketRules`
 * plus weapon-requirement and duplicate/self-socket checks.
 */
export function checkMetaSocketSkillCompatibility(
  metaSkill: Pick<
    SkillDefinition,
    "id" | "metaSocketRules" | "weaponRequirements"
  >,
  candidate: Pick<
    SkillDefinition,
    "id" | "skillTypes" | "weaponRequirements"
  >,
  socketedSkills: readonly Pick<SkillDefinition, "id">[] = [],
): MetaSocketCompatibilityResult {
  const rules = metaSkill.metaSocketRules;
  if (!rules) {
    return {
      compatible: false,
      reasons: ["notAMetaSkill"],
    };
  }

  const reasons: MetaSocketIncompatibilityReason[] = [];

  if (candidate.id === metaSkill.id) {
    reasons.push("cannotSocketSelf");
  }

  if (socketedSkills.some((existing) => existing.id === candidate.id)) {
    reasons.push("alreadySocketed");
  }

  if (!matchesRequireSkillTypes(rules.requireSkillTypes, candidate.skillTypes)) {
    reasons.push("missingRequiredSkillType");
  }

  if (matchesExcludeSkillTypes(rules.excludeSkillTypes, candidate.skillTypes)) {
    reasons.push("excludedSkillType");
  }

  if (
    !areWeaponRequirementsCompatible(
      metaSkill.weaponRequirements,
      candidate.weaponRequirements,
    )
  ) {
    reasons.push("incompatibleWeapon");
  }

  return {
    compatible: reasons.length === 0,
    reasons,
  };
}

/**
 * Computes the effective `skillTypes` of an active skill when socketed inside
 * `metaSkill`, merging any `addSkillTypes` granted by `metaSkill.metaSocketRules`
 * (e.g. `Triggered`, `Aura`, `UsedByTotem`).
 */
export function getEffectiveMetaSocketedSkillTypes(
  metaSkill: Pick<SkillDefinition, "metaSocketRules">,
  socketedSkill: Pick<SkillDefinition, "skillTypes">,
): readonly string[] {
  const added = metaSkill.metaSocketRules?.addSkillTypes ?? [];
  if (added.length === 0) {
    return socketedSkill.skillTypes;
  }
  const merged = new Set<string>(socketedSkill.skillTypes);
  for (const skillType of added) {
    merged.add(skillType);
  }
  return [...merged];
}

/**
 * Evaluates which skill(s) inside a slot a candidate support gem supports:
 * - Only the main skill (`mainOnly`)
 * - Only one or more socketed active skills (`socketedOnly`)
 * - Both the main skill and every socketed active skill (`all`)
 * - The main skill and a subset of socketed active skills (`mainAndPartial`)
 * - Secondary skills of the gem, alone or with the main skill
 *   (`secondaryOnly`, `mainAndSecondary`)
 */
export function evaluateSupportTargets(
  mainSkill: SkillCompatibilityInput,
  candidate: SupportCompatibilityInput,
  socketedActiveSkills: readonly Pick<SkillDefinition, "id" | "skillTypes">[] = [],
  otherSocketedSupports: readonly SupportCompatibilityInput[] = [],
): {
  readonly attribution: SupportTargetAttribution;
  readonly compatibility: SupportCompatibilityResult;
} {
  const mainCompat = checkSupportCompatibility(
    mainSkill,
    candidate,
    otherSocketedSupports,
  );

  if (
    socketedActiveSkills.length === 0 &&
    getSupportableSecondarySkills(mainSkill).length > 0
  ) {
    const { main, secondaryEffectIds } = getSupportedSkillEffects(
      mainSkill,
      candidate,
      otherSocketedSupports.filter((support) => support.id !== candidate.id),
    );
    return {
      attribution: {
        scope:
          secondaryEffectIds.length === 0
            ? "mainOnly"
            : main
              ? "mainAndSecondary"
              : "secondaryOnly",
        supportsMainSkill: main,
        supportedSocketedSkillIds: [],
        totalSocketedSkillCount: 0,
        supportedSecondaryEffectIds: secondaryEffectIds,
      },
      compatibility: mainCompat,
    };
  }

  if (socketedActiveSkills.length === 0) {
    return {
      attribution: {
        scope: "mainOnly",
        supportsMainSkill: mainCompat.compatible,
        supportedSocketedSkillIds: [],
        totalSocketedSkillCount: 0,
      },
      compatibility: mainCompat,
    };
  }

  const supportedSocketedSkillIds: string[] = [];
  let firstCompatibleSocketedResult: SupportCompatibilityResult | undefined;

  for (const socketedSkill of socketedActiveSkills) {
    const effectiveTypes = getEffectiveMetaSocketedSkillTypes(
      mainSkill,
      socketedSkill,
    );
    const socketedCompat = checkSupportCompatibility(
      { skillTypes: effectiveTypes },
      candidate,
      otherSocketedSupports,
    );
    if (socketedCompat.compatible) {
      supportedSocketedSkillIds.push(socketedSkill.id);
      if (!firstCompatibleSocketedResult) {
        firstCompatibleSocketedResult = socketedCompat;
      }
    }
  }

  // Also check pure skill-type match (ignoring alreadySocketed/duplicateGemFamily)
  // so an already-socketed or same-family support still accurately displays which
  // skill(s) in this slot it supports!
  const mainRpnMatches = checkSupportCompatibility(
    mainSkill,
    candidate,
    [],
  ).compatible;

  const rpnSupportedSocketedIds: string[] = [];
  for (const socketedSkill of socketedActiveSkills) {
    const effectiveTypes = getEffectiveMetaSocketedSkillTypes(
      mainSkill,
      socketedSkill,
    );
    if (
      checkSupportCompatibility({ skillTypes: effectiveTypes }, candidate, [])
        .compatible
    ) {
      rpnSupportedSocketedIds.push(socketedSkill.id);
    }
  }

  let scope: SupportTargetScope;
  if (mainRpnMatches && rpnSupportedSocketedIds.length === 0) {
    scope = "mainOnly";
  } else if (!mainRpnMatches && rpnSupportedSocketedIds.length > 0) {
    scope = "socketedOnly";
  } else if (
    mainRpnMatches &&
    rpnSupportedSocketedIds.length === socketedActiveSkills.length
  ) {
    scope = "all";
  } else if (mainRpnMatches && rpnSupportedSocketedIds.length > 0) {
    scope = "mainAndPartial";
  } else {
    scope = "mainOnly";
  }

  const attribution: SupportTargetAttribution = {
    scope,
    supportsMainSkill: mainRpnMatches,
    supportedSocketedSkillIds: rpnSupportedSocketedIds,
    totalSocketedSkillCount: socketedActiveSkills.length,
  };

  // A candidate is compatible with the slot if it is compatible with the main skill
  // OR with at least one socketed active skill (while still enforcing alreadySocketed
  // and duplicateGemFamily across all supports in the slot).
  const compatibility: SupportCompatibilityResult = mainCompat.compatible
    ? mainCompat
    : firstCompatibleSocketedResult ?? mainCompat;

  return { attribution, compatibility };
}

function buildSkillNormalizedTokens(skill: SkillDefinition): ReadonlySet<string> {
  const tokens = new Set<string>();
  const add = (value: string) => {
    const norm = normalizeToken(value);
    if (norm.length > 0) {
      tokens.add(norm);
    }
  };

  for (const tag of skill.tags) add(tag);
  for (const st of skill.skillTypes) add(st);
  for (const weapon of skill.weaponRequirements) add(weapon);
  for (const mechanic of skill.produces) add(mechanic);
  for (const mechanic of skill.consumes) add(mechanic);
  add(skill.gemType);

  // Subtle description hints for non-damaging utility skills like Freezing Mark
  // (which references "Frozen" / "Freeze" in its description and stats even though
  // it deals no hit damage itself).
  const lowerDesc = skill.description.toLowerCase();
  if (lowerDesc.includes("freeze") || lowerDesc.includes("frozen")) {
    tokens.add("freeze");
    tokens.add("cold");
  }
  if (lowerDesc.includes("chill")) tokens.add("chill");
  if (lowerDesc.includes("shock")) tokens.add("shock");
  if (lowerDesc.includes("ignite")) tokens.add("ignite");
  if (lowerDesc.includes("bleed")) tokens.add("bleed");
  if (lowerDesc.includes("poison")) tokens.add("poison");
  if (lowerDesc.includes("armour break") || lowerDesc.includes("broken armour")) {
    tokens.add("armourbreak");
  }
  if (lowerDesc.includes("critical")) tokens.add("crit");

  return tokens;
}

function matchesMetaSkillSearch(
  skill: SkillDefinition,
  rawQuery: string,
  locale: SupportedLocale,
): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return true;
  }

  const localizedName =
    resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
  const mechanics = [...skill.produces, ...skill.consumes];
  const parts: string[] = [
    skill.name.toLowerCase(),
    localizedName.toLowerCase(),
    skill.gemType.toLowerCase(),
    skill.tagString.toLowerCase(),
    skill.description.toLowerCase(),
    ...skill.tags.map((tag) => tag.toLowerCase()),
    ...skill.skillTypes.map((st) => st.toLowerCase()),
    ...mechanics.map((m) => m.toLowerCase()),
  ];
  if (skill.curatedNotes) {
    parts.push(skill.curatedNotes.en.toLowerCase());
    if (skill.curatedNotes.de) {
      parts.push(skill.curatedNotes.de.toLowerCase());
    }
  }

  const haystack = parts.join(" ");
  return tokens.every(
    (token) =>
      haystack.includes(token) ||
      matchesGermanMechanicName(mechanics, token, locale) ||
      matchesGermanTagName([skill.gemType, ...skill.tags], token, locale) ||
      matchesGermanWeaponName(skill.weaponRequirements, token, locale),
  );
}

/**
 * Discovers and ranks all active skills compatible with `metaSkill`'s sockets.
 * Returns `isMetaSkill: false` and an empty list for standard non-meta skills.
 */
export function exploreCompatibleMetaSocketSkills(
  metaSkill: SkillDefinition,
  allSkills: readonly SkillDefinition[],
  options: MetaSocketSkillExplorerOptions = {},
): MetaSocketSkillExplorerResult {
  if (!isMetaSocketSkill(metaSkill)) {
    return {
      isMetaSkill: false,
      totalCompatibleCount: 0,
      skills: [],
    };
  }

  const locale = options.locale ?? DEFAULT_LOCALE;
  const socketedIdSet = new Set(options.socketedSkillIds ?? []);
  const buildSkillIdSet = new Set(options.buildSkillIds ?? []);
  const missingMechanicsSet = new Set<MechanicTag>(
    options.missingMechanics ?? [],
  );
  const focusTags = options.focusTags ?? [];

  const ruleHint = getMetaSocketRuleHint(metaSkill);
  const behaviorMode = getMetaSocketBehaviorMode(metaSkill);
  const behaviorNote = getMetaSocketBehaviorNote(metaSkill);

  // Evaluate compatibility against the metaSkill alone (ignoring alreadySocketed)
  // so already-socketed active skills remain visible with a clear "Socketed" state
  // and one-click remove action.
  const allCompatible = allSkills.filter(
    (candidate) =>
      checkMetaSocketSkillCompatibility(metaSkill, candidate, []).compatible,
  );

  const explored: ExploredMetaSocketSkill[] = [];

  for (const candidate of allCompatible) {
    if (
      options.searchQuery &&
      !matchesMetaSkillSearch(candidate, options.searchQuery, locale)
    ) {
      continue;
    }

    const isSocketed = socketedIdSet.has(candidate.id);
    const alreadyInBuildSlot = buildSkillIdSet.has(candidate.id);
    const candidateTokens = buildSkillNormalizedTokens(candidate);

    const matchedFocusTags: string[] = [];
    for (const rawTag of focusTags) {
      const norm = normalizeToken(rawTag);
      if (norm.length > 0 && candidateTokens.has(norm)) {
        matchedFocusTags.push(rawTag);
      }
    }

    const fillsMissingMechanics = getGainedMechanics(
      candidate.produces,
      options.chargeGains ?? NO_CHARGE_CHANGES,
    ).filter((mechanic) => missingMechanicsSet.has(mechanic));

    let score = 0;
    if (fillsMissingMechanics.length > 0) {
      score += 45 + (fillsMissingMechanics.length - 1) * 15;
    }
    score += matchedFocusTags.length * 16;
    if (candidate.isCurated) {
      score += 4;
    }
    if (alreadyInBuildSlot && !isSocketed) {
      // Gentle nudge downward if the skill is already on the hotbar elsewhere
      score -= 6;
    }

    explored.push({
      skill: candidate,
      isSocketed,
      alreadyInBuildSlot,
      fillsMissingMechanics,
      matchedFocusTags,
      recommendationScore: score,
    });
  }

  explored.sort((a, b) => {
    if (a.isSocketed !== b.isSocketed) {
      return a.isSocketed ? -1 : 1;
    }
    if (a.recommendationScore !== b.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    if (a.matchedFocusTags.length !== b.matchedFocusTags.length) {
      return b.matchedFocusTags.length - a.matchedFocusTags.length;
    }
    const nameCmp = a.skill.name.localeCompare(b.skill.name, "en");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.skill.id.localeCompare(b.skill.id, "en");
  });

  return {
    isMetaSkill: true,
    ...(ruleHint ? { ruleHint } : {}),
    ...(behaviorMode ? { behaviorMode } : {}),
    ...(behaviorNote ? { behaviorNote } : {}),
    totalCompatibleCount: allCompatible.length,
    skills: explored,
  };
}
