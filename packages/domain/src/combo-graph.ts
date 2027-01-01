import {
  getActiveSupportVariant,
  type BuildPlan,
  type BuildSkillSlot,
} from "./build-plan.js";
import { resolveSlotConsumerExplanation } from "./combo-descriptions.js";
import { buildSuggestionsForMechanic } from "./combo-suggestions.js";
import type {
  ComboCatalog,
  ComboConsumerReference,
  ComboDependencySeverity,
  ComboLink,
  ComboMechanicSource,
  ComboSlotReference,
  ComboSuggestionOptions,
  MacroComboAnalysis,
  MissingComboMechanic,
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

export * from "./combo-types.js";
export {
  describeSkillMechanicConsumption,
  describeSupportMechanicConsumption,
  describeSupportMechanicProduction,
  formatWeaponRequirementSummary,
} from "./combo-descriptions.js";
export {
  rankCompatibleSlotsForSupportFamily,
  suggestProducerSkillsForMechanic,
  suggestProducerSupportFamiliesForMechanic,
  suggestProducerSupportsForMechanic,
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
 * Returns `undefined` when the slot has no `skillId` or the skill is missing
 * from `skillsById`.
 */
export function resolveSlotMechanics(
  slot: BuildSkillSlot,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  supportsById: ReadonlyMap<string, SupportDefinition>,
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
  for (const mechanic of skill.produces) {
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
    for (const mechanic of socketedSkill.produces) {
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
    for (const mechanic of support.addsProduces) {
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
): {
  readonly resolvedSlots: readonly ResolvedBuildSlotMechanics[];
  readonly unresolvedSlotIds: readonly string[];
} {
  const skillsById = indexById(catalog.skills);
  const supportsById = indexById(catalog.supports);

  const resolvedSlots: ResolvedBuildSlotMechanics[] = [];
  const unresolvedSlotIds: string[] = [];

  for (const slot of skillSlots) {
    const resolved = resolveSlotMechanics(slot, skillsById, supportsById);
    if (resolved) {
      resolvedSlots.push(resolved);
    } else {
      unresolvedSlotIds.push(slot.id);
    }
  }

  return { resolvedSlots, unresolvedSlotIds };
}

/**
 * Analyzes a `BuildPlan`'s skill slots (including active support variants) to:
 * 1. Identify all fulfilled `Producer -> Consumer` links (including self-links
 *    marked with `isSelfLink: true`),
 * 2. Detect open/missing consumed mechanics along with profile-prioritized
 *    producer skill suggestions and RPN-compatible support suggestions,
 * 3. Surface unconsumed produced mechanics for incremental / opener-first flows.
 */
export function analyzeMacroCombos(
  plan: Pick<BuildPlan, "focusTags" | "skillSlots">,
  catalog: ComboCatalog,
  options: ComboSuggestionOptions = {},
): MacroComboAnalysis {
  const { resolvedSlots, unresolvedSlotIds } = resolveBuildSlots(
    plan.skillSlots,
    catalog,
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
      const explanation = resolveSlotConsumerExplanation(
        slot,
        entry.mechanic,
        entry.sources,
      );
      const ref: ComboConsumerReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
        severity: explanation.severity,
        usageSummary: explanation.usageSummary,
        ...(explanation.alternatives ? { alternatives: explanation.alternatives } : {}),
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
  const activeSynergies: MechanicTag[] = [];
  const missingMechanics: MissingComboMechanic[] = [];
  const coreGaps: MissingComboMechanic[] = [];
  const optionalSynergies: MissingComboMechanic[] = [];
  const unconsumedMechanics: UnconsumedComboMechanic[] = [];
  const activeEffects: UnconsumedComboMechanic[] = [];
  const unusedResources: UnconsumedComboMechanic[] = [];

  const consumedMechanics = [...consumersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const producedMechanics = [...producersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );

  for (const mechanic of consumedMechanics) {
    const allConsumers = consumersByMechanic.get(mechanic) ?? [];
    const producers = producersByMechanic.get(mechanic);
    const consumers = producers
      ? allConsumers
      : allConsumers.filter(
          ({ alternatives }) => !alternatives?.some((other) => producersByMechanic.has(other)),
        );
    if (consumers.length === 0) continue;

    if (!producers || producers.length === 0) {
      const taxonomy = getMechanicTaxonomy(mechanic);
      const severity: ComboDependencySeverity = consumers.some(
        (ref) => ref.severity === "core",
      )
        ? "core"
        : "optional";
      const suggestions = buildSuggestionsForMechanic(
        mechanic,
        plan.focusTags,
        resolvedSlots,
        catalog,
        options,
      );
      const gap: MissingComboMechanic = {
        mechanic,
        severity,
        role: taxonomy.role,
        mechanicSummary: taxonomy.summary,
        consumerSlotIds: consumers.map((ref) => ref.slotId),
        consumers,
        suggestions,
      };
      missingMechanics.push(gap);
      if (severity === "core") {
        coreGaps.push(gap);
      } else {
        optionalSynergies.push(gap);
      }
      continue;
    }

    activeSynergies.push(mechanic);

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

  for (const mechanic of producedMechanics) {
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

  return {
    slots: resolvedSlots,
    links,
    activeSynergies,
    activeSynergyCount: activeSynergies.length,
    activeLinkCount: links.length,
    missingMechanics,
    coreGaps,
    optionalSynergies,
    unconsumedMechanics,
    activeEffects,
    unusedResources,
    producedMechanics,
    consumedMechanics,
    unresolvedSlotIds,
  };
}
