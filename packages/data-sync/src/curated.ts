import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  FOCUS_TAG_CATALOG,
  MECHANIC_TAGS,
  PASSIVE_TOPICS,
  PROFILE_RULE_APPLICATION_MODES,
  PROFILE_RULE_KINDS,
  PROFILE_RULE_PROVENANCE_SOURCES,
  SCALING_GLOSSARY_CATEGORIES,
  SCALING_GLOSSARY_KEYS,
  SUPPORT_DRAWBACK_KINDS,
  SUPPORT_INTENTS,
  SURVIVAL_PILLARS,
  curatedPassiveKey,
  type CuratedPassive,
  type DescribedSkill,
  type GeneratedDatasetMeta,
  type GeneratedProfileRulesDataset,
  type GeneratedScalingGlossaryDataset,
  type LocalizedText,
  type MechanicTag,
  type PassiveNode,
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

const PassiveTopicSchema = z.enum(PASSIVE_TOPICS);
const TopicGroupSchema = z.array(PassiveTopicSchema).min(1);

const CuratedPassiveSchema = z
  .object({
    nodeId: z.number().int().positive(),
    // Not trimmed: the game calls one notable "Shuriken ".
    name: z.string().regex(/\S/),
    choiceId: z.number().int().positive().optional(),
    lines: z.array(z.string().min(1)),
    keepsRating: z.literal(true).optional(),
    requires: z.array(TopicGroupSchema).min(1).optional(),
    helps: z
      .object({
        skills: TopicGroupSchema.optional(),
        pillars: z.array(z.enum(SURVIVAL_PILLARS)).min(1).optional(),
        goals: z
          .array(z.string().refine((id) => FOCUS_TAG_BY_ID.has(id), "Unknown focus tag"))
          .min(1)
          .optional(),
        general: z.literal(true).optional(),
        spirit: z.enum(["all", "buffs"]).optional(),
        atTimes: z.literal(true).optional(),
      })
      .strict()
      .refine(
        ({ skills, pillars, goals, general, spirit }) =>
          skills || pillars || goals || general || spirit,
        "helps needs skills, pillars, goals, general or spirit. Leave it out if only the player can tell",
      )
      .optional(),
    fitsWhen: LocalizedTextSchema,
    needs: LocalizedTextSchema.optional(),
    drawback: LocalizedTextSchema.optional(),
    sources: z
      .array(
        z
          .string()
          .regex(
            /^(?:https:\/\/\S+|keyword:\S+|skill:\S+)$/,
            "A source is a https link, keyword:<id> or skill:<id>",
          ),
      )
      .min(1)
      .optional(),
  })
  .strict();

export const CuratedPassivesFileSchema = z
  .object({ schemaVersion: z.literal(1), passives: z.array(CuratedPassiveSchema) })
  .strict()
  .superRefine(({ passives }, ctx) => {
    const seen = new Set<string>();
    for (const [index, { nodeId, name, choiceId }] of passives.entries()) {
      const key = curatedPassiveKey({ nodeId, name, ...(choiceId ? { choiceId } : {}) });
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["passives", index],
          message: `Duplicate entry for node ${nodeId} "${name}"${choiceId ? ` (option ${choiceId})` : ""}`,
        });
      }
      seen.add(key);
    }
  });

const CompleteTextSchema = LocalizedTextSchema.required();

export const CuratedGrantedSkillsFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    skills: z.array(
      z
        .object({
          name: CompleteTextSchema,
          description: CompleteTextSchema,
          source: z.string().url().startsWith("https://"),
        })
        .strict(),
    ),
  })
  .strict()
  .refine(({ skills }) => new Set(skills.map(({ name }) => name.en)).size === skills.length, {
    message: "Duplicate skill name",
  });

export type CuratedGrantedSkillsFile = z.infer<typeof CuratedGrantedSkillsFileSchema>;
export type CuratedPassivesFile = z.infer<typeof CuratedPassivesFileSchema>;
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
  readonly passives: CuratedPassivesFile;
  readonly grantedSkills: CuratedGrantedSkillsFile;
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

export function parseCuratedPassivesYaml(yamlText: string): CuratedPassivesFile {
  return CuratedPassivesFileSchema.parse(parseYaml(yamlText));
}

export function parseCuratedGrantedSkillsYaml(yamlText: string): CuratedGrantedSkillsFile {
  return CuratedGrantedSkillsFileSchema.parse(parseYaml(yamlText));
}

/** Sorted, so that the order in the YAML file does not change the generated data. */
export function buildDescribedSkills({ skills }: CuratedGrantedSkillsFile): DescribedSkill[] {
  return skills
    .map(({ name, description }) => ({
      name: name.en,
      localizedName: name,
      localizedDescription: description,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** Reports texts that are no longer needed, e.g. after a patch. */
function findGrantedSkillErrors(
  { skills }: CuratedGrantedSkillsFile,
  nodes: readonly PassiveNode[],
  describedNames: ReadonlySet<string>,
): string[] {
  const lines = new Set(
    nodes.flatMap((node) => [node, ...(node.choices ?? [])]).flatMap(({ stats }) => stats),
  );
  return skills.flatMap(({ name: { en: name } }) => {
    const where = `data/curated/granted-skills.yaml ("${name}")`;
    if (!lines.has(`Grants Skill: ${name}`)) return [`No passive grants the skill in ${where}`];
    return describedNames.has(name) ? [`PoB2 now describes the skill in ${where}`] : [];
  });
}

/** Sorted, so that the order in the YAML file does not change the generated data. */
export function buildCuratedPassives({ passives }: CuratedPassivesFile): CuratedPassive[] {
  return [...passives].sort(
    (a, b) =>
      a.nodeId - b.nodeId ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
      (a.choiceId ?? 0) - (b.choiceId ?? 0),
  ) as CuratedPassive[];
}

/**
 * The suggestions of the main tree list passives by skills and pillars only, so the search must not
 * judge by anything else.
 */
function findMainTreeErrors(
  { lines, keepsRating, helps }: CuratedPassivesFile["passives"][number],
  named: readonly Pick<PassiveNode, "stats">[],
  where: string,
): string[] {
  return [
    ...(keepsRating && helps ? [`keepsRating with helps in ${where}`] : []),
    ...(helps?.goals || helps?.spirit ? [`helps.goals or helps.spirit in ${where}`] : []),
    ...[...new Set(named.flatMap(({ stats }) => stats))]
      .filter((line) => !lines.includes(line))
      .map((line) => `Stat line without explanation in ${where}: "${line}"`),
  ];
}

/** Reports nodes, names and stat lines that no longer exist, e.g. after a patch. */
function findCuratedPassiveErrors(
  { passives }: CuratedPassivesFile,
  nodes: readonly PassiveNode[],
  validKeywordIds: ReadonlySet<string> | undefined,
  validSkillIds: ReadonlySet<string>,
): string[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  return passives.flatMap((entry) => {
    const { nodeId, name, choiceId, lines, sources = [] } = entry;
    const where = `data/curated/passives.yaml (${nodeId} "${name}"${choiceId ? `, option ${choiceId}` : ""})`;
    const node = nodesById.get(nodeId);
    if (!node) return [`Unknown nodeId in ${where}`];
    const isMainTree =
      !node.ascendancyName && (node.kind === "notable" || node.kind === "keystone");
    // Nothing rates other nodes, so their entry would be ignored.
    if (!node.ascendancyNotable && !isMainTree) return [`Not a notable or keystone in ${where}`];
    // A player picks an option, so the entry has to describe that and not the node around it.
    if (choiceId !== undefined && !node.choices?.some(({ id }) => id === choiceId)) {
      return [`Unknown choiceId in ${where}`];
    }
    const options = node.choices?.filter(({ id }) => choiceId === undefined || id === choiceId);
    const texts = options ?? [
      node,
      ...Object.values(node.classVariants ?? {}).map((variant) => ({
        name: variant.name ?? node.name,
        stats: variant.stats ?? node.stats,
      })),
    ];
    const named = texts.filter((text) => text.name === name);
    if (named.length === 0) return [`Unknown name in ${where}`];
    if (lines.length === 0 && named.some(({ stats }) => stats.length > 0)) {
      return [`Missing lines in ${where}`];
    }
    return [
      ...(isMainTree ? findMainTreeErrors(entry, named, where) : []),
      ...lines
        .filter((line) => !named.some(({ stats }) => stats.includes(line)))
        .map((line) => `Unknown stat line in ${where}: "${line}"`),
      ...sources
        .filter((source) => {
          const [kind, id] = source.split(":", 2) as [string, string];
          if (kind === "skill") return !validSkillIds.has(id);
          return kind === "keyword" && validKeywordIds !== undefined && !validKeywordIds.has(id);
        })
        .map((source) => `Unknown source in ${where}: "${source}"`),
    ];
  });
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
  const passivesPath = path.join(curatedDir, "passives.yaml");
  const grantedSkillsPath = path.join(curatedDir, "granted-skills.yaml");

  const [
    supportsRaw,
    combosRaw,
    translationsDeRaw,
    scalingGlossaryRaw,
    profileRulesRaw,
    passivesRaw,
    grantedSkillsRaw,
  ] = await Promise.all([
    readFile(supportsPath, "utf8"),
    readFile(combosPath, "utf8"),
    readFile(translationsDePath, "utf8"),
    readFile(scalingGlossaryPath, "utf8"),
    readFile(profileRulesPath, "utf8"),
    readFile(passivesPath, "utf8"),
    readFile(grantedSkillsPath, "utf8"),
  ]);

  return {
    supports: parseCuratedSupportsYaml(supportsRaw),
    combos: parseCuratedCombosYaml(combosRaw),
    translationsDe: parseCuratedTranslationsYaml(translationsDeRaw),
    scalingGlossary: parseCuratedScalingGlossaryYaml(scalingGlossaryRaw),
    profileRules: parseCuratedProfileRulesYaml(profileRulesRaw),
    passives: parseCuratedPassivesYaml(passivesRaw),
    grantedSkills: parseCuratedGrantedSkillsYaml(grantedSkillsRaw),
  };
}

export function validateCuratedReferences(params: {
  readonly curated: LoadedCuratedData;
  readonly validSkillIds: ReadonlySet<string>;
  readonly validSupportIds: ReadonlySet<string>;
  readonly validNodeIds?: ReadonlySet<number>;
  readonly passiveNodes?: readonly PassiveNode[];
  readonly validNotableVariantNames?: ReadonlySet<string>;
  readonly validAscendancyNames?: ReadonlySet<string>;
  readonly validKeywordIds?: ReadonlySet<string>;
  /** Names of the skills that have a description in the PoB2 data. */
  readonly describedSkillNames?: ReadonlySet<string>;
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

  if (params.passiveNodes) {
    errors.push(
      ...findCuratedPassiveErrors(
        params.curated.passives,
        params.passiveNodes,
        params.validKeywordIds,
        params.validSkillIds,
      ),
      ...findGrantedSkillErrors(
        params.curated.grantedSkills,
        params.passiveNodes,
        params.describedSkillNames ?? new Set(),
      ),
    );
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
