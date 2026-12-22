import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  MECHANIC_TAGS,
  SCALING_GLOSSARY_CATEGORIES,
  SCALING_GLOSSARY_KEYS,
  SUPPORT_DRAWBACK_KINDS,
  SUPPORT_INTENTS,
  type GeneratedDatasetMeta,
  type GeneratedScalingGlossaryDataset,
  type LocalizedText,
  type MechanicTag,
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

const SupportIntentSchema = z.enum(SUPPORT_INTENTS);
const MechanicTagSchema = z.enum(MECHANIC_TAGS);
const DrawbackKindSchema = z.enum(SUPPORT_DRAWBACK_KINDS);
const ScalingGlossaryCategorySchema = z.enum(SCALING_GLOSSARY_CATEGORIES);
const ScalingGlossaryKeySchema = z.enum(SCALING_GLOSSARY_KEYS);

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

export interface LoadedCuratedData {
  readonly supports: CuratedSupportsFile;
  readonly combos: CuratedCombosFile;
  readonly translationsDe: CuratedTranslationsFile;
  readonly scalingGlossary: CuratedScalingGlossaryFile;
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

  const [supportsRaw, combosRaw, translationsDeRaw, scalingGlossaryRaw] =
    await Promise.all([
      readFile(supportsPath, "utf8"),
      readFile(combosPath, "utf8"),
      readFile(translationsDePath, "utf8"),
      readFile(scalingGlossaryPath, "utf8"),
    ]);

  return {
    supports: parseCuratedSupportsYaml(supportsRaw),
    combos: parseCuratedCombosYaml(combosRaw),
    translationsDe: parseCuratedTranslationsYaml(translationsDeRaw),
    scalingGlossary: parseCuratedScalingGlossaryYaml(scalingGlossaryRaw),
  };
}

export function validateCuratedReferences(params: {
  readonly curated: LoadedCuratedData;
  readonly validSkillIds: ReadonlySet<string>;
  readonly validSupportIds: ReadonlySet<string>;
  readonly validNodeIds?: ReadonlySet<number>;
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
