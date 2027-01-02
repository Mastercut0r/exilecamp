import {
  getActiveSupportVariant,
  type BuildPlan,
  type BuildSkillSlot,
} from "./build-plan.js";
import {
  collectChargeGains,
  getGainedMechanics,
  NO_CHARGE_CHANGES,
  type ChargeGains,
} from "./charge-gains.js";
import {
  describeSourceMechanicConsumption,
  mergeConsumerExplanations,
} from "./combo-descriptions.js";
import { buildGapSuggestions } from "./combo-suggestions.js";
import type {
  ComboCatalog,
  ComboConsumerExplanation,
  ComboConsumerReference,
  ComboGap,
  ComboLink,
  ComboMechanicSource,
  ComboPassiveLink,
  ComboSlotReference,
  ComboSuggestionOptions,
  MacroComboAnalysis,
  ResolvedBuildSlotMechanics,
  SlotMechanicEntry,
  UnconsumedComboMechanic,
} from "./combo-types.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { getMechanicTaxonomy } from "./mechanic-taxonomy.js";
import { collectAllocatedResources } from "./profile-resources.js";

export * from "./combo-types.js";
export {
  describeSkillMechanicConsumption,
  describeSupportMechanicConsumption,
  describeSupportMechanicProduction,
  formatWeaponRequirementSummary,
} from "./combo-descriptions.js";
export {
  rankCompatibleSlotsForSupportFamily,
  suggestProducerSkillsForMechanics,
  suggestProducerSupportFamiliesForMechanics,
  suggestProducerSupportsForMechanics,
} from "./combo-suggestions.js";

function addMechanicSource(
  map: Map<MechanicTag, ComboMechanicSource[]>,
  mechanic: MechanicTag,
  source: ComboMechanicSource,
): void {
  const existing = map.get(mechanic);
  if (existing) {
    existing.push(source);
  } else {
    map.set(mechanic, [source]);
  }
}

function toSortedSlotMechanicEntries(
  map: Map<MechanicTag, ComboMechanicSource[]>,
): readonly SlotMechanicEntry[] {
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([mechanic, sources]) => ({ mechanic, sources }));
}

function indexById<T extends { readonly id: string }>(
  items: readonly T[],
): ReadonlyMap<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

/**
 * Resolves the effective produced and consumed mechanics for a single build skill
 * slot by combining the active skill with its currently active support variant
 * (`addsProduces` and `addsConsumes`).
 *
 * `produces` contains what you really gain with `chargeGains`, unlike the gems themselves.
 *
 * Returns `undefined` when the slot has no `skillId` or the skill is missing
 * from `skillsById`.
 */
export function resolveSlotMechanics(
  slot: BuildSkillSlot,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): ResolvedBuildSlotMechanics | undefined {
  if (!slot.skillId) {
    return undefined;
  }

  const skill = skillsById.get(slot.skillId);
  if (!skill) {
    return undefined;
  }

  const activeVariant = getActiveSupportVariant(slot);
  const activeSupports: SupportDefinition[] = [];
  const seenSupportIds = new Set<string>();
  const activeSocketedSkills: SkillDefinition[] = [];
  const seenSocketedSkillIds = new Set<string>();

  if (activeVariant) {
    for (const supportId of activeVariant.supportIds) {
      if (seenSupportIds.has(supportId)) {
        continue;
      }
      seenSupportIds.add(supportId);
      const support = supportsById.get(supportId);
      if (support) {
        activeSupports.push(support);
      }
    }

    for (const socketedSkillId of activeVariant.socketedSkillIds ?? []) {
      if (
        seenSocketedSkillIds.has(socketedSkillId) ||
        socketedSkillId === skill.id
      ) {
        continue;
      }
      seenSocketedSkillIds.add(socketedSkillId);
      const socketedSkill = skillsById.get(socketedSkillId);
      if (socketedSkill) {
        activeSocketedSkills.push(socketedSkill);
      }
    }
  }

  const producesMap = new Map<MechanicTag, ComboMechanicSource[]>();
  const consumesMap = new Map<MechanicTag, ComboMechanicSource[]>();

  const skillSource: ComboMechanicSource = { kind: "skill", skillId: skill.id };
  for (const mechanic of getGainedMechanics(skill.produces, chargeGains)) {
    addMechanicSource(producesMap, mechanic, skillSource);
  }
  for (const mechanic of skill.consumes) {
    addMechanicSource(consumesMap, mechanic, skillSource);
  }

  for (const socketedSkill of activeSocketedSkills) {
    const socketedSource: ComboMechanicSource = {
      kind: "socketedSkill",
      skillId: socketedSkill.id,
    };
    for (const mechanic of getGainedMechanics(socketedSkill.produces, chargeGains)) {
      addMechanicSource(producesMap, mechanic, socketedSource);
    }
    for (const mechanic of socketedSkill.consumes) {
      addMechanicSource(consumesMap, mechanic, socketedSource);
    }
  }

  for (const support of activeSupports) {
    const supportSource: ComboMechanicSource = {
      kind: "support",
      supportId: support.id,
    };
    for (const mechanic of getGainedMechanics(support.addsProduces, chargeGains)) {
      addMechanicSource(producesMap, mechanic, supportSource);
    }
    for (const mechanic of support.addsConsumes) {
      addMechanicSource(consumesMap, mechanic, supportSource);
    }
  }

  return {
    slotId: slot.id,
    role: slot.role,
    skillId: skill.id,
    skill,
    ...(activeVariant ? { activeVariantId: activeVariant.id } : {}),
    activeSupports,
    activeSocketedSkills,
    produces: toSortedSlotMechanicEntries(producesMap),
    consumes: toSortedSlotMechanicEntries(consumesMap),
  };
}

function resolveBuildSlots(
  skillSlots: readonly BuildSkillSlot[],
  catalog: ComboCatalog,
  chargeGains: ChargeGains,
): {
  readonly resolvedSlots: readonly ResolvedBuildSlotMechanics[];
  readonly unresolvedSlotIds: readonly string[];
} {
  const skillsById = indexById(catalog.skills);
  const supportsById = indexById(catalog.supports);

  const resolvedSlots: ResolvedBuildSlotMechanics[] = [];
  const unresolvedSlotIds: string[] = [];

  for (const slot of skillSlots) {
    const resolved = resolveSlotMechanics(slot, skillsById, supportsById, chargeGains);
    if (resolved) {
      resolvedSlots.push(resolved);
    } else {
      unresolvedSlotIds.push(slot.id);
    }
  }

  return { resolvedSlots, unresolvedSlotIds };
}

/**
 * Groups the needs that no skill or support in the build covers. Effects that serve a source
 * equally well form one need. A source that insists on one of them keeps its own (#374).
 */
function collectOpenNeeds(
  slots: readonly ResolvedBuildSlotMechanics[],
  isProduced: (mechanic: MechanicTag) => boolean,
): readonly Pick<ComboGap, "id" | "mechanics" | "consumers">[] {
  const needs = new Map<
    string,
    { readonly mechanics: readonly MechanicTag[]; readonly consumers: ComboConsumerReference[] }
  >();

  for (const slot of slots) {
    const usesById = new Map<
      string,
      {
        readonly mechanics: readonly MechanicTag[];
        readonly sources: Set<ComboMechanicSource>;
        readonly explanations: ComboConsumerExplanation[];
      }
    >();
    for (const { mechanic, sources } of slot.consumes) {
      for (const source of sources) {
        const explanation = describeSourceMechanicConsumption(slot, mechanic, source);
        const mechanics = [mechanic, ...(explanation.alternatives ?? [])].sort((a, b) =>
          a.localeCompare(b, "en"),
        );
        if (mechanics.some(isProduced)) continue;
        const id = mechanics.join("-");
        const use = usesById.get(id) ?? { mechanics, sources: new Set(), explanations: [] };
        use.sources.add(source);
        use.explanations.push(explanation);
        usesById.set(id, use);
      }
    }
    for (const [id, { mechanics, sources, explanations }] of usesById) {
      const need = needs.get(id) ?? { mechanics, consumers: [] };
      need.consumers.push({
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: [...sources],
        ...mergeConsumerExplanations(explanations),
      });
      needs.set(id, need);
    }
  }

  return [...needs]
    .map(([id, need]) => ({ id, ...need }))
    .sort((a, b) => a.id.localeCompare(b.id, "en"));
}

/**
 * Analyzes a `BuildPlan`'s skill slots (including active support variants) to:
 * 1. Identify all fulfilled `Producer -> Consumer` links (including self-links
 *    marked with `isSelfLink: true`),
 * 2. Cover remaining needs with allocated passives whose trigger the build sets off
 *    (`collectAllocatedResources`, needs `catalog.passives`),
 * 3. Detect open gaps (one per need, see `collectOpenNeeds`) along with profile-prioritized
 *    producer skill suggestions and RPN-compatible support suggestions,
 * 4. Surface unconsumed produced mechanics for incremental / opener-first flows.
 */
export function analyzeMacroCombos(
  plan: Pick<BuildPlan, "focusTags" | "skillSlots"> & {
    readonly meta?: Pick<BuildPlan["meta"], "importedNodeIds"> | undefined;
  },
  catalog: ComboCatalog,
  options: ComboSuggestionOptions = {},
): MacroComboAnalysis {
  const allocated = new Set(plan.meta?.importedNodeIds);
  const ownedPassives = (catalog.passives ?? []).filter(({ id }) => allocated.has(id));
  const chargeGains = collectChargeGains(ownedPassives);
  const { resolvedSlots, unresolvedSlotIds } = resolveBuildSlots(
    plan.skillSlots,
    catalog,
    chargeGains,
  );

  const producersByMechanic = new Map<MechanicTag, ComboSlotReference[]>();
  const consumersByMechanic = new Map<MechanicTag, ComboConsumerReference[]>();

  for (const slot of resolvedSlots) {
    for (const entry of slot.produces) {
      const ref: ComboSlotReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
      };
      const list = producersByMechanic.get(entry.mechanic);
      if (list) {
        list.push(ref);
      } else {
        producersByMechanic.set(entry.mechanic, [ref]);
      }
    }

    for (const entry of slot.consumes) {
      const ref: ComboConsumerReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
        ...mergeConsumerExplanations(
          entry.sources.map((source) =>
            describeSourceMechanicConsumption(slot, entry.mechanic, source),
          ),
        ),
      };
      const list = consumersByMechanic.get(entry.mechanic);
      if (list) {
        list.push(ref);
      } else {
        consumersByMechanic.set(entry.mechanic, [ref]);
      }
    }
  }

  const links: ComboLink[] = [];
  const passiveLinks: ComboPassiveLink[] = [];
  const synergies = new Set<MechanicTag>();
  const unconsumedMechanics: UnconsumedComboMechanic[] = [];
  const activeEffects: UnconsumedComboMechanic[] = [];
  const unusedResources: UnconsumedComboMechanic[] = [];

  const consumedMechanics = [...consumersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const slotMechanics = [...producersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const treeResources = collectAllocatedResources(
    ownedPassives,
    [...allocated],
    resolvedSlots,
    chargeGains,
  );

  const openNeeds = collectOpenNeeds(resolvedSlots, (mechanic) =>
    producersByMechanic.has(mechanic),
  ).filter(({ id, mechanics, consumers }) => {
    const mechanic = mechanics.find((candidate) => treeResources.has(candidate));
    const passive = mechanic && treeResources.get(mechanic);
    if (!passive) return true;
    passiveLinks.push({ id, mechanic, passive, consumers });
    synergies.add(mechanic);
    return false;
  });

  const gaps: readonly ComboGap[] = openNeeds.map((need) => ({
    ...need,
    severity: need.consumers.some(({ severity }) => severity === "core") ? "core" : "optional",
    consumerSlotIds: need.consumers.map(({ slotId }) => slotId),
    suggestions: buildGapSuggestions(
      need.mechanics,
      plan.focusTags,
      resolvedSlots,
      catalog,
      options,
      chargeGains,
    ),
  }));

  for (const mechanic of consumedMechanics) {
    const consumers = consumersByMechanic.get(mechanic) ?? [];
    const producers = producersByMechanic.get(mechanic);
    if (!producers) continue;

    synergies.add(mechanic);

    for (const producer of producers) {
      for (const consumer of consumers) {
        links.push({
          mechanic,
          producerSlotId: producer.slotId,
          producerSkillId: producer.skillId,
          producerSources: producer.sources,
          consumerSlotId: consumer.slotId,
          consumerSkillId: consumer.skillId,
          consumerSources: consumer.sources,
          consumerSeverity: consumer.severity,
          consumerUsageSummary: consumer.usageSummary,
          isSelfLink: producer.slotId === consumer.slotId,
        });
      }
    }
  }

  links.sort((a, b) => {
    const mechanicCmp = a.mechanic.localeCompare(b.mechanic, "en");
    if (mechanicCmp !== 0) {
      return mechanicCmp;
    }
    if (a.isSelfLink !== b.isSelfLink) {
      return a.isSelfLink ? 1 : -1;
    }
    const prodCmp = a.producerSlotId.localeCompare(b.producerSlotId, "en");
    if (prodCmp !== 0) {
      return prodCmp;
    }
    return a.consumerSlotId.localeCompare(b.consumerSlotId, "en");
  });

  for (const mechanic of slotMechanics) {
    if (consumersByMechanic.has(mechanic)) {
      continue;
    }
    const taxonomy = getMechanicTaxonomy(mechanic);
    const producers = producersByMechanic.get(mechanic) ?? [];
    const entry: UnconsumedComboMechanic = {
      mechanic,
      role: taxonomy.role,
      summary: taxonomy.summary,
      producerSlotIds: producers.map((ref) => ref.slotId),
      producers,
    };
    unconsumedMechanics.push(entry);
    if (taxonomy.hasStandaloneValue) {
      activeEffects.push(entry);
    } else {
      unusedResources.push(entry);
    }
  }

  const activeSynergies = [...synergies].sort((a, b) => a.localeCompare(b, "en"));

  return {
    slots: resolvedSlots,
    chargeGains,
    links,
    passiveLinks,
    activeSynergies,
    activeSynergyCount: activeSynergies.length,
    activeLinkCount: links.length,
    gaps,
    coreGaps: gaps.filter(({ severity }) => severity === "core"),
    optionalSynergies: gaps.filter(({ severity }) => severity === "optional"),
    missingMechanics: [...new Set(gaps.flatMap(({ mechanics }) => mechanics))].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    unconsumedMechanics,
    activeEffects,
    unusedResources,
    producedMechanics: [...new Set([...slotMechanics, ...treeResources.keys()])].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    consumedMechanics,
    unresolvedSlotIds,
  };
}
