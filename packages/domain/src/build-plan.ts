import type { LocalizedText } from "./i18n.js";

export const BUILD_PLAN_SCHEMA_VERSION = 1 as const;

export const SKILL_ROLES = [
  "clear",
  "setup",
  "payoff",
  "utility",
  "spirit",
] as const;
export type SkillRole = (typeof SKILL_ROLES)[number];

const SKILL_ROLE_SET: ReadonlySet<string> = new Set(SKILL_ROLES);

export interface SupportVariant {
  readonly id: string;
  readonly name: string;
  readonly supportIds: readonly string[];
}

export interface BuildSkillSlot {
  readonly id: string;
  readonly role: SkillRole;
  /** Active skill ID (`SkillDefinition.id`), or omitted if the slot is empty. */
  readonly skillId?: string;
  /** ID of the active variant in `variants`. If omitted, the first variant is treated as active. */
  readonly activeVariantId?: string;
  /** Support variants (typically 0..3) configured for this skill slot. */
  readonly variants: readonly SupportVariant[];
}

export interface BuildPlanMeta {
  readonly name: string;
  readonly className: string;
  readonly ascendancyName?: string;
  readonly level?: number;
  readonly importedNodeIds: readonly number[];
}

export interface BuildPlan {
  readonly schemaVersion: typeof BUILD_PLAN_SCHEMA_VERSION;
  readonly id: string;
  readonly meta: BuildPlanMeta;
  readonly focusTags: readonly string[];
  readonly skillSlots: readonly BuildSkillSlot[];
}

export type BuildPlanValidationErrorCode =
  | "INVALID_JSON"
  | "NOT_AN_OBJECT"
  | "UNSUPPORTED_SCHEMA_VERSION"
  | "INVALID_ID"
  | "INVALID_META"
  | "INVALID_NAME"
  | "INVALID_CLASS_NAME"
  | "INVALID_ASCENDANCY_NAME"
  | "INVALID_LEVEL"
  | "INVALID_IMPORTED_NODE_IDS"
  | "INVALID_FOCUS_TAGS"
  | "INVALID_SKILL_SLOTS";

export interface BuildPlanValidationIssue {
  readonly code: BuildPlanValidationErrorCode;
  readonly path: string;
  readonly message: LocalizedText;
}

export type BuildPlanParseResult =
  | {
      readonly ok: true;
      readonly buildPlan: BuildPlan;
    }
  | {
      readonly ok: false;
      readonly issues: readonly BuildPlanValidationIssue[];
    };

/**
 * Resolves the active `SupportVariant` for a build skill slot:
 * - If `activeVariantId` is specified, returns the variant with that exact ID (or `undefined` if missing).
 * - If `activeVariantId` is omitted, falls back to the first variant in `variants` (if any).
 */
export function getActiveSupportVariant(
  slot: BuildSkillSlot,
): SupportVariant | undefined {
  if (slot.activeVariantId !== undefined) {
    return slot.variants.find((variant) => variant.id === slot.activeVariantId);
  }
  return slot.variants[0];
}

export function createEmptyBuildPlan(params: {
  id: string;
  name: string;
  className: string;
  ascendancyName?: string;
  focusTags?: readonly string[];
  skillSlots?: readonly BuildSkillSlot[];
}): BuildPlan {
  const trimmedName = params.name.trim();
  const trimmedClass = params.className.trim();
  const trimmedAscendancy = params.ascendancyName?.trim();

  return {
    schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
    id: params.id,
    meta: {
      name: trimmedName,
      className: trimmedClass,
      ...(trimmedAscendancy ? { ascendancyName: trimmedAscendancy } : {}),
      importedNodeIds: [],
    },
    focusTags: params.focusTags ? normalizeFocusTags(params.focusTags) : [],
    skillSlots: params.skillSlots ? [...params.skillSlots] : [],
  };
}

function normalizeFocusTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function toggleFocusTag(plan: BuildPlan, rawTag: string): BuildPlan {
  const tag = rawTag.trim();
  if (tag.length === 0) return plan;

  const exists = plan.focusTags.includes(tag);
  const nextTags = exists
    ? plan.focusTags.filter((item) => item !== tag)
    : [...plan.focusTags, tag];

  return {
    ...plan,
    focusTags: nextTags,
  };
}

export function updateBuildPlanMeta(
  plan: BuildPlan,
  patch: {
    readonly name?: string;
    readonly className?: string;
    readonly ascendancyName?: string | null;
    readonly level?: number | null;
  },
): BuildPlan {
  const nextName =
    patch.name !== undefined ? patch.name.trim() : plan.meta.name;
  const nextClassName =
    patch.className !== undefined ? patch.className.trim() : plan.meta.className;

  let nextAscendancy: string | undefined = plan.meta.ascendancyName;
  if (patch.ascendancyName === null) {
    nextAscendancy = undefined;
  } else if (patch.ascendancyName !== undefined) {
    const trimmed = patch.ascendancyName.trim();
    nextAscendancy = trimmed.length > 0 ? trimmed : undefined;
  }

  let nextLevel: number | undefined = plan.meta.level;
  if (patch.level === null) {
    nextLevel = undefined;
  } else if (patch.level !== undefined) {
    nextLevel = patch.level;
  }

  return {
    ...plan,
    meta: {
      name: nextName,
      className: nextClassName,
      ...(nextAscendancy ? { ascendancyName: nextAscendancy } : {}),
      ...(nextLevel !== undefined ? { level: nextLevel } : {}),
      importedNodeIds: [...plan.meta.importedNodeIds],
    },
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function validateSkillSlots(
  rawSlots: unknown,
  issues: BuildPlanValidationIssue[],
): BuildSkillSlot[] {
  if (!Array.isArray(rawSlots)) {
    issues.push({
      code: "INVALID_SKILL_SLOTS",
      path: "skillSlots",
      message: {
        en: "Field 'skillSlots' must be an array.",
        de: "Das Feld 'skillSlots' muss ein Array sein.",
      },
    });
    return [];
  }

  const normalizedSlots: BuildSkillSlot[] = [];

  for (let i = 0; i < rawSlots.length; i += 1) {
    const rawSlot = rawSlots[i];
    const slotPath = `skillSlots[${i}]`;

    if (!isPlainObject(rawSlot)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: slotPath,
        message: {
          en: `Skill slot #${i + 1} must be an object.`,
          de: `Skill-Slot #${i + 1} muss ein Objekt sein.`,
        },
      });
      continue;
    }

    if (!isNonEmptyString(rawSlot.id)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.id`,
        message: {
          en: `Skill slot #${i + 1} is missing a valid 'id'.`,
          de: `Skill-Slot #${i + 1} hat keine gültige 'id'.`,
        },
      });
      continue;
    }

    if (typeof rawSlot.role !== "string" || !SKILL_ROLE_SET.has(rawSlot.role)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.role`,
        message: {
          en: `Skill slot #${i + 1} has an unknown role '${String(rawSlot.role)}'.`,
          de: `Skill-Slot #${i + 1} hat eine unbekannte Rolle '${String(rawSlot.role)}'.`,
        },
      });
      continue;
    }

    if (rawSlot.skillId !== undefined && typeof rawSlot.skillId !== "string") {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.skillId`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'skillId'.`,
          de: `Skill-Slot #${i + 1} hat eine ungültige 'skillId'.`,
        },
      });
      continue;
    }

    if (
      rawSlot.activeVariantId !== undefined &&
      typeof rawSlot.activeVariantId !== "string"
    ) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.activeVariantId`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'activeVariantId'.`,
          de: `Skill-Slot #${i + 1} hat eine ungültige 'activeVariantId'.`,
        },
      });
      continue;
    }

    if (!Array.isArray(rawSlot.variants)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.variants`,
        message: {
          en: `Skill slot #${i + 1} must contain a 'variants' array.`,
          de: `Skill-Slot #${i + 1} muss ein 'variants'-Array enthalten.`,
        },
      });
      continue;
    }

    const normalizedVariants: SupportVariant[] = [];
    let variantsValid = true;

    for (let j = 0; j < rawSlot.variants.length; j += 1) {
      const rawVariant = rawSlot.variants[j];
      const variantPath = `${slotPath}.variants[${j}]`;

      if (
        !isPlainObject(rawVariant) ||
        !isNonEmptyString(rawVariant.id) ||
        typeof rawVariant.name !== "string" ||
        !Array.isArray(rawVariant.supportIds) ||
        !rawVariant.supportIds.every((id) => isNonEmptyString(id))
      ) {
        issues.push({
          code: "INVALID_SKILL_SLOTS",
          path: variantPath,
          message: {
            en: `Support variant #${j + 1} in skill slot #${i + 1} is invalid.`,
            de: `Support-Variante #${j + 1} in Skill-Slot #${i + 1} ist ungültig.`,
          },
        });
        variantsValid = false;
        continue;
      }

      normalizedVariants.push({
        id: rawVariant.id.trim(),
        name: rawVariant.name.trim(),
        supportIds: rawVariant.supportIds.map((id) => (id as string).trim()),
      });
    }

    if (!variantsValid) continue;

    const trimmedSkillId = rawSlot.skillId?.trim();
    const trimmedActiveVariantId = rawSlot.activeVariantId?.trim();

    normalizedSlots.push({
      id: rawSlot.id.trim(),
      role: rawSlot.role as SkillRole,
      ...(trimmedSkillId ? { skillId: trimmedSkillId } : {}),
      ...(trimmedActiveVariantId
        ? { activeVariantId: trimmedActiveVariantId }
        : {}),
      variants: normalizedVariants,
    });
  }

  return normalizedSlots;
}

/**
 * Validates an unknown parsed JSON value against the BuildPlan schema (v1).
 * Returns either a normalized `BuildPlan` or structured, localized validation issues.
 */
export function validateBuildPlan(input: unknown): BuildPlanParseResult {
  if (!isPlainObject(input)) {
    return {
      ok: false,
      issues: [
        {
          code: "NOT_AN_OBJECT",
          path: "$",
          message: {
            en: "Build JSON must be an object.",
            de: "Das Build-JSON muss ein Objekt sein.",
          },
        },
      ],
    };
  }

  const issues: BuildPlanValidationIssue[] = [];

  if (input.schemaVersion !== BUILD_PLAN_SCHEMA_VERSION) {
    issues.push({
      code: "UNSUPPORTED_SCHEMA_VERSION",
      path: "schemaVersion",
      message: {
        en: `Unsupported or missing 'schemaVersion' (expected ${BUILD_PLAN_SCHEMA_VERSION}, got ${String(input.schemaVersion)}).`,
        de: `Nicht unterstützte oder fehlende 'schemaVersion' (erwartet ${BUILD_PLAN_SCHEMA_VERSION}, erhalten ${String(input.schemaVersion)}).`,
      },
    });
  }

  const id = isNonEmptyString(input.id) ? input.id.trim() : "";
  if (id.length === 0) {
    issues.push({
      code: "INVALID_ID",
      path: "id",
      message: {
        en: "Build is missing a valid non-empty 'id'.",
        de: "Dem Build fehlt eine gültige, nicht-leere 'id'.",
      },
    });
  }

  let metaName = "";
  let metaClassName = "";
  let metaAscendancyName: string | undefined;
  let metaLevel: number | undefined;
  let metaImportedNodeIds: number[] = [];

  if (!isPlainObject(input.meta)) {
    issues.push({
      code: "INVALID_META",
      path: "meta",
      message: {
        en: "Build is missing the 'meta' section.",
        de: "Dem Build fehlt der Abschnitt 'meta'.",
      },
    });
  } else {
    const rawMeta = input.meta;

    if (!isNonEmptyString(rawMeta.name)) {
      issues.push({
        code: "INVALID_NAME",
        path: "meta.name",
        message: {
          en: "Build name ('meta.name') must be a non-empty string.",
          de: "Der Build-Name ('meta.name') darf nicht leer sein.",
        },
      });
    } else {
      metaName = rawMeta.name.trim();
    }

    if (!isNonEmptyString(rawMeta.className)) {
      issues.push({
        code: "INVALID_CLASS_NAME",
        path: "meta.className",
        message: {
          en: "Character class ('meta.className') must be a non-empty string.",
          de: "Die Charakterklasse ('meta.className') darf nicht leer sein.",
        },
      });
    } else {
      metaClassName = rawMeta.className.trim();
    }

    if (rawMeta.ascendancyName !== undefined) {
      if (typeof rawMeta.ascendancyName !== "string") {
        issues.push({
          code: "INVALID_ASCENDANCY_NAME",
          path: "meta.ascendancyName",
          message: {
            en: "Ascendancy ('meta.ascendancyName') must be a string when provided.",
            de: "Die Ascendancy ('meta.ascendancyName') muss ein Text sein.",
          },
        });
      } else {
        const trimmed = rawMeta.ascendancyName.trim();
        metaAscendancyName = trimmed.length > 0 ? trimmed : undefined;
      }
    }

    if (rawMeta.level !== undefined) {
      if (
        typeof rawMeta.level !== "number" ||
        !Number.isInteger(rawMeta.level) ||
        rawMeta.level < 1 ||
        rawMeta.level > 100
      ) {
        issues.push({
          code: "INVALID_LEVEL",
          path: "meta.level",
          message: {
            en: "Level ('meta.level') must be an integer between 1 and 100.",
            de: "Das Level ('meta.level') muss eine ganze Zahl zwischen 1 und 100 sein.",
          },
        });
      } else {
        metaLevel = rawMeta.level;
      }
    }

    if (
      !Array.isArray(rawMeta.importedNodeIds) ||
      !rawMeta.importedNodeIds.every((nodeId) => isNonNegativeInteger(nodeId))
    ) {
      issues.push({
        code: "INVALID_IMPORTED_NODE_IDS",
        path: "meta.importedNodeIds",
        message: {
          en: "Field 'meta.importedNodeIds' must be an array of non-negative integers.",
          de: "Das Feld 'meta.importedNodeIds' muss ein Array aus nicht-negativen Ganzzahlen sein.",
        },
      });
    } else {
      metaImportedNodeIds = [...rawMeta.importedNodeIds];
    }
  }

  let focusTags: string[] = [];
  if (
    !Array.isArray(input.focusTags) ||
    !input.focusTags.every((tag) => isNonEmptyString(tag))
  ) {
    issues.push({
      code: "INVALID_FOCUS_TAGS",
      path: "focusTags",
      message: {
        en: "Field 'focusTags' must be an array of non-empty strings.",
        de: "Das Feld 'focusTags' muss ein Array aus nicht-leeren Texten sein.",
      },
    });
  } else {
    focusTags = normalizeFocusTags(input.focusTags as string[]);
  }

  const skillSlots = validateSkillSlots(input.skillSlots, issues);

  if (issues.length > 0) {
    return {
      ok: false,
      issues,
    };
  }

  return {
    ok: true,
    buildPlan: {
      schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
      id,
      meta: {
        name: metaName,
        className: metaClassName,
        ...(metaAscendancyName ? { ascendancyName: metaAscendancyName } : {}),
        ...(metaLevel !== undefined ? { level: metaLevel } : {}),
        importedNodeIds: metaImportedNodeIds,
      },
      focusTags,
      skillSlots,
    },
  };
}

export function parseBuildPlanJson(rawJson: string): BuildPlanParseResult {
  if (rawJson.trim().length === 0) {
    return {
      ok: false,
      issues: [
        {
          code: "INVALID_JSON",
          path: "$",
          message: {
            en: "Input is empty. Please paste or upload a valid Build JSON file.",
            de: "Die Eingabe ist leer. Bitte füge ein gültiges Build-JSON ein oder lade eine Datei hoch.",
          },
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      issues: [
        {
          code: "INVALID_JSON",
          path: "$",
          message: {
            en: "Invalid JSON syntax. Please check the file or pasted text.",
            de: "Ungültige JSON-Syntax. Bitte prüfe die Datei oder den eingefügten Text.",
          },
        },
      ],
    };
  }

  return validateBuildPlan(parsed);
}

export function serializeBuildPlanJson(plan: BuildPlan): string {
  return JSON.stringify(plan, null, 2);
}
