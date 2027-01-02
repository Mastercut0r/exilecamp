import {
  getActiveSupportVariant,
  getResolvedBuildProfilePriorities,
} from "./build-plan.js";
import { collectChargeGains, type ChargeGains } from "./charge-gains.js";
import {
  resolveSlotMechanics,
  type ResolvedBuildSlotMechanics,
} from "./combo-graph.js";
import type { MechanicTag } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { mechanicRole } from "./profile-focus.js";
import {
  getFocusTagDefinition,
  type ResolvedBuildProfilePriorities,
} from "./focus-tags.js";
import {
  createProfilePlausibilityCatalogIndex,
  getMechanicTagsForFocusTag,
  type BuildProfilePlausibilityInput,
  type ProfilePlausibilityCatalogIndex,
} from "./profile-plausibility.js";
import {
  collectOwnedPassives,
  collectPassiveTriggers,
  findPassiveSource,
  type PassiveResourceSource,
} from "./profile-resources.js";

export type ProfileGoalEvidenceInput = Pick<
  BuildProfilePlausibilityInput,
  "buildPlan" | "catalog"
>;

interface SlotReference {
  readonly slotId: string;
  readonly skillId: string;
  readonly activeVariantId?: string;
}

export type ProfileGoalSource =
  | (SlotReference & {
      readonly kind: "skill" | "socketedSkill";
      readonly condition: "application" | "trigger" | null;
      readonly mechanic?: MechanicTag;
    })
  | (SlotReference & {
      readonly kind: "support";
      readonly supportId: string;
      readonly mechanic: MechanicTag;
      readonly condition: "application";
      readonly triggerMechanics: readonly MechanicTag[];
    })
  | {
      readonly kind: "passive";
      readonly nodeId: number;
      readonly name: string;
      readonly localizedName?: LocalizedText;
      readonly condition: PassiveResourceSource["trigger"];
      readonly planned?: true;
    };

export interface ProfileGoalEvidence {
  /** Stable key in the original selection order, including custom goals. */
  readonly tagId: string;
  readonly primary: boolean;
  readonly status: "evidenced" | "open" | "unknown";
  readonly reason:
    | "skillMatch"
    | "conditionalSource"
    | "noSource"
    | "customTag"
    | "unmodeledDefense"
    | "missingData";
  readonly sources: readonly ProfileGoalSource[];
}

export interface ProfileGoalEvidenceResult {
  readonly priorities: ResolvedBuildProfilePriorities;
  readonly goals: readonly ProfileGoalEvidence[];
  /** Active references that could not be resolved, even alongside positive evidence. */
  readonly unresolved: readonly (SlotReference & {
    readonly supportId?: string;
    readonly socketedSkillId?: string;
  })[];
  readonly unresolvedNodeIds: readonly number[];
  /** Only evidenced and open goals are assessable. No ratio for an empty selection. */
  readonly summary: {
    readonly evidenced: number;
    readonly assessable: number;
    readonly unknown: number;
  } | null;
}

function resolveBoard(
  plan: ProfileGoalEvidenceInput["buildPlan"],
  index: ProfilePlausibilityCatalogIndex,
  chargeGains: ChargeGains,
) {
  const slots: ResolvedBuildSlotMechanics[] = [];
  const unresolved: ProfileGoalEvidenceResult["unresolved"][number][] = [];
  for (const slot of plan.skillSlots) {
    if (!slot.skillId) continue;
    const variant = getActiveSupportVariant(slot);
    const ref = {
      slotId: slot.id,
      skillId: slot.skillId,
      activeVariantId: variant?.id,
    };
    const resolved = resolveSlotMechanics(
      slot,
      index.skillsById,
      index.supportsById,
      chargeGains,
    );
    if (!resolved) {
      unresolved.push(ref);
      continue;
    }
    slots.push(resolved);
    for (const supportId of variant?.supportIds ?? []) {
      if (!index.supportsById.has(supportId))
        unresolved.push({ ...ref, supportId });
    }
    for (const socketedSkillId of variant?.socketedSkillIds ?? []) {
      if (!index.skillsById.has(socketedSkillId))
        unresolved.push({ ...ref, socketedSkillId });
    }
  }
  return { slots, unresolved };
}

function mechanicSources(
  slots: readonly ResolvedBuildSlotMechanics[],
  targets: ReadonlySet<MechanicTag>,
  index: ProfilePlausibilityCatalogIndex,
): ProfileGoalSource[] {
  const sources: ProfileGoalSource[] = [];
  for (const { slotId, skillId, activeVariantId, produces } of slots) {
    for (const { mechanic, sources: producers } of produces) {
      if (!targets.has(mechanic)) continue;
      for (const source of producers) {
        const ref = { slotId, activeVariantId, mechanic };
        if (source.kind === "support") {
          const support = index.supportsById.get(source.supportId)!;
          sources.push({
            ...ref,
            ...source,
            skillId,
            condition: "application",
            triggerMechanics: support.triggerMechanics ?? [],
          });
        } else {
          sources.push({ ...ref, ...source, condition: "application" });
        }
      }
    }
  }
  return sources;
}

/** Evidence of a planned contribution only. No inference from typical damage paths. */
export function evaluateBuildProfileGoalEvidence({
  buildPlan,
  catalog,
}: ProfileGoalEvidenceInput): ProfileGoalEvidenceResult {
  const index =
    "kind" in catalog
      ? catalog
      : createProfilePlausibilityCatalogIndex(catalog);
  const priorities = getResolvedBuildProfilePriorities(buildPlan);
  const selected = new Set(
    buildPlan.focusTags.map((tag) => tag.trim()).filter(Boolean),
  );
  const nodes = collectOwnedPassives(index.passives, buildPlan);
  const allocated = new Set(nodes.map(({ id }) => id));
  const unresolvedNodes = new Set(
    buildPlan.meta?.importedNodeIds.filter((id) => !allocated.has(id)),
  );
  const chargeGains = collectChargeGains(nodes);
  const { slots, unresolved } = resolveBoard(buildPlan, index, chargeGains);

  // A passive trigger may fit an actual skill even without a separate goal for it.
  const triggers = new Set([...selected, ...collectPassiveTriggers(slots, nodes, chargeGains)]);

  const goals = [...selected].map((tagId): ProfileGoalEvidence => {
    const primary =
      priorities.primaryIdentity.value === tagId ||
      priorities.primaryDamage.value === tagId;
    const sources: ProfileGoalSource[] = [];
    const goal = { tagId, primary, sources };
    const group = getFocusTagDefinition(tagId)?.profileGroup;
    if (!group || group === "defense") {
      return {
        ...goal,
        status: "unknown",
        reason: group ? "unmodeledDefense" : "customTag",
      };
    }

    const resource = mechanicRole(tagId) === "resource";
    if (group === "mechanic") {
      const targets = new Set(getMechanicTagsForFocusTag(tagId));
      sources.push(...mechanicSources(slots, targets, index));
      if (resource) {
        for (const node of nodes) {
          const passive = findPassiveSource(
            [node],
            targets,
            triggers,
            allocated,
            chargeGains,
          );
          if (passive?.allocated) {
            sources.push({
              kind: "passive",
              nodeId: passive.id,
              name: passive.name,
              ...(passive.localizedName ? { localizedName: passive.localizedName } : {}),
              condition: passive.trigger,
              ...(passive.planned ? { planned: passive.planned } : {}),
            });
          }
        }
      }
    } else {
      const matches = index.skillIdsByFocusTag.get(tagId);
      for (const {
        slotId,
        skillId,
        activeVariantId,
        activeSocketedSkills,
      } of slots) {
        if (matches?.includes(skillId)) {
          sources.push({
            kind: "skill",
            slotId,
            skillId,
            activeVariantId,
            condition: null,
          });
        }
        for (const socketed of activeSocketedSkills) {
          if (matches?.includes(socketed.id)) {
            sources.push({
              kind: "socketedSkill",
              slotId,
              skillId: socketed.id,
              activeVariantId,
              condition: "trigger",
            });
          }
        }
      }
    }

    if (sources.length) {
      const direct = sources.some((source) => source.condition === null);
      return {
        ...goal,
        status: "evidenced",
        reason: direct ? "skillMatch" : "conditionalSource",
      };
    }
    // Unknown supports can hide producers, but cannot change a skill's identity.
    if (
      unresolved.some((ref) => !ref.supportId || group === "mechanic") ||
      (resource && unresolvedNodes.size)
    ) {
      return { ...goal, status: "unknown", reason: "missingData" };
    }
    return { ...goal, status: "open", reason: "noSource" };
  });

  const unknown = goals.filter((goal) => goal.status === "unknown").length;
  return {
    priorities,
    goals,
    unresolved,
    unresolvedNodeIds: [...unresolvedNodes],
    summary: goals.length
      ? {
          evidenced: goals.filter((goal) => goal.status === "evidenced").length,
          assessable: goals.length - unknown,
          unknown,
        }
      : null,
  };
}
