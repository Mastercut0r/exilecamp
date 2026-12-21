import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  MECHANIC_TAGS,
  SUPPORT_DRAWBACK_KINDS,
  SUPPORT_INTENTS,
  type LocalizedText,
  type MechanicTag,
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

export type CuratedSupportOverride = z.infer<typeof CuratedSupportOverrideSchema>;
export type CuratedSupportsFile = z.infer<typeof CuratedSupportsFileSchema>;
export type CuratedSkillComboOverride = z.infer<
  typeof CuratedSkillComboOverrideSchema
>;
export type CuratedCombosFile = z.infer<typeof CuratedCombosFileSchema>;

export interface LoadedCuratedData {
  readonly supports: CuratedSupportsFile;
  readonly combos: CuratedCombosFile;
}

export function parseCuratedSupportsYaml(yamlText: string): CuratedSupportsFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedSupportsFileSchema.parse(raw);
}

export function parseCuratedCombosYaml(yamlText: string): CuratedCombosFile {
  const raw: unknown = parseYaml(yamlText);
  return CuratedCombosFileSchema.parse(raw);
}

export async function loadCuratedData(curatedDir: string): Promise<LoadedCuratedData> {
  const supportsPath = path.join(curatedDir, "supports.yaml");
  const combosPath = path.join(curatedDir, "combos.yaml");

  const [supportsRaw, combosRaw] = await Promise.all([
    readFile(supportsPath, "utf8"),
    readFile(combosPath, "utf8"),
  ]);

  return {
    supports: parseCuratedSupportsYaml(supportsRaw),
    combos: parseCuratedCombosYaml(combosRaw),
  };
}

export function validateCuratedReferences(params: {
  readonly curated: LoadedCuratedData;
  readonly validSkillIds: ReadonlySet<string>;
  readonly validSupportIds: ReadonlySet<string>;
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
): SkillDefinition {
  if (!override) return skill;

  const produces = new Set<MechanicTag>(skill.produces);
  for (const p of override.addProduces ?? []) produces.add(p);
  for (const p of override.removeProduces ?? []) produces.delete(p);

  const consumes = new Set<MechanicTag>(skill.consumes);
  for (const c of override.addConsumes ?? []) consumes.add(c);
  for (const c of override.removeConsumes ?? []) consumes.delete(c);

  const curatedNotes = toLocalizedText(override.curatedNotes) ?? skill.curatedNotes;

  return {
    ...skill,
    produces: sortUnique(produces),
    consumes: sortUnique(consumes),
    ...(curatedNotes ? { curatedNotes } : {}),
    isCurated: true,
  };
}

export function applyCuratedSupportOverride(
  support: SupportDefinition,
  override: CuratedSupportOverride | undefined,
): SupportDefinition {
  if (!override) return support;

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
    intents,
    addsProduces,
    addsConsumes,
    drawbacks,
    ...(feelSummary ? { feelSummary } : {}),
    ...(curatedNotes ? { curatedNotes } : {}),
    isCurated: true,
  };
}
