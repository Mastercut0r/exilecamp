import {
  BUILD_PLAN_SCHEMA_VERSION,
  MAX_SUPPORT_SOCKETS,
  MIN_SUPPORT_SOCKETS,
  SKILL_ROLE_SET,
  normalizeFocusTags,
  normalizeSupportIds,
  type BuildPlan,
  type BuildPlanParseResult,
  type BuildPlanValidationIssue,
  type BuildSkillSlot,
  type PlannedPassiveTarget,
  type SkillRole,
  type SupportVariant,
} from "./build-plan-types.js";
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
      const rawVariant = rawSlot.variants[j];
      const variantPath = `${slotPath}.variants[${j}]`;

      const rawSocketedSkillIds = rawVariant.socketedSkillIds;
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

  let plannedNodes: PlannedPassiveTarget[] | undefined;
  if (input.plannedNodes !== undefined) {
    if (!Array.isArray(input.plannedNodes)) {
      issues.push({
        code: "INVALID_PLANNED_NODES",
        path: "plannedNodes",
        message: {
          en: "Field 'plannedNodes' must be an array when provided.",
          de: "Das Feld 'plannedNodes' muss ein Array sein, wenn es angegeben ist.",
        },
      });
    } else {
      const normalizedTargets: PlannedPassiveTarget[] = [];
      const seenTargetIds = new Set<number>();

      for (let i = 0; i < input.plannedNodes.length; i += 1) {
        const rawEntry = input.plannedNodes[i];
        const entryPath = `plannedNodes[${i}]`;

        if (!isPlainObject(rawEntry)) {
          issues.push({
            code: "INVALID_PLANNED_NODES",
            path: entryPath,
            message: {
              en: `Planned node step #${i + 1} must be an object.`,
              de: `Geplanter Knoten-Schritt #${i + 1} muss ein Objekt sein.`,
            },
          });
          continue;
        }

        if (!isNonNegativeInteger(rawEntry.targetNodeId)) {
          issues.push({
            code: "INVALID_PLANNED_NODES",
            path: `${entryPath}.targetNodeId`,
            message: {
              en: `Planned node step #${i + 1} must have a valid non-negative integer 'targetNodeId'.`,
              de: `Geplanter Knoten-Schritt #${i + 1} benötigt eine gültige nicht-negative Ganzzahl für 'targetNodeId'.`,
            },
          });
          continue;
        }

        if (
          !Array.isArray(rawEntry.pathNodeIds) ||
          rawEntry.pathNodeIds.length === 0 ||
          !rawEntry.pathNodeIds.every((nodeId) => isNonNegativeInteger(nodeId))
        ) {
          issues.push({
            code: "INVALID_PLANNED_NODES",
            path: `${entryPath}.pathNodeIds`,
            message: {
              en: `Planned node step #${i + 1} must have a non-empty array of non-negative integer 'pathNodeIds'.`,
              de: `Geplanter Knoten-Schritt #${i + 1} benötigt ein nicht-leeres Array aus nicht-negativen Ganzzahlen für 'pathNodeIds'.`,
            },
          });
          continue;
        }

        if (seenTargetIds.has(rawEntry.targetNodeId)) {
          continue;
        }
        seenTargetIds.add(rawEntry.targetNodeId);

        const uniquePath: number[] = [];
        const seenPathNodes = new Set<number>();
        for (const nodeId of rawEntry.pathNodeIds as number[]) {
          if (seenPathNodes.has(nodeId)) continue;
          seenPathNodes.add(nodeId);
          uniquePath.push(nodeId);
        }
        if (!seenPathNodes.has(rawEntry.targetNodeId)) {
          uniquePath.push(rawEntry.targetNodeId);
        }

        normalizedTargets.push({
          targetNodeId: rawEntry.targetNodeId,
          pathNodeIds: uniquePath,
        });
      }

      if (normalizedTargets.length > 0) {
        plannedNodes = normalizedTargets;
      }
    }
  }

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
      ...(plannedNodes ? { plannedNodes } : {}),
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
