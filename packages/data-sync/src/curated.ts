import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  FOCUS_TAG_CATALOG,
  MECHANIC_TAGS,
  PROFILE_RULE_APPLICATION_MODES,
  PROFILE_RULE_KINDS,
  PROFILE_RULE_PROVENANCE_SOURCES,
  SCALING_GLOSSARY_CATEGORIES,
  SCALING_GLOSSARY_KEYS,
  SUPPORT_DRAWBACK_KINDS,
  SUPPORT_INTENTS,
  type GeneratedDatasetMeta,
  type GeneratedProfileRulesDataset,
  type GeneratedScalingGlossaryDataset,
  type LocalizedText,
  type MechanicTag,
  type ProfileRule,
  type ScalingGlossaryEntry,
  type ScalingGlossaryKey,
  type SkillDefinition,
  type SupportDefinition,
  type SupportDrawback,
  type SupportIntent,
} from "@poe2-planner/domain";

const LocalizedTextSchema = z
  .object({
    en: z.string().trim().min(1, "English ('en') text must not be empty"),
    de: z.string().trim().min(1, "German ('de') text must not be empty if provided").optional(),
  })
  .strict();

const RequiredBilingualTextSchema = z
  .object({
    en: z.string().trim().min(1, "English ('en') text must not be empty"),
    de: z.string().trim().min(1, "German ('de') text must not be empty"),
  })
  .strict();

const FOCUS_TAG_BY_ID = new Map(
  FOCUS_TAG_CATALOG.map((tag) => [tag.id, tag] as const),
);
const MECHANIC_TAG_SET = new Set<string>(MECHANIC_TAGS);

const SupportIntentSchema = z.enum(SUPPORT_INTENTS);
const MechanicTagSchema = z.enum(MECHANIC_TAGS);
const DrawbackKindSchema = z.enum(SUPPORT_DRAWBACK_KINDS);
const ScalingGlossaryCategorySchema = z.enum(SCALING_GLOSSARY_CATEGORIES);
const ScalingGlossaryKeySchema = z.enum(SCALING_GLOSSARY_KEYS);
const ProfileRuleKindSchema = z.enum(PROFILE_RULE_KINDS);
const ProfileRuleApplicationModeSchema = z.enum(PROFILE_RULE_APPLICATION_MODES);
const ProfileRuleProvenanceSourceSchema = z.enum(
  PROFILE_RULE_PROVENANCE_SOURCES,
);

const CuratedDrawbackSchema = z
  .object({
    kind: DrawbackKindSchema,
    value: z.number().optional(),
    label: z.string().trim().min(1),
  })
  .strict();

const CuratedSupportOverrideSchema = z
  .object({
    intents: z.array(SupportIntentSchema).min(1).optional(),
    addsProduces: z.array(MechanicTagSchema).optional(),
    addsConsumes: z.array(MechanicTagSchema).optional(),
    extraDrawbacks: z.array(CuratedDrawbackSchema).optional(),
    feelSummary: LocalizedTextSchema.optional(),
    curatedNotes: LocalizedTextSchema.optional(),
  })
  .strict();

export const CuratedSupportsFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    supports: z.record(z.string().min(1), CuratedSupportOverrideSchema),
  })
  .strict();

const CuratedSkillComboOverrideSchema = z
  .object({
    addProduces: z.array(MechanicTagSchema).optional(),
    removeProduces: z.array(MechanicTagSchema).optional(),
    addConsumes: z.array(MechanicTagSchema).optional(),
    removeConsumes: z.array(MechanicTagSchema).optional(),
    curatedNotes: LocalizedTextSchema.optional(),
  })
  .strict();

export const CuratedCombosFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    skills: z.record(z.string().min(1), CuratedSkillComboOverrideSchema),
  })
  .strict();

export const CuratedTranslationsFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    locale: z.literal("de"),
    skills: z.record(z.string().min(1), z.string().trim().min(1)),
    supports: z.record(z.string().min(1), z.string().trim().min(1)),
    nodes: z.record(z.string().regex(/^\d+$/, "Node key must be a numeric node ID"), z.string().trim().min(1)),
    /** German names of class-specific notable variants, keyed by their English name. */
    notableVariants: z.record(z.string().min(1), z.string().trim().min(1)).default({}),
    /** German names of options and renamed variants of ascendancy nodes, keyed by their English name. */
    ascendancyNames: z.record(z.string().min(1), z.string().trim().min(1)).default({}),
  })
  .strict();

const CuratedScalingGlossaryEntrySchema = z
  .object({
    category: ScalingGlossaryCategorySchema,
    title: LocalizedTextSchema,
    summary: LocalizedTextSchema,
    ruleOfThumb: LocalizedTextSchema.optional(),
  })
  .strict();

export const CuratedScalingGlossaryFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    entries: z.partialRecord(
      ScalingGlossaryKeySchema,
      CuratedScalingGlossaryEntrySchema,
    ),
  })
  .strict();

const CuratedProfileRuleProvenanceSchema = z
  .object({
    source: ProfileRuleProvenanceSourceSchema,
    keywordIds: z
      .array(z.string().trim().min(1, "keywordId must not be empty"))
      .min(
        1,
        "provenance.keywordIds must contain at least one verifiable keyword ID",
      ),
    exampleSupportIds: z
      .array(z.string().trim().min(1, "exampleSupportId must not be empty"))
      .min(
        1,
        "provenance.exampleSupportIds must contain at least one support ID when provided",
      )
      .optional(),
    note: z.string().trim().min(1, "provenance.note must not be empty"),
  })
  .strict();

const CuratedProfileRuleSchema = z
  .object({
    kind: ProfileRuleKindSchema,
    targetFocusTag: z
      .string()
      .trim()
      .min(1, "targetFocusTag must not be empty"),
    mechanicTag: MechanicTagSchema.optional(),
    typicalSourceFocusTags: z
      .array(z.string().trim().min(1, "Source focus tag must not be empty"))
      .min(
        1,
        "typicalSourceFocusTags must contain at least one alternative source tag",
      ),
    applicationMode: ProfileRuleApplicationModeSchema,
    allowAlternativeSources: z.boolean(),
    rationale: RequiredBilingualTextSchema,
    provenance: CuratedProfileRuleProvenanceSchema,
  })
  .strict();

const PROFILE_RULE_ID_RE = /^[a-z][a-z0-9-]*$/;

export const CuratedProfileRulesFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    rules: z.record(
      z
        .string()
        .regex(
          PROFILE_RULE_ID_RE,
          "Rule ID must be lowercase kebab-case (e.g. 'ailment-source-shock')",
        ),
      CuratedProfileRuleSchema,
    ),
  })
  .strict()
  .superRefine((data, ctx) => {
    const entries = Object.entries(data.rules);
    if (entries.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["rules"],
        message: "rules must contain at least one profile rule",
      });
      return;
    }

    const seenTargetByKind = new Map<string, string>();
    const seenMechanicByKind = new Map<string, string>();

    for (const [ruleId, rule] of entries) {
      const targetDef = FOCUS_TAG_BY_ID.get(rule.targetFocusTag);
      if (!targetDef) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", ruleId, "targetFocusTag"],
          message: `Unknown focus tag "${rule.targetFocusTag}" (not in FOCUS_TAG_CATALOG)`,
        });
      } else if (
        rule.kind === "typicalAilmentSource" &&
        targetDef.category !== "synergy"
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", ruleId, "targetFocusTag"],
          message: `Contradictory targetFocusTag "${rule.targetFocusTag}" (category "${targetDef.category}"); typicalAilmentSource rules must target a "synergy" focus tag`,
        });
      }

      const targetKey = `${rule.kind}:${rule.targetFocusTag}`;
      const existingTargetRuleId = seenTargetByKind.get(targetKey);
      if (existingTargetRuleId !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", ruleId, "targetFocusTag"],
          message: `Duplicate/conflicting rule for (${rule.kind}, "${rule.targetFocusTag}") — already defined by "${existingTargetRuleId}"`,
        });
      } else {
        seenTargetByKind.set(targetKey, ruleId);
      }

      if (rule.mechanicTag !== undefined) {
        if (
          MECHANIC_TAG_SET.has(rule.targetFocusTag) &&
          rule.mechanicTag !== rule.targetFocusTag
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "mechanicTag"],
            message: `Contradictory mechanicTag "${rule.mechanicTag}" for targetFocusTag "${rule.targetFocusTag}"`,
          });
        }

        const mechanicKey = `${rule.kind}:${rule.mechanicTag}`;
        const existingMechanicRuleId = seenMechanicByKind.get(mechanicKey);
        if (existingMechanicRuleId !== undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "mechanicTag"],
            message: `Duplicate/conflicting rule for (${rule.kind}, mechanicTag "${rule.mechanicTag}") — already defined by "${existingMechanicRuleId}"`,
          });
        } else {
          seenMechanicByKind.set(mechanicKey, ruleId);
        }
      }

      if (
        rule.kind === "typicalAilmentSource" &&
        !rule.allowAlternativeSources
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["rules", ruleId, "allowAlternativeSources"],
          message:
            "Contradictory typicalAilmentSource rule: allowAlternativeSources must be true so explicit skill/support evidence can override typical-path heuristics",
        });
      }

      const seenSourceTags = new Set<string>();
      for (const [index, sourceTag] of rule.typicalSourceFocusTags.entries()) {
        const sourceDef = FOCUS_TAG_BY_ID.get(sourceTag);
        if (!sourceDef) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "typicalSourceFocusTags", index],
            message: `Unknown focus tag "${sourceTag}" (not in FOCUS_TAG_CATALOG)`,
          });
        } else if (
          rule.kind === "typicalAilmentSource" &&
          sourceDef.category !== "damage"
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "typicalSourceFocusTags", index],
            message: `Contradictory source focus tag "${sourceTag}" (category "${sourceDef.category}"); typicalAilmentSource rules require "damage" focus tags`,
          });
        }

        if (sourceTag === rule.targetFocusTag) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "typicalSourceFocusTags", index],
            message: `Contradictory self-reference: typicalSourceFocusTags must not contain targetFocusTag "${sourceTag}"`,
          });
        }

        if (seenSourceTags.has(sourceTag)) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "typicalSourceFocusTags", index],
            message: `Duplicate source focus tag "${sourceTag}" in typicalSourceFocusTags`,
          });
        } else {
          seenSourceTags.add(sourceTag);
        }
      }

      const seenKeywordIds = new Set<string>();
      for (const [index, keywordId] of rule.provenance.keywordIds.entries()) {
        if (seenKeywordIds.has(keywordId)) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "provenance", "keywordIds", index],
            message: `Duplicate keywordId "${keywordId}" in provenance.keywordIds`,
          });
        } else {
          seenKeywordIds.add(keywordId);
        }
      }

      const seenSupportIds = new Set<string>();
      for (const [index, supportId] of (
        rule.provenance.exampleSupportIds ?? []
      ).entries()) {
        if (seenSupportIds.has(supportId)) {
          ctx.addIssue({
            code: "custom",
            path: ["rules", ruleId, "provenance", "exampleSupportIds", index],
            message: `Duplicate exampleSupportId "${supportId}" in provenance.exampleSupportIds`,
          });
        } else {
          seenSupportIds.add(supportId);
        }
      }
    }
  });

export type CuratedSupportOverride = z.infer<typeof CuratedSupportOverrideSchema>;
export type CuratedSupportsFile = z.infer<typeof CuratedSupportsFileSchema>;
export type CuratedSkillComboOverride = z.infer<
  typeof CuratedSkillComboOverrideSchema
>;
export type CuratedCombosFile = z.infer<typeof CuratedCombosFileSchema>;
export type CuratedTranslationsFile = z.infer<typeof CuratedTranslationsFileSchema>;
export type CuratedScalingGlossaryEntry = z.infer<
  typeof CuratedScalingGlossaryEntrySchema
>;
export type CuratedScalingGlossaryFile = z.infer<
  typeof CuratedScalingGlossaryFileSchema
>;
export type CuratedProfileRule = z.infer<typeof CuratedProfileRuleSchema>;
export type CuratedProfileRulesFile = z.infer<
  typeof CuratedProfileRulesFileSchema
>;

export interface LoadedCuratedData {
  readonly supports: CuratedSupportsFile;
  readonly combos: CuratedCombosFile;
  readonly translationsDe: CuratedTranslationsFile;
  readonly scalingGlossary: CuratedScalingGlossaryFile;
  readonly profileRules: CuratedProfileRulesFile;
}

export function parseCuratedSupportsYaml(yamlText: string): CuratedSupportsFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedSupportsFileSchema.parse(raw);
}

export function parseCuratedCombosYaml(yamlText: string): CuratedCombosFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedCombosFileSchema.parse(raw);
}

export function parseCuratedTranslationsYaml(yamlText: string): CuratedTranslationsFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedTranslationsFileSchema.parse(raw);
}

export function parseCuratedScalingGlossaryYaml(
  yamlText: string,
): CuratedScalingGlossaryFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedScalingGlossaryFileSchema.parse(raw);
}

export function parseCuratedProfileRulesYaml(
  yamlText: string,
): CuratedProfileRulesFile {
  const raw: unknown = parseYaml(yamlText);
  const parsed = CuratedProfileRulesFileSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const issuePath =
          issue.path.length > 0 ? issue.path.join(".") : "<root>";
        return `- ${issuePath}: ${issue.message}`;
      })
      .join("\n");
    throw new Error(
      `Invalid curated profile-rules YAML (${parsed.error.issues.length} error(s)):\n${details}`,
    );
  }
  return parsed.data;
}

export function buildProfileRulesDataset(
  meta: GeneratedDatasetMeta,
  profileRulesFile: CuratedProfileRulesFile,
): GeneratedProfileRulesDataset {
  const rules: ProfileRule[] = Object.entries(profileRulesFile.rules)
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([id, rule]) => {
      const typicalSourceFocusTags = [...rule.typicalSourceFocusTags].sort(
        (a, b) => a.localeCompare(b, "en"),
      );
      const keywordIds = [...rule.provenance.keywordIds].sort((a, b) =>
        a.localeCompare(b, "en"),
      );
      const exampleSupportIds = rule.provenance.exampleSupportIds
        ? [...rule.provenance.exampleSupportIds].sort((a, b) =>
            a.localeCompare(b, "en"),
          )
        : undefined;

      return {
        id,
        kind: rule.kind,
        targetFocusTag: rule.targetFocusTag,
        ...(rule.mechanicTag !== undefined
          ? { mechanicTag: rule.mechanicTag }
          : {}),
        typicalSourceFocusTags,
        applicationMode: rule.applicationMode,
        allowAlternativeSources: rule.allowAlternativeSources,
        rationale: {
          en: rule.rationale.en,
          de: rule.rationale.de,
        },
        provenance: {
          source: rule.provenance.source,
          keywordIds,
          ...(exampleSupportIds !== undefined ? { exampleSupportIds } : {}),
          note: rule.provenance.note,
        },
      };
    });

  return {
    meta,
    rules,
  };
}

export function buildScalingGlossaryDataset(
  meta: GeneratedDatasetMeta,
  glossaryFile: CuratedScalingGlossaryFile,
): GeneratedScalingGlossaryDataset {
  const entries: ScalingGlossaryEntry[] = (
    Object.entries(glossaryFile.entries) as [
      ScalingGlossaryKey,
      CuratedScalingGlossaryEntry | undefined,
    ][]
  )
    .filter(
      (
        pair,
      ): pair is [ScalingGlossaryKey, CuratedScalingGlossaryEntry] =>
        pair[1] !== undefined,
    )
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([key, entry]) => {
      const title = toLocalizedText(entry.title)!;
      const summary = toLocalizedText(entry.summary)!;
      const ruleOfThumb = toLocalizedText(entry.ruleOfThumb);
      return {
        key,
        category: entry.category,
        title,
        summary,
        ...(ruleOfThumb ? { ruleOfThumb } : {}),
      };
    });

  return {
    meta,
    entries,
  };
}

export async function loadCuratedData(curatedDir: string): Promise<LoadedCuratedData> {
  const supportsPath = path.join(curatedDir, "supports.yaml");
  const combosPath = path.join(curatedDir, "combos.yaml");
  const translationsDePath = path.join(curatedDir, "translations.de.yaml");
  const scalingGlossaryPath = path.join(curatedDir, "scaling-glossary.yaml");
  const profileRulesPath = path.join(curatedDir, "profile-rules.yaml");

  const [
    supportsRaw,
    combosRaw,
    translationsDeRaw,
    scalingGlossaryRaw,
    profileRulesRaw,
  ] = await Promise.all([
    readFile(supportsPath, "utf8"),
    readFile(combosPath, "utf8"),
    readFile(translationsDePath, "utf8"),
    readFile(scalingGlossaryPath, "utf8"),
    readFile(profileRulesPath, "utf8"),
  ]);

  return {
    supports: parseCuratedSupportsYaml(supportsRaw),
    combos: parseCuratedCombosYaml(combosRaw),
    translationsDe: parseCuratedTranslationsYaml(translationsDeRaw),
    scalingGlossary: parseCuratedScalingGlossaryYaml(scalingGlossaryRaw),
    profileRules: parseCuratedProfileRulesYaml(profileRulesRaw),
  };
}

export function validateCuratedReferences(params: {
  readonly curated: LoadedCuratedData;
  readonly validSkillIds: ReadonlySet<string>;
  readonly validSupportIds: ReadonlySet<string>;
  readonly validNodeIds?: ReadonlySet<number>;
  readonly validNotableVariantNames?: ReadonlySet<string>;
  readonly validAscendancyNames?: ReadonlySet<string>;
  readonly validKeywordIds?: ReadonlySet<string>;
}): void {
  const errors: string[] = [];

  for (const supportId of Object.keys(params.curated.supports.supports)) {
    if (!params.validSupportIds.has(supportId)) {
      errors.push(`Unknown supportId in data/curated/supports.yaml: "${supportId}"`);
    }
  }

  for (const skillId of Object.keys(params.curated.combos.skills)) {
    if (!params.validSkillIds.has(skillId)) {
      errors.push(`Unknown skillId in data/curated/combos.yaml: "${skillId}"`);
    }
  }

  for (const skillId of Object.keys(params.curated.translationsDe.skills)) {
    if (!params.validSkillIds.has(skillId)) {
      errors.push(`Unknown skillId in data/curated/translations.de.yaml: "${skillId}"`);
    }
  }

  for (const supportId of Object.keys(params.curated.translationsDe.supports)) {
    if (!params.validSupportIds.has(supportId)) {
      errors.push(`Unknown supportId in data/curated/translations.de.yaml: "${supportId}"`);
    }
  }

  if (params.validNodeIds) {
    for (const nodeKey of Object.keys(params.curated.translationsDe.nodes)) {
      const nodeId = Number(nodeKey);
      if (!params.validNodeIds.has(nodeId)) {
        errors.push(`Unknown nodeId in data/curated/translations.de.yaml: "${nodeKey}"`);
      }
    }
  }

  if (params.validNotableVariantNames) {
    for (const name of Object.keys(params.curated.translationsDe.notableVariants)) {
      if (!params.validNotableVariantNames.has(name)) {
        errors.push(`Unknown notable variant in data/curated/translations.de.yaml: "${name}"`);
      }
    }
  }

  if (params.validAscendancyNames) {
    for (const name of Object.keys(params.curated.translationsDe.ascendancyNames)) {
      if (!params.validAscendancyNames.has(name)) {
        errors.push(
          `Unknown ascendancy option or variant in data/curated/translations.de.yaml: "${name}"`,
        );
      }
    }
  }

  for (const [ruleId, rule] of Object.entries(params.curated.profileRules.rules)) {
    for (const supportId of rule.provenance.exampleSupportIds ?? []) {
      if (!params.validSupportIds.has(supportId)) {
        errors.push(
          `Unknown exampleSupportId in data/curated/profile-rules.yaml (rules.${ruleId}.provenance.exampleSupportIds): "${supportId}"`,
        );
      }
    }

    if (params.validKeywordIds) {
      for (const keywordId of rule.provenance.keywordIds) {
        if (!params.validKeywordIds.has(keywordId)) {
          errors.push(
            `Unknown keywordId in data/curated/profile-rules.yaml (rules.${ruleId}.provenance.keywordIds): "${keywordId}"`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Curated reference validation failed (${errors.length} error(s)):\n- ${errors.join("\n- ")}`,
    );
  }
}

function toLocalizedText(
  input: { readonly en: string; readonly de?: string } | undefined,
): LocalizedText | undefined {
  if (!input) return undefined;
  return input.de !== undefined ? { en: input.en, de: input.de } : { en: input.en };
}

function sortUnique<T extends string>(items: Iterable<T>): T[] {
  return [...new Set(items)].sort();
}

export function applyCuratedSkillOverride(
  skill: SkillDefinition,
  override: CuratedSkillComboOverride | undefined,
  germanName?: string,
): SkillDefinition {
  const localizedName: LocalizedText = germanName
    ? { en: skill.name, de: germanName }
    : skill.localizedName;

  if (!override) {
    return germanName ? { ...skill, localizedName } : skill;
  }

  const produces = new Set<MechanicTag>(skill.produces);
  for (const p of override.addProduces ?? []) produces.add(p);
  for (const p of override.removeProduces ?? []) produces.delete(p);

  const consumes = new Set<MechanicTag>(skill.consumes);
  for (const c of override.addConsumes ?? []) consumes.add(c);
  for (const c of override.removeConsumes ?? []) consumes.delete(c);

  const curatedNotes = toLocalizedText(override.curatedNotes) ?? skill.curatedNotes;

  return {
    ...skill,
    localizedName,
    produces: sortUnique(produces),
    consumes: sortUnique(consumes),
    ...(curatedNotes ? { curatedNotes } : {}),
    isCurated: true,
  };
}

export function applyCuratedSupportOverride(
  support: SupportDefinition,
  override: CuratedSupportOverride | undefined,
  germanName?: string,
): SupportDefinition {
  const localizedName: LocalizedText = germanName
    ? { en: support.name, de: germanName }
    : support.localizedName;

  if (!override) {
    return germanName ? { ...support, localizedName } : support;
  }

  const intents: readonly SupportIntent[] = override.intents
    ? sortUnique(override.intents)
    : support.intents;

  const addsProduces = sortUnique([
    ...support.addsProduces,
    ...(override.addsProduces ?? []),
  ]);
  const addsConsumes = sortUnique([
    ...support.addsConsumes,
    ...(override.addsConsumes ?? []),
  ]);

  const drawbacks: SupportDrawback[] = [...support.drawbacks];
  for (const extra of override.extraDrawbacks ?? []) {
    const entry: SupportDrawback = {
      kind: extra.kind,
      ...(extra.value !== undefined ? { value: extra.value } : {}),
      label: extra.label,
    };
    if (!drawbacks.some((d) => d.kind === entry.kind && d.label === entry.label)) {
      drawbacks.push(entry);
    }
  }

  const feelSummary = toLocalizedText(override.feelSummary) ?? support.feelSummary;
  const curatedNotes = toLocalizedText(override.curatedNotes) ?? support.curatedNotes;

  return {
    ...support,
    localizedName,
    intents,
    addsProduces,
    addsConsumes,
    drawbacks,
    ...(feelSummary ? { feelSummary } : {}),
    ...(curatedNotes ? { curatedNotes } : {}),
    isCurated: true,
  };
}
