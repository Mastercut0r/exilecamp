import {
  BUILD_PLAN_SCHEMA_VERSION,
  MAX_PASSIVE_POINT_LIMIT,
  MAX_SUPPORT_SOCKETS,
  MIN_PASSIVE_POINT_LIMIT,
  MIN_SUPPORT_SOCKETS,
  SKILL_ROLE_SET,
  normalizeFocusTags,
  normalizeSupportIds,
  type AscendancyPick,
  type AscendancyPlan,
  type BuildPlan,
  type BuildPlanParseResult,
  type BuildPlanValidationIssue,
  type BuildSkillSlot,
  type PassiveMark,
  type PassivePlan,
  type SkillRole,
  type SupportVariant,
} from "./build-plan-types.js";
import { normalizePassivePlan } from "./build-plan-passives.js";
import {
  sanitizeBuildProfilePriorities,
  type BuildProfilePriorities,
} from "./focus-tags.js";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** For messages. `String()` throws for objects such as `{"toString":null}` and very deep arrays. */
function describeRawValue(value: unknown): string {
  if (Array.isArray(value)) return "array";
  return typeof value === "object" && value !== null ? "object" : String(value);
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
          en: `Skill slot #${i + 1} has an unknown role '${describeRawValue(rawSlot.role)}'.`,
          de: `Skill-Slot #${i + 1} hat eine unbekannte Rolle '${describeRawValue(rawSlot.role)}'.`,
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
      rawSlot.grantedByAscendancy !== undefined &&
      typeof rawSlot.grantedByAscendancy !== "boolean"
    ) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.grantedByAscendancy`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'grantedByAscendancy' (expected true or false).`,
          de: `Skill-Slot #${i + 1} hat ein ungültiges 'grantedByAscendancy' (erwartet true oder false).`,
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

    if (
      rawSlot.socketLimit !== undefined &&
      (typeof rawSlot.socketLimit !== "number" ||
        !Number.isInteger(rawSlot.socketLimit) ||
        rawSlot.socketLimit < MIN_SUPPORT_SOCKETS ||
        rawSlot.socketLimit > MAX_SUPPORT_SOCKETS)
    ) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.socketLimit`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'socketLimit' (expected integer ${MIN_SUPPORT_SOCKETS}–${MAX_SUPPORT_SOCKETS}).`,
          de: `Skill-Slot #${i + 1} hat ein ungültiges 'socketLimit' (erwartet Ganzzahl ${MIN_SUPPORT_SOCKETS}–${MAX_SUPPORT_SOCKETS}).`,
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
      const rawVariant: unknown = rawSlot.variants[j];
      const variantPath = `${slotPath}.variants[${j}]`;

      const rawSocketedSkillIds = isPlainObject(rawVariant)
        ? rawVariant.socketedSkillIds
        : undefined;
      const hasValidSocketedSkillIds =
        rawSocketedSkillIds === undefined ||
        (Array.isArray(rawSocketedSkillIds) &&
          rawSocketedSkillIds.every((id) => isNonEmptyString(id)));

      if (
        !isPlainObject(rawVariant) ||
        !isNonEmptyString(rawVariant.id) ||
        typeof rawVariant.name !== "string" ||
        !Array.isArray(rawVariant.supportIds) ||
        !rawVariant.supportIds.every((id) => isNonEmptyString(id)) ||
        !hasValidSocketedSkillIds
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

      const normalizedSocketedSkillIds =
        Array.isArray(rawSocketedSkillIds) && rawSocketedSkillIds.length > 0
          ? normalizeSupportIds(rawSocketedSkillIds as string[])
          : [];

      normalizedVariants.push({
        id: rawVariant.id.trim(),
        name: rawVariant.name.trim(),
        supportIds: rawVariant.supportIds.map((id) => (id as string).trim()),
        ...(normalizedSocketedSkillIds.length > 0
          ? { socketedSkillIds: normalizedSocketedSkillIds }
          : {}),
      });
    }

    if (!variantsValid) continue;

    const trimmedSkillId = rawSlot.skillId?.trim();
    const trimmedActiveVariantId = rawSlot.activeVariantId?.trim();

    normalizedSlots.push({
      id: rawSlot.id.trim(),
      role: rawSlot.role as SkillRole,
      ...(trimmedSkillId ? { skillId: trimmedSkillId } : {}),
      ...(trimmedSkillId && rawSlot.grantedByAscendancy
        ? { grantedByAscendancy: true as const }
        : {}),
      ...(typeof rawSlot.socketLimit === "number"
        ? { socketLimit: rawSlot.socketLimit }
        : {}),
      ...(trimmedActiveVariantId
        ? { activeVariantId: trimmedActiveVariantId }
        : {}),
      variants: normalizedVariants,
    });
  }

  return normalizedSlots;
}

function validatePassivePlan(
  rawPlan: unknown,
  issues: BuildPlanValidationIssue[],
): PassivePlan | undefined {
  if (rawPlan === undefined) return undefined;

  if (!isPlainObject(rawPlan)) {
    issues.push({
      code: "INVALID_PASSIVE_PLAN",
      path: "passivePlan",
      message: {
        en: "Field 'passivePlan' must be an object when provided.",
        de: "Das Feld 'passivePlan' muss ein Objekt sein, wenn es angegeben ist.",
      },
    });
    return undefined;
  }

  const marks: PassiveMark[] = [];
  if (!Array.isArray(rawPlan.marks)) {
    issues.push({
      code: "INVALID_PASSIVE_PLAN",
      path: "passivePlan.marks",
      message: {
        en: "Field 'passivePlan.marks' must be an array.",
        de: "Das Feld 'passivePlan.marks' muss ein Array sein.",
      },
    });
  } else {
    const seenNodeIds = new Set<number>();
    rawPlan.marks.forEach((rawMark: unknown, index) => {
      if (
        !isPlainObject(rawMark) ||
        !isNonNegativeInteger(rawMark.nodeId) ||
        (rawMark.priority !== "must" && rawMark.priority !== "nice")
      ) {
        issues.push({
          code: "INVALID_PASSIVE_PLAN",
          path: `passivePlan.marks[${index}]`,
          message: {
            en: `Marked passive #${index + 1} needs a non-negative integer 'nodeId' and the priority 'must' or 'nice'.`,
            de: `Gemerkter Knoten #${index + 1} braucht eine nicht-negative Ganzzahl als 'nodeId' und die Stufe 'must' oder 'nice'.`,
          },
        });
        return;
      }
      if (seenNodeIds.has(rawMark.nodeId)) {
        issues.push({
          code: "INVALID_PASSIVE_PLAN",
          path: `passivePlan.marks[${index}].nodeId`,
          message: {
            en: `Passive node ${rawMark.nodeId} is marked more than once.`,
            de: `Der Knoten ${rawMark.nodeId} ist mehrfach gemerkt.`,
          },
        });
        return;
      }
      seenNodeIds.add(rawMark.nodeId);
      marks.push({ nodeId: rawMark.nodeId, priority: rawMark.priority });
    });
  }

  const rawLimit = rawPlan.pointLimit;
  if (
    rawLimit !== undefined &&
    (!isNonNegativeInteger(rawLimit) ||
      rawLimit < MIN_PASSIVE_POINT_LIMIT ||
      rawLimit > MAX_PASSIVE_POINT_LIMIT)
  ) {
    issues.push({
      code: "INVALID_PASSIVE_PLAN",
      path: "passivePlan.pointLimit",
      message: {
        en: `Field 'passivePlan.pointLimit' must be an integer between ${MIN_PASSIVE_POINT_LIMIT} and ${MAX_PASSIVE_POINT_LIMIT}.`,
        de: `Das Feld 'passivePlan.pointLimit' muss eine ganze Zahl zwischen ${MIN_PASSIVE_POINT_LIMIT} und ${MAX_PASSIVE_POINT_LIMIT} sein.`,
      },
    });
    return undefined;
  }

  return normalizePassivePlan(marks, rawLimit);
}

/** Checks only the structure. Nodes and options missing in the tree data stay in the plan. */
function validateAscendancyPlan(
  rawPlan: unknown,
  issues: BuildPlanValidationIssue[],
): AscendancyPlan | undefined {
  if (rawPlan === undefined) return undefined;

  if (!isPlainObject(rawPlan) || !Array.isArray(rawPlan.picks)) {
    issues.push({
      code: "INVALID_ASCENDANCY_PLAN",
      path: "ascendancyPlan",
      message: {
        en: "Field 'ascendancyPlan' must be an object with the array 'picks' when provided.",
        de: "Das Feld 'ascendancyPlan' muss ein Objekt mit dem Array 'picks' sein, wenn es angegeben ist.",
      },
    });
    return undefined;
  }

  const picks: AscendancyPick[] = [];
  rawPlan.picks.forEach((rawPick: unknown, index) => {
    if (
      !isPlainObject(rawPick) ||
      !isNonNegativeInteger(rawPick.nodeId) ||
      (rawPick.choiceId !== undefined && !isNonNegativeInteger(rawPick.choiceId))
    ) {
      issues.push({
        code: "INVALID_ASCENDANCY_PLAN",
        path: `ascendancyPlan.picks[${index}]`,
        message: {
          en: `Planned ascendancy node #${index + 1} needs a non-negative integer 'nodeId' and, if provided, a non-negative integer 'choiceId'.`,
          de: `Geplanter Aszendenzknoten #${index + 1} braucht eine nicht-negative Ganzzahl als 'nodeId' und, falls angegeben, als 'choiceId'.`,
        },
      });
      return;
    }
    const { nodeId, choiceId } = rawPick;
    if (picks.some((pick) => pick.nodeId === nodeId)) {
      issues.push({
        code: "INVALID_ASCENDANCY_PLAN",
        path: `ascendancyPlan.picks[${index}].nodeId`,
        message: {
          en: `Ascendancy node ${nodeId} is planned more than once.`,
          de: `Der Aszendenzknoten ${nodeId} ist mehrfach geplant.`,
        },
      });
      return;
    }
    picks.push({ nodeId, ...(choiceId !== undefined ? { choiceId } : {}) });
  });
  return picks.length > 0 ? { picks } : undefined;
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
        en: `Unsupported or missing 'schemaVersion' (expected ${BUILD_PLAN_SCHEMA_VERSION}, got ${describeRawValue(input.schemaVersion)}).`,
        de: `Nicht unterstützte oder fehlende 'schemaVersion' (erwartet ${BUILD_PLAN_SCHEMA_VERSION}, erhalten ${describeRawValue(input.schemaVersion)}).`,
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

  let profilePriorities: BuildProfilePriorities | undefined;
  if (input.profilePriorities !== undefined) {
    if (!isPlainObject(input.profilePriorities)) {
      issues.push({
        code: "INVALID_PROFILE_PRIORITIES",
        path: "profilePriorities",
        message: {
          en: "Field 'profilePriorities' must be an object when provided.",
          de: "Das Feld 'profilePriorities' muss ein Objekt sein, wenn es angegeben ist.",
        },
      });
    } else {
      const rawPriorities = input.profilePriorities;
      let prioritiesStructurallyValid = true;

      if (
        rawPriorities.primaryIdentity !== undefined &&
        typeof rawPriorities.primaryIdentity !== "string"
      ) {
        issues.push({
          code: "INVALID_PROFILE_PRIORITIES",
          path: "profilePriorities.primaryIdentity",
          message: {
            en: "Field 'profilePriorities.primaryIdentity' must be a string when provided.",
            de: "Das Feld 'profilePriorities.primaryIdentity' muss ein Text sein.",
          },
        });
        prioritiesStructurallyValid = false;
      }

      if (
        rawPriorities.primaryDamage !== undefined &&
        typeof rawPriorities.primaryDamage !== "string"
      ) {
        issues.push({
          code: "INVALID_PROFILE_PRIORITIES",
          path: "profilePriorities.primaryDamage",
          message: {
            en: "Field 'profilePriorities.primaryDamage' must be a string when provided.",
            de: "Das Feld 'profilePriorities.primaryDamage' muss ein Text sein.",
          },
        });
        prioritiesStructurallyValid = false;
      }

      if (prioritiesStructurallyValid) {
        // Stale, unselected, or wrong-group priority references are cleaned on import.
        profilePriorities = sanitizeBuildProfilePriorities(focusTags, {
          ...(typeof rawPriorities.primaryIdentity === "string"
            ? { primaryIdentity: rawPriorities.primaryIdentity }
            : {}),
          ...(typeof rawPriorities.primaryDamage === "string"
            ? { primaryDamage: rawPriorities.primaryDamage }
            : {}),
        });
      }
    }
  }

  const skillSlots = validateSkillSlots(input.skillSlots, issues);
  const passivePlan = validatePassivePlan(input.passivePlan, issues);
  const ascendancyPlan = validateAscendancyPlan(input.ascendancyPlan, issues);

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
      ...(profilePriorities ? { profilePriorities } : {}),
      skillSlots,
      ...(passivePlan ? { passivePlan } : {}),
      ...(ascendancyPlan ? { ascendancyPlan } : {}),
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
