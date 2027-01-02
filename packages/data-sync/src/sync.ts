import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  GENERATED_DATA_SCHEMA_VERSION,
  addBlockedMechanicsFromStat,
  type GeneratedDatasetMeta,
  type GeneratedKeywordsDataset,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type GeneratedTreeDataset,
  type MechanicTag,
  type SecondarySkillDefinition,
  type SkillDefinition,
  type SkillPartConversionElement,
  type SkillPartMechanics,
  type SkillPartPhysicalConversion,
  type SupportDefinition,
  type SupportIntent,
} from "@poe2-planner/domain";
import { classifySkillMechanics, classifySupport } from "./auto-tagger.js";
import {
  GENERIC_STAT_TRANSLATION_SCOPES,
  PASSIVE_STAT_TRANSLATION_SCOPES,
  getPob2SourceFiles,
  getRepoeSourceFiles,
  type SyncConfig,
} from "./config.js";
import {
  applyCuratedSkillOverride,
  applyCuratedSupportOverride,
  buildCuratedPassives,
  buildDescribedSkills,
  buildProfileRulesDataset,
  buildScalingGlossaryDataset,
  loadCuratedData,
  validateCuratedReferences,
  type LoadedCuratedData,
} from "./curated.js";
import {
  loadOptionalRepoeFile,
  loadPob2BinaryFile,
  loadPob2File,
  loadRepoeFile,
} from "./fetcher.js";
import {
  parseGemsLua,
  parseGlobalSkillTypes,
  parseSkillsLua,
  type RawGemEntry,
  type RawSkillEffect,
  type RawSkillStatSet,
} from "./lua-ast.js";
import {
  parseRepoeGemIcons,
  resolveGemIconPath,
  type GemIconLookup,
} from "./parse-repoe-icons.js";
import {
  collectPlannerStatLines,
  parseModCache,
  parseModNames,
} from "./parse-mod-cache.js";
import {
  findAscendancyDataGaps,
  resolveGrantedSkills,
  type AscendancyDataGaps,
} from "./ascendancy-report.js";
import { buildGermanStatTexts } from "./parse-passive-texts.js";
import { buildGermanSkillDescriptions } from "./parse-skill-texts.js";
import { parseRepoeKeywords } from "./parse-repoe-keywords.js";
import {
  cleanSupportDescriptionText,
  cleanSkillDisplayName,
  parseGermanGemNames,
  parseGermanPassiveNames,
  parseGermanSkillNames,
  parseGermanSupportDescriptions,
} from "./parse-repoe-names.js";
import {
  collectCuratedAscendancyNames,
  collectNotableVariantNames,
  collectRequiredPassiveIconPaths,
  localizeAscendancyNode,
  localizeNotableVariants,
  parsePob2TreeJson,
  type RawPob2TreeJson,
} from "./parse-tree.js";
import {
  extractPassiveTreeIcons,
  PASSIVE_ICON_SHEETS,
  parseDdsZstSheet,
  syncPassiveIconFiles,
  type ParsedDdsBc1Sheet,
  type PassiveIconSheetName,
  type SkippedPassiveIcon,
} from "./parse-tree-icons.js";
import {
  buildSkillLevelsDataset,
  serializeSkillLevelsDataset,
} from "./skill-level-tables.js";
import {
  buildStatTranslationCatalog,
  mapScopeToRepoePaths,
  translateSkillCoreEffects,
  type StatTranslationCatalog,
} from "./stat-translator.js";

export interface SyncSummary {
  readonly skillCount: number;
  readonly supportCount: number;
  readonly skillIconCount: number;
  readonly supportIconCount: number;
  readonly skillCoreEffectCount: number;
  readonly secondarySkillCount: number;
  readonly skillLevelTableCount: number;
  readonly curatedSkillCount: number;
  readonly curatedSupportCount: number;
  readonly scalingGlossaryCount: number;
  readonly profileRuleCount: number;
  readonly keywordCount: number;
  readonly supportIntentCounts: Readonly<Record<SupportIntent, number>>;
  readonly unclassifiedSupportCount: number;
  readonly unresolvedGemEffects: readonly string[];
  /** Secondary effects of active gems that no loaded Lua file defines. */
  readonly unresolvedSecondaryEffects: readonly string[];
  readonly treeNodeCount: number;
  readonly connectedMainNotables: number;
  readonly anointOnlyNotables: number;
  readonly keystoneCount: number;
  readonly passiveIconCount: number;
  readonly passiveIconsWritten: number;
  readonly passiveIconsUnchanged: number;
  readonly passiveIconsRemoved: number;
  readonly skippedPassiveIcons: readonly SkippedPassiveIcon[];
  readonly ascendancyDataGaps: AscendancyDataGaps;
  readonly outputFiles: readonly string[];
}

const FREEZE_MULTIPLIER_STAT =
  "active_skill_hit_damage_freeze_multiplier_+%_final";

const PHYSICAL_CONVERSION_STATS: ReadonlyArray<{
  readonly statId: string;
  readonly element: SkillPartConversionElement;
}> = [
  {
    statId: "active_skill_base_physical_damage_%_to_convert_to_cold",
    element: "Cold",
  },
  {
    statId: "active_skill_base_physical_damage_%_to_convert_to_fire",
    element: "Fire",
  },
  {
    statId: "active_skill_base_physical_damage_%_to_convert_to_lightning",
    element: "Lightning",
  },
  {
    statId: "active_skill_base_physical_damage_%_to_convert_to_chaos",
    element: "Chaos",
  },
];

const PART_DOT_STAT_RE =
  /^base_(?:chaos|cold|fire|lightning|physical)_damage_to_deal_per_minute$/;

export function extractSkillPartMechanics(
  statSets: readonly RawSkillStatSet[],
): SkillPartMechanics[] | undefined {
  // Single-part skills already expose 100% of their stats in `skill.stats` and
  // `skill.constantStats`. Only multi-part skills need per-statSet mechanics.
  if (statSets.length <= 1) return undefined;

  return statSets.map((set): SkillPartMechanics => {
    const dealsHitDamage =
      set.baseFlagsHit !== false &&
      !set.stats.includes("base_deal_no_damage") &&
      !set.stats.includes("display_statset_no_hit_damage");

    const dealsDamageOverTime =
      set.stats.some(
        (id) =>
          PART_DOT_STAT_RE.test(id) ||
          id === "base_decay_to_inflict_per_minute",
      )
        ? true
        : undefined;

    const physicalConversion: SkillPartPhysicalConversion[] = [];
    for (const { statId, element } of PHYSICAL_CONVERSION_STATS) {
      const matches = set.constantStats.filter((stat) => stat.id === statId);
      const value = matches[0]?.value;
      if (
        matches.length === 1 &&
        value !== undefined &&
        Number.isFinite(value) &&
        value > 0
      ) {
        physicalConversion.push({ element, percent: value });
      }
    }

    const blocked = new Set<MechanicTag>();
    for (const statId of set.stats) {
      addBlockedMechanicsFromStat(statId, blocked);
    }

    const fixedFreezeMult = set.constantStats.find(
      (stat) => stat.id === FREEZE_MULTIPLIER_STAT,
    );
    const freezeBuildup: "none" | "possible" | undefined =
      fixedFreezeMult && fixedFreezeMult.value <= -100
        ? "none"
        : set.stats.includes(FREEZE_MULTIPLIER_STAT) ||
            (fixedFreezeMult && fixedFreezeMult.value > 0)
          ? "possible"
          : undefined;
    const freezesPrimed = set.stats.includes("has_freeze_cull")
      ? true
      : undefined;

    const produces = new Set<MechanicTag>();
    if (freezeBuildup === "possible" || freezesPrimed) {
      produces.add("Freeze");
    }

    const positiveConstLower = set.constantStats
      .filter((stat) => stat.value > 0)
      .map((stat) => stat.id.toLowerCase());
    const statsLower = set.stats.map((stat) => stat.toLowerCase());

    if (
      statsLower.some(
        (id) =>
          id === "active_skill_chill_effect_+%_final" ||
          id === "always_chill" ||
          id.includes("chill_on_hit"),
      ) ||
      positiveConstLower.some((id) => id.includes("chill_effect_+%"))
    ) {
      produces.add("Chill");
    }
    if (
      statsLower.some(
        (id) =>
          id === "always_ignite" ||
          id === "display_fake_attack_hit_ignite" ||
          id.includes("ignite_on_hit"),
      ) ||
      positiveConstLower.some(
        (id) =>
          id.includes("ignite_chance_+%") ||
          id.includes("ignite_effect_+%") ||
          id.includes("oil_ground_ignite"),
      )
    ) {
      produces.add("Ignite");
    }
    if (
      statsLower.some(
        (id) => id === "always_shock" || id.includes("shock_on_hit"),
      ) ||
      positiveConstLower.some(
        (id) =>
          id.includes("shock_chance_+%") || id.includes("shock_effect_+%"),
      )
    ) {
      produces.add("Shock");
    }
    if (
      statsLower.some(
        (id) =>
          id.includes("inflict_bleeding_on_hit") ||
          id.includes("bleeding_on_hit"),
      ) ||
      positiveConstLower.some(
        (id) =>
          id.includes("chance_to_inflict_bleeding") ||
          id.includes("bleeding_effect_+%") ||
          id.includes("apply_ruptured_bleeding"),
      )
    ) {
      produces.add("Bleed");
    }
    if (
      statsLower.some(
        (id) =>
          id === "display_skill_poisons_without_hit" ||
          id === "global_poison_on_hit" ||
          id.includes("poison_on_hit"),
      ) ||
      positiveConstLower.some(
        (id) =>
          id.includes("chance_to_poison") || id.includes("poison_effect_+%"),
      )
    ) {
      produces.add("Poison");
    }
    if (
      statsLower.includes("crushing_blow") ||
      positiveConstLower.some((id) =>
        id.includes("hit_damage_stun_multiplier_+%"),
      )
    ) {
      produces.add("Stun");
    }
    if (
      statsLower.some(
        (id) => id.includes("armour_break") && !id.includes("cannot_break_armour"),
      ) ||
      positiveConstLower.some((id) => id.includes("armour_break"))
    ) {
      produces.add("ArmourBreak");
    }

    const blockedMechanics = [...blocked].sort();
    // In PoE 2, explicit `never_*` / `cannot_*` overrides inherited scaling
    // stats (e.g. Charged Slash's Readied Spin or Boneshatter's stun multiplier).
    // Only keep an explicit override conflict (e.g. `has_freeze_cull` + `never_freeze`).
    for (const blockedMechanic of blocked) {
      if (blockedMechanic === "Freeze" && freezesPrimed) continue;
      produces.delete(blockedMechanic);
    }
    const sortedProduces = [...produces].sort();

    return {
      ...(set.label ? { label: set.label } : {}),
      dealsHitDamage,
      ...(dealsDamageOverTime ? { dealsDamageOverTime } : {}),
      ...(physicalConversion.length > 0 ? { physicalConversion } : {}),
      ...(blockedMechanics.length > 0 ? { blockedMechanics } : {}),
      ...(sortedProduces.length > 0 ? { produces: sortedProduces } : {}),
      ...(freezeBuildup ? { freezeBuildup } : {}),
      ...(freezesPrimed ? { freezesPrimed } : {}),
    };
  });
}

// Keep only launch patterns with a verified mapping of every part. A repeated
// base_is_projectile on the explosion does not imply a second launch.
export function classifyProjectileLaunch(sets: RawSkillEffect["statSets"]): SkillDefinition["projectileLaunch"] {
  const [base, next, bolts] = sets;
  const fixed = "number_of_projectiles_cannot_be_modified";
  if (!base || !next || !sets.every((set) => set.stats.includes("base_is_projectile")) ||
      base.stats.includes(fixed) || next.stats.includes(fixed)) return;

  if (sets.length === 2 && base.label === "Base" && next.label === "Cold-Infused" &&
      sets.every((set) => set.stats.includes("base_number_of_projectiles")) &&
      next.stats.includes("projectiles_nova")) {
    return { kind: "coldInfusionNova" };
  }
  if (sets.length !== 3 || base.label !== "Projectile" || next.label !== "Explosion" ||
      bolts?.label !== "Firebolts" || !base.stats.includes("active_skill_consumes_a_fire_infusion") ||
      !bolts.stats.includes(fixed)) return;
  const counts = bolts.constantStats.filter((stat) => stat.id === "base_number_of_projectiles");
  const count = counts[0]?.value;
  if (counts.length === 1 && count && Number.isInteger(count) && count > 0) {
    return { kind: "fireInfusionRing", fixedFirebolts: count };
  }
}

function extractSecondarySkills(
  gem: RawGemEntry,
  effectsById: ReadonlyMap<string, RawSkillEffect>,
  germanSkillNames?: ReadonlyMap<string, string>,
): SecondarySkillDefinition[] {
  return gem.additionalGrantedEffectIds.flatMap((id) => {
    const effect = effectsById.get(id);
    if (!effect || effect.support) return [];
    const skillParts = extractSkillPartMechanics(effect.statSets);
    const en = cleanSkillDisplayName(effect.name);
    const de = germanSkillNames?.get(effect.id);
    return [
      {
        effectId: effect.id,
        name: effect.name,
        ...(en ? { localizedName: de ? { en, de } : { en } } : {}),
        skillTypes: effect.skillTypes,
        ...(effect.castTime !== undefined ? { castTime: effect.castTime } : {}),
        constantStats: effect.constantStats,
        stats: effect.stats,
        ...(skillParts ? { skillParts } : {}),
      },
    ];
  });
}

export function buildSkillsAndSupportsDatasets(params: {
  meta: GeneratedDatasetMeta;
  skillTypes: readonly string[];
  gems: readonly RawGemEntry[];
  effectsById: ReadonlyMap<string, RawSkillEffect>;
  gemIcons?: GemIconLookup;
  germanGemNames?: ReadonlyMap<string, string>;
  germanSkillNames?: ReadonlyMap<string, string>;
  germanSupportDescriptions?: ReadonlyMap<string, string>;
  statCatalog?: StatTranslationCatalog;
  curated?: LoadedCuratedData;
}): {
  skillsDataset: GeneratedSkillsDataset;
  supportsDataset: GeneratedSupportsDataset;
  unresolvedGemEffects: string[];
  unresolvedSecondaryEffects: string[];
} {
  let skills: SkillDefinition[] = [];
  let supports: SupportDefinition[] = [];
  const unresolvedGemEffects: string[] = [];
  const unresolvedSecondaryEffects: string[] = [];

  for (const gem of params.gems) {
    const de = params.germanGemNames?.get(gem.gemId);
    const effect = params.effectsById.get(gem.grantedEffectId);
    if (!effect) {
      unresolvedGemEffects.push(`${gem.name} (${gem.grantedEffectId})`);
    }

    if (gem.isSupport || effect?.support) {
      const manaMultiplier = effect?.manaMultiplier ?? 0;
      const addSkillTypes = effect?.addSkillTypes ?? [];
      const description = effect?.description ?? "";
      const constantStats = effect?.constantStats ?? [];
      const stats = effect?.stats ?? [];

      const autoTagged = classifySupport({
        manaMultiplier,
        addSkillTypes,
        tags: gem.tags,
        description,
        constantStats,
        stats,
      });

      const iconPath = resolveGemIconPath(params.gemIcons, gem);
      const enDescription = cleanSupportDescriptionText(description);
      const deDescription = params.germanSupportDescriptions?.get(gem.gemId);
      const localizedDescription = enDescription
        ? (deDescription
            ? { en: enDescription, de: deDescription }
            : { en: enDescription })
        : undefined;

      supports.push({
        id: gem.variantId,
        name: gem.name,
        localizedName: de ? { en: gem.name, de } : { en: gem.name },
        gemId: gem.gemId,
        grantedEffectId: gem.grantedEffectId,
        ...(iconPath ? { iconPath } : {}),
        gemFamily: gem.gemFamily ?? effect?.gemFamily ?? gem.name,
        tier: gem.tier,
        isLineage: effect?.isLineage ?? false,
        reqStr: gem.reqStr,
        reqDex: gem.reqDex,
        reqInt: gem.reqInt,
        tags: gem.tags,
        tagString: gem.tagString,
        description,
        ...(localizedDescription ? { localizedDescription } : {}),
        manaMultiplier,
        requireSkillTypes: effect?.requireSkillTypes ?? [],
        excludeSkillTypes: effect?.excludeSkillTypes ?? [],
        addSkillTypes,
        ignoreMinionTypes: effect?.ignoreMinionTypes ?? false,
        constantStats,
        stats,
        intents: autoTagged.intents,
        effects: autoTagged.effects,
        drawbacks: autoTagged.drawbacks,
        addsProduces: autoTagged.addsProduces,
        addsConsumes: autoTagged.addsConsumes,
        ...(autoTagged.triggerMechanics.length > 0
          ? { triggerMechanics: autoTagged.triggerMechanics }
          : {}),
        isCurated: false,
      });
    } else if (gem.isActive) {
      const skillTypes = effect?.skillTypes ?? [];
      const description = effect?.description ?? "";
      const constantStats = effect?.constantStats ?? [];
      const stats = effect?.stats ?? [];

      const mechanics = classifySkillMechanics({
        skillTypes,
        description,
        constantStats,
        stats,
      });

      const iconPath = resolveGemIconPath(params.gemIcons, gem);

      const metaSupportEffect = gem.additionalGrantedEffectIds
        .map((id) => params.effectsById.get(id))
        .find((candidate): candidate is RawSkillEffect => Boolean(candidate?.support));

      const translatedEffects =
        params.statCatalog && effect
          ? translateSkillCoreEffects({
              statSets: effect.statSets,
              qualityStats: effect.qualityStats,
              catalog: params.statCatalog,
            })
          : undefined;

      const projectileLaunch = classifyProjectileLaunch(effect?.statSets ?? []);
      const skillParts = extractSkillPartMechanics(effect?.statSets ?? []);
      const secondarySkills = extractSecondarySkills(
        gem,
        params.effectsById,
        params.germanSkillNames,
      );
      unresolvedSecondaryEffects.push(
        ...gem.additionalGrantedEffectIds.filter(
          (id) => !params.effectsById.has(id),
        ),
      );
      const timedChaosDoT = effect?.statSets.some((set) =>
        set.stats.includes("base_chaos_damage_to_deal_per_minute") &&
        set.stats.includes("base_decay_to_inflict_per_minute") &&
        set.constantStats.some(({ id, value }) => id === "base_skill_effect_duration" && value > 0),
      );
      skills.push({
        id: gem.variantId,
        name: gem.name,
        localizedName: de ? { en: gem.name, de } : { en: gem.name },
        gemId: gem.gemId,
        grantedEffectId: gem.grantedEffectId,
        ...(iconPath ? { iconPath } : {}),
        gemType: gem.gemType,
        tier: gem.tier,
        reqStr: gem.reqStr,
        reqDex: gem.reqDex,
        reqInt: gem.reqInt,
        weaponRequirements: gem.weaponRequirements,
        tags: gem.tags,
        tagString: gem.tagString,
        skillTypes,
        description,
        ...(effect?.castTime !== undefined ? { castTime: effect.castTime } : {}),
        ...(effect?.baseManaCost !== undefined
          ? { baseManaCost: effect.baseManaCost }
          : {}),
        ...(effect?.spiritReservation !== undefined
          ? { spiritReservation: effect.spiritReservation }
          : {}),
        constantStats,
        stats,
        ...(skillParts ? { skillParts } : {}),
        ...(secondarySkills.length > 0 ? { secondarySkills } : {}),
        ...(projectileLaunch ? { projectileLaunch } : {}),
        ...(timedChaosDoT ? { timedChaosDoT: true } : {}),
        ...(translatedEffects && translatedEffects.coreEffects.length > 0
          ? { coreEffects: translatedEffects.coreEffects }
          : {}),
        ...(translatedEffects && translatedEffects.qualityEffects.length > 0
          ? { qualityEffects: translatedEffects.qualityEffects }
          : {}),
        produces: mechanics.produces,
        consumes: mechanics.consumes,
        ...(metaSupportEffect
          ? {
              metaSocketRules: {
                supportEffectId: metaSupportEffect.id,
                requireSkillTypes: metaSupportEffect.requireSkillTypes,
                excludeSkillTypes: metaSupportEffect.excludeSkillTypes,
                addSkillTypes: metaSupportEffect.addSkillTypes,
              },
            }
          : {}),
        isCurated: false,
      });
    }
  }

  skills.sort((a, b) => a.id.localeCompare(b.id));
  supports.sort((a, b) => a.id.localeCompare(b.id));
  unresolvedGemEffects.sort();
  unresolvedSecondaryEffects.sort();

  const seenSkillIds = new Set<string>();
  for (const s of skills) {
    if (seenSkillIds.has(s.id)) {
      throw new Error(`Duplicate skill id detected: "${s.id}"`);
    }
    seenSkillIds.add(s.id);
  }
  const seenSupportIds = new Set<string>();
  for (const s of supports) {
    if (seenSupportIds.has(s.id)) {
      throw new Error(`Duplicate support id detected: "${s.id}"`);
    }
    seenSupportIds.add(s.id);
  }

  if (params.curated) {
    validateCuratedReferences({
      curated: params.curated,
      validSkillIds: seenSkillIds,
      validSupportIds: seenSupportIds,
    });

    skills = skills.map((skill) =>
      applyCuratedSkillOverride(
        skill,
        params.curated?.combos.skills[skill.id],
        params.curated?.translationsDe.skills[skill.id],
      ),
    );
    supports = supports.map((support) =>
      applyCuratedSupportOverride(
        support,
        params.curated?.supports.supports[support.id],
        params.curated?.translationsDe.supports[support.id],
      ),
    );
  }

  return {
    skillsDataset: {
      meta: params.meta,
      skillTypes: params.skillTypes,
      skills,
      ...(params.curated
        ? { describedSkills: buildDescribedSkills(params.curated.grantedSkills) }
        : {}),
    },
    supportsDataset: {
      meta: params.meta,
      supports,
    },
    unresolvedGemEffects,
    unresolvedSecondaryEffects,
  };
}

export async function runValidateCurated(config: SyncConfig): Promise<{
  readonly curatedSkillCount: number;
  readonly curatedSupportCount: number;
  readonly germanNameCount: number;
  readonly scalingGlossaryCount: number;
  readonly profileRuleCount: number;
  readonly passiveCount: number;
}> {
  const curated = await loadCuratedData(config.curatedDir);
  const [skillsRaw, supportsRaw, treeRaw, keywordsRaw] = await Promise.all([
    readFile(path.join(config.outputDir, "skills.json"), "utf8"),
    readFile(path.join(config.outputDir, "supports.json"), "utf8"),
    readFile(path.join(config.outputDir, "tree.json"), "utf8"),
    readFile(path.join(config.outputDir, "keywords.json"), "utf8"),
  ]);

  const skillsDataset = JSON.parse(skillsRaw) as GeneratedSkillsDataset;
  const supportsDataset = JSON.parse(supportsRaw) as GeneratedSupportsDataset;
  const treeDataset = JSON.parse(treeRaw) as GeneratedTreeDataset;
  const keywordsDataset = JSON.parse(keywordsRaw) as GeneratedKeywordsDataset;

  validateCuratedReferences({
    curated,
    validSkillIds: new Set(skillsDataset.skills.map((s) => s.id)),
    describedSkillNames: new Set(
      skillsDataset.skills.filter((s) => s.description).map((s) => s.name),
    ),
    validSupportIds: new Set(supportsDataset.supports.map((s) => s.id)),
    validNodeIds: new Set(treeDataset.nodes.map((n) => n.id)),
    passiveNodes: treeDataset.nodes,
    validNotableVariantNames: collectNotableVariantNames(treeDataset.nodes),
    validAscendancyNames: collectCuratedAscendancyNames(treeDataset.nodes),
    validKeywordIds: new Set(keywordsDataset.entries.map((e) => e.id)),
  });

  return {
    curatedSkillCount: Object.keys(curated.combos.skills).length,
    curatedSupportCount: Object.keys(curated.supports.supports).length,
    germanNameCount:
      Object.keys(curated.translationsDe.skills).length +
      Object.keys(curated.translationsDe.supports).length +
      Object.keys(curated.translationsDe.nodes).length +
      Object.keys(curated.translationsDe.notableVariants).length +
      Object.keys(curated.translationsDe.ascendancyNames).length,
    scalingGlossaryCount: Object.keys(curated.scalingGlossary.entries).length,
    profileRuleCount: Object.keys(curated.profileRules.rules).length,
    passiveCount: curated.passives.passives.length,
  };
}

export async function runDataSync(config: SyncConfig): Promise<SyncSummary> {
  const sourceFiles = getPob2SourceFiles(config.treeVersion);
  const loaded = new Map<string, string>();

  for (const file of sourceFiles) {
    loaded.set(file, await loadPob2File(config, file));
  }

  const repoeFiles = getRepoeSourceFiles();
  const loadedRepoe = new Map<string, string>();

  for (const file of repoeFiles) {
    loadedRepoe.set(file, await loadRepoeFile(config, file));
  }

  const gemIcons = parseRepoeGemIcons(
    loadedRepoe.get("data/skill_gems.json")!,
    loadedRepoe.get("data/base_items.json"),
  );

  const meta: GeneratedDatasetMeta = {
    schemaVersion: GENERATED_DATA_SCHEMA_VERSION,
    sourceRepo: config.sourceRepo,
    sourceRef: config.sourceRef,
    treeVersion: config.treeVersion,
  };

  const skillTypes = parseGlobalSkillTypes(loaded.get("src/Data/Global.lua")!);
  const gems = parseGemsLua(loaded.get("src/Data/Gems.lua")!);

  const effectsById = new Map<string, RawSkillEffect>();
  const skillLuaFiles = [
    "src/Data/Skills/act_str.lua",
    "src/Data/Skills/act_dex.lua",
    "src/Data/Skills/act_int.lua",
    "src/Data/Skills/sup_str.lua",
    "src/Data/Skills/sup_dex.lua",
    "src/Data/Skills/sup_int.lua",
    "src/Data/Skills/other.lua",
  ];

  for (const file of skillLuaFiles) {
    const parsed = parseSkillsLua(loaded.get(file)!);
    for (const [id, effect] of parsed) {
      effectsById.set(id, effect);
    }
  }

  // Load generic + referenced skill-specific RePoE stat translations (EN & DE)
  const scopeRawFiles = new Map<string, { en?: string; de?: string }>();
  for (const scope of GENERIC_STAT_TRANSLATION_SCOPES) {
    const paths = mapScopeToRepoePaths(scope);
    scopeRawFiles.set(scope, {
      en: loadedRepoe.get(paths.en),
      de: loadedRepoe.get(paths.de),
    });
  }

  const specificScopesSet = new Set<string>();
  for (const gem of gems) {
    if (!gem.isActive || gem.isSupport) continue;
    const effect = effectsById.get(gem.grantedEffectId);
    if (!effect || effect.support) continue;
    for (const statSet of effect.statSets) {
      const scope = statSet.statDescriptionScope;
      if (scope && !scopeRawFiles.has(scope)) {
        specificScopesSet.add(scope);
      }
    }
  }

  const specificScopes = [...specificScopesSet].sort();
  const CONCURRENCY = 24;
  for (let i = 0; i < specificScopes.length; i += CONCURRENCY) {
    const batch = specificScopes.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (scope) => {
        const paths = mapScopeToRepoePaths(scope);
        const [en, de] = await Promise.all([
          loadOptionalRepoeFile(config, paths.en),
          loadOptionalRepoeFile(config, paths.de),
        ]);
        if (en || de) {
          scopeRawFiles.set(scope, { en, de });
        }
      }),
    );
  }

  const statCatalog = buildStatTranslationCatalog({
    handlersJson: loadedRepoe.get("data/stat_value_handlers.json")!,
    scopeRawFiles,
  });

  const curated = await loadCuratedData(config.curatedDir);

  const {
    skillsDataset,
    supportsDataset,
    unresolvedGemEffects,
    unresolvedSecondaryEffects,
  } = buildSkillsAndSupportsDatasets({
    meta,
    skillTypes,
    gems,
    effectsById,
    gemIcons,
    germanGemNames: parseGermanGemNames(
      loadedRepoe.get("data/German/skill_gems.json")!,
      gems,
    ),
    germanSkillNames: parseGermanSkillNames(
      loadedRepoe.get("data/German/skills.json")!,
    ),
    germanSupportDescriptions: parseGermanSupportDescriptions(
      loadedRepoe.get("data/German/skill_gems.json")!,
      gems,
    ),
    statCatalog,
    curated,
  });

  const germanDescriptions = buildGermanSkillDescriptions(
    skillsDataset.skills,
    loadedRepoe.get("data/skills.json")!,
    loadedRepoe.get("data/German/skills.json")!,
  );

  const skillLevelsDataset = buildSkillLevelsDataset(
    meta,
    skillsDataset.skills,
    effectsById,
  );

  const rawTreeJsonText = loaded.get(`src/TreeData/${config.treeVersion}/tree.json`)!;
  const rawTree = JSON.parse(rawTreeJsonText) as RawPob2TreeJson;
  const requiredIconPaths = collectRequiredPassiveIconPaths(rawTree);

  const loadedSheets = new Map<PassiveIconSheetName, ParsedDdsBc1Sheet>();
  await Promise.all(
    PASSIVE_ICON_SHEETS.map(async (sheetName) => {
      const compressed = await loadPob2BinaryFile(
        config,
        `src/TreeData/${config.treeVersion}/${sheetName}`,
      );
      loadedSheets.set(sheetName, parseDdsZstSheet(compressed, sheetName));
    }),
  );

  const extractedIcons = extractPassiveTreeIcons({
    requiredIconPaths,
    ddsCoords: rawTree.ddsCoords ?? {},
    sheets: loadedSheets,
  });

  const iconFileSync = await syncPassiveIconFiles(
    config.passiveIconsDir,
    extractedIcons.rgbaByFileName,
  );

  const parsedTree: GeneratedTreeDataset = parsePob2TreeJson(
    rawTreeJsonText,
    meta,
    extractedIcons.iconFileByRawPath,
  );

  const keywordsDataset: GeneratedKeywordsDataset = parseRepoeKeywords(
    loadedRepoe.get("data/keywords.json")!,
    {
      meta,
      sourceRepo: config.repoeRepo,
      sourceRef: config.repoeRef,
      germanKeywordsJson: loadedRepoe.get("data/German/keywords.json"),
    },
  );

  validateCuratedReferences({
    curated,
    validSkillIds: new Set(skillsDataset.skills.map((s) => s.id)),
    describedSkillNames: new Set(
      skillsDataset.skills.filter((s) => s.description).map((s) => s.name),
    ),
    validSupportIds: new Set(supportsDataset.supports.map((s) => s.id)),
    validNodeIds: new Set(parsedTree.nodes.map((n) => n.id)),
    passiveNodes: parsedTree.nodes,
    validNotableVariantNames: collectNotableVariantNames(parsedTree.nodes),
    validAscendancyNames: collectCuratedAscendancyNames(parsedTree.nodes),
    validKeywordIds: new Set(keywordsDataset.entries.map((e) => e.id)),
  });

  const passiveNames = parseGermanPassiveNames(
    loadedRepoe.get("data/German/passive_skill_trees/Default.json")!,
  );
  for (const [id, name] of Object.entries(curated.translationsDe.nodes)) {
    passiveNames.set(Number(id), name);
  }
  const treeDataset: GeneratedTreeDataset = {
    ...parsedTree,
    nodes: parsedTree.nodes.map((rawNode) => {
      if (rawNode.kind === "ascendancy") {
        return localizeAscendancyNode(
          rawNode,
          passiveNames,
          curated.translationsDe.ascendancyNames,
        );
      }
      const node = localizeNotableVariants(
        rawNode,
        curated.translationsDe.notableVariants,
      );
      const de = curated.translationsDe.nodes[String(node.id)] ??
        (node.kind === "notable" ? passiveNames.get(node.id) : undefined);
      return de ? { ...node, localizedName: { en: node.name, de } } : node;
    }),
    statEffects: parseModCache(
      loaded.get("src/Data/ModCache.lua")!,
      collectPlannerStatLines(parsedTree.nodes),
      parseModNames(loaded.get("src/Data/Global.lua")!),
    ),
    grantedSkills: resolveGrantedSkills(
      parsedTree.nodes,
      skillsDataset.skills,
    ),
    germanStatTexts: buildGermanStatTexts(
      parsedTree.nodes,
      loadedRepoe.get("data/stat_value_handlers.json")!,
      PASSIVE_STAT_TRANSLATION_SCOPES.map((scope) => ({
        enJson: loadedRepoe.get(`data/stat_translations/${scope}.json`)!,
        deJson: loadedRepoe.get(`data/German/stat_translations/${scope}.json`)!,
      })),
    ),
    curatedPassives: buildCuratedPassives(curated.passives),
  };

  const scalingGlossaryDataset = buildScalingGlossaryDataset(
    meta,
    curated.scalingGlossary,
  );

  const profileRulesDataset = buildProfileRulesDataset(
    meta,
    curated.profileRules,
  );

  await mkdir(config.outputDir, { recursive: true });

  const skillsPath = path.join(config.outputDir, "skills.json");
  const skillLevelsPath = path.join(config.outputDir, "skill-levels.json");
  const supportsPath = path.join(config.outputDir, "supports.json");
  const treePath = path.join(config.outputDir, "tree.json");
  const scalingGlossaryPath = path.join(
    config.outputDir,
    "scaling-glossary.json",
  );
  const profileRulesPath = path.join(config.outputDir, "profile-rules.json");
  const keywordsPath = path.join(config.outputDir, "keywords.json");

  await Promise.all([
    writeFile(
      skillsPath,
      `${JSON.stringify({ ...skillsDataset, germanDescriptions }, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      skillLevelsPath,
      serializeSkillLevelsDataset(skillLevelsDataset),
      "utf8",
    ),
    writeFile(
      supportsPath,
      `${JSON.stringify(supportsDataset, null, 2)}\n`,
      "utf8",
    ),
    // Compact JSON for tree.json (5,443 nodes) to keep client bundle small
    writeFile(treePath, `${JSON.stringify(treeDataset)}\n`, "utf8"),
    writeFile(
      scalingGlossaryPath,
      `${JSON.stringify(scalingGlossaryDataset, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      profileRulesPath,
      `${JSON.stringify(profileRulesDataset, null, 2)}\n`,
      "utf8",
    ),
    writeFile(
      keywordsPath,
      `${JSON.stringify(keywordsDataset, null, 2)}\n`,
      "utf8",
    ),
  ]);

  const supportIntentCounts: Record<SupportIntent, number> = {
    damage: 0,
    clearAoe: 0,
    controlSynergy: 0,
    utilityDefense: 0,
  };
  let unclassifiedSupportCount = 0;
  for (const sup of supportsDataset.supports) {
    if (sup.intents.length === 0) {
      unclassifiedSupportCount += 1;
    }
    for (const intent of sup.intents) {
      supportIntentCounts[intent] += 1;
    }
  }

  const connectedMainNotables = treeDataset.nodes.filter(
    (n) => n.kind === "notable" && !n.anointOnly,
  ).length;
  const anointOnlyNotables = treeDataset.nodes.filter(
    (n) => n.anointOnly === true,
  ).length;
  const keystoneCount = treeDataset.nodes.filter(
    (n) => n.kind === "keystone",
  ).length;

  return {
    skillCount: skillsDataset.skills.length,
    supportCount: supportsDataset.supports.length,
    skillIconCount: skillsDataset.skills.filter((s) => Boolean(s.iconPath))
      .length,
    supportIconCount: supportsDataset.supports.filter((s) => Boolean(s.iconPath))
      .length,
    skillCoreEffectCount: skillsDataset.skills.filter(
      (s) => (s.coreEffects?.length ?? 0) > 0,
    ).length,
    secondarySkillCount: skillsDataset.skills.reduce(
      (sum, skill) => sum + (skill.secondarySkills?.length ?? 0),
      0,
    ),
    skillLevelTableCount: skillLevelsDataset.tables.length,
    curatedSkillCount: skillsDataset.skills.filter((s) => s.isCurated).length,
    curatedSupportCount: supportsDataset.supports.filter((s) => s.isCurated)
      .length,
    scalingGlossaryCount: scalingGlossaryDataset.entries.length,
    profileRuleCount: profileRulesDataset.rules.length,
    keywordCount: keywordsDataset.entries.length,
    supportIntentCounts,
    unclassifiedSupportCount,
    unresolvedGemEffects,
    unresolvedSecondaryEffects,
    treeNodeCount: treeDataset.nodes.length,
    connectedMainNotables,
    anointOnlyNotables,
    keystoneCount,
    passiveIconCount: iconFileSync.totalCount,
    passiveIconsWritten: iconFileSync.writtenCount,
    passiveIconsUnchanged: iconFileSync.unchangedCount,
    passiveIconsRemoved: iconFileSync.removedCount,
    skippedPassiveIcons: extractedIcons.skipped,
    ascendancyDataGaps: findAscendancyDataGaps(treeDataset),
    outputFiles: [
      skillsPath,
      skillLevelsPath,
      supportsPath,
      treePath,
      scalingGlossaryPath,
      profileRulesPath,
      keywordsPath,
    ],
  };
}
