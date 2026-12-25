import { getActiveSupportVariant } from "./build-plan.js";
import {
  analyzeMacroCombos,
  type ComboConsumerReference,
  type ComboLink,
  type ResolvedBuildSlotMechanics,
} from "./combo-graph.js";
import type { MechanicTag } from "./data-types.js";
import {
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfilePlausibility,
  type BuildProfilePlausibilityInput,
  type ProfilePlausibilityCatalogIndex,
  type ProfilePlausibilityFinding,
  type ProfileSkillInteraction,
} from "./profile-plausibility.js";
import { findPassiveSource, type ResourcePlan } from "./profile-resources.js";
import { isSpiritBoardSkill } from "./skill-categorization.js";

type Slot = ResolvedBuildSlotMechanics;
type SlotRef = Pick<Slot, "slotId" | "skillId" | "role">;
const exposureTriggers = new Map([
  ["Cold", "Freeze"],
  ["Fire", "Ignite"],
  ["Lightning", "Shock"],
]);
const forms = ["Wolf", "Bear", "Wyvern"] as const;
type Form = (typeof forms)[number];

export type BoardMechanicFinding =
  | {
      readonly kind: "conditional";
      readonly code: "socketedTrigger";
      readonly host: SlotRef;
      readonly socketedSkillIds: readonly string[];
    }
  | {
      readonly kind: "unassessable";
      readonly code: "unknownGem";
      readonly slotId: string;
      readonly gemId: string;
      readonly source: "skill" | "support" | "socketedSkill";
    }
  | {
      readonly kind: "open" | "conditional";
      readonly code: "missingSource";
      readonly mechanic: MechanicTag;
      readonly consumer: ComboConsumerReference;
    }
  | {
      readonly kind: "conditional";
      readonly code: "passiveTrigger";
      readonly mechanic: MechanicTag;
      readonly consumer: ComboConsumerReference;
      readonly passive: NonNullable<ResourcePlan["passive"]>;
    }
  | {
      readonly kind: "conditional";
      readonly code: "manualFormSwitch";
      readonly attack: SlotRef;
      readonly setup: SlotRef;
      readonly exposureElements: readonly string[];
      readonly exposureSupports: readonly {
        supportId: string;
        trigger: string;
      }[];
    }
  | {
      readonly kind: "conflict";
      readonly code: "incompatibleMainAttack";
      readonly form: Form;
      readonly attack: SlotRef;
      readonly otherForms: readonly Form[];
      readonly weaponRequirements: readonly string[];
    };

export interface BoardMechanics {
  /** Empty if no occupied slot can be assessed. */
  readonly assessedSlotIds: readonly string[];
  /** No overall grade. A lone known skill need not establish a relationship. */
  readonly findings: readonly BoardMechanicFinding[];
  /** Potential links, including self-links. Neither trigger nor uptime is guaranteed. */
  readonly links: readonly ComboLink[];
  readonly skillInteractions: readonly ProfileSkillInteraction[];
  /** Supporting explanations only. Never display raw M3 issues as board warnings. */
  readonly explanations: readonly ProfilePlausibilityFinding[];
}

function ref({ slotId, skillId, role }: Slot): SlotRef {
  return { slotId, skillId, role };
}

function formFindings(
  slots: readonly Slot[],
  index: ProfilePlausibilityCatalogIndex,
  primary: string | undefined,
  findings: BoardMechanicFinding[],
) {
  const matches = (slot: Slot, tag: string) =>
    index.skillIdsByFocusTag.get(tag)?.includes(slot.skillId);
  const manual = slots.filter(
    ({ skill }) =>
      !isSpiritBoardSkill(skill) && !skill.skillTypes.includes("Triggered"),
  );
  const attacks = manual.filter(
    ({ role, skill }) =>
      (role === "clear" || role === "payoff") &&
      skill.skillTypes.includes("Attack"),
  );
  const form = forms.find((f) => f === primary);
  // A second main attack may be played on another set. Absence of a form tag
  // alone is never evidence that an attack excludes the requested form.
  if (form && !attacks.some((slot) => matches(slot, form))) {
    for (const attack of attacks) {
      const otherForms = forms.filter((f) => matches(attack, f));
      const { weaponRequirements } = attack.skill;
      const excludesTalisman =
        weaponRequirements.length > 0 &&
        weaponRequirements.every((w) =>
          [
            "Bow",
            "Crossbow",
            "Quarterstaff",
            "Spear",
            "One Hand Mace",
            "Two Hand Mace",
            "One Hand Sword",
            "Two Hand Sword",
            "Dagger",
            "Dual Daggers",
            "Dual Swords",
            "Dagger & Parrying Shield",
            "Any non-Talisman Martial Weapon",
            "Any non-Talisman Melee Martial Weapon",
          ].includes(w),
        );
      if (otherForms.length || excludesTalisman) {
        findings.push({
          kind: "conflict",
          code: "incompatibleMainAttack",
          form,
          attack: ref(attack),
          otherForms,
          weaponRequirements,
        });
      }
    }
  }

  for (const attack of attacks) {
    if (
      !matches(attack, "Shapeshift") ||
      attack.skill.weaponRequirements.length !== 1 ||
      attack.skill.weaponRequirements[0] !== "Talisman"
    )
      continue;
    const elements = [...exposureTriggers.keys()].filter(
      (tag) => attack.skill.skillTypes.includes("Hit") && matches(attack, tag),
    );
    for (const setup of manual) {
      if (
        setup.role !== "setup" ||
        !matches(setup, "Spell") ||
        matches(setup, "Shapeshift")
      )
        continue;
      const exposureSupports = setup.activeSupports.flatMap((support) => {
        if (!support.addsProduces.includes("Exposure")) return [];

        return elements
          .filter((tag) => support.id === tag + "ExposureSupport")
          .map((tag) => ({
            supportId: support.id,
            trigger: exposureTriggers.get(tag)!,
          }));
      });
      findings.push({
        kind: "conditional",
        code: "manualFormSwitch",
        attack: ref(attack),
        setup: ref(setup),
        exposureSupports,
        exposureElements:
          setup.skillId === "FrostBomb" &&
          setup.skill.produces.includes("Exposure")
            ? elements
            : [],
      });
    }
  }
}

/** Derive only from occupied slots and their active variants, independently of goal coverage. */
export function evaluateBoardMechanics(
  input: BuildProfilePlausibilityInput,
): BoardMechanics {
  const { buildPlan, catalog } = input;
  const occupied = buildPlan.skillSlots.filter((slot) => slot.skillId);
  const findings: BoardMechanicFinding[] = [];
  if (!occupied.length)
    return {
      assessedSlotIds: [],
      findings,
      links: [],
      skillInteractions: [],
      explanations: [],
    };

  const index =
    "kind" in catalog
      ? catalog
      : createProfilePlausibilityCatalogIndex(catalog);
  const raw = evaluateBuildProfilePlausibility({ ...input, catalog: index });
  const combos = analyzeMacroCombos(
    { ...buildPlan, skillSlots: occupied },
    {
      skills: [...index.skillsById.values()],
      supports: [...index.supportsById.values()],
    },
    { maxSkillSuggestions: 0, maxSupportSuggestions: 0 },
  );

  for (const slot of occupied) {
    const unknown = (
      gemId: string,
      source: "skill" | "support" | "socketedSkill",
    ) =>
      findings.push({
        kind: "unassessable",
        code: "unknownGem",
        slotId: slot.id,
        gemId,
        source,
      });
    if (!index.skillsById.has(slot.skillId!)) {
      unknown(slot.skillId!, "skill");
      continue;
    }
    const variant = getActiveSupportVariant(slot);
    for (const id of variant?.supportIds ?? [])
      if (!index.supportsById.has(id)) unknown(id, "support");
    for (const id of variant?.socketedSkillIds ?? [])
      if (!index.skillsById.has(id)) unknown(id, "socketedSkill");
  }

  const identity = raw.priorities.primaryIdentity;
  const selectedForms = forms.filter((f) =>
    buildPlan.focusTags.some((tag) => tag.trim() === f),
  );
  formFindings(
    combos.slots,
    index,
    identity.explicit ??
      (selectedForms.length === 1 ? selectedForms[0] : undefined),
    findings,
  );

  // Passive trigger prerequisites come from actual skills/producers, never wished-for tags.
  const triggers = new Set<string>();
  for (const slot of combos.slots) {
    if (slot.activeSocketedSkills.length) {
      findings.push({
        kind: "conditional",
        code: "socketedTrigger",
        host: ref(slot),
        socketedSkillIds: slot.activeSocketedSkills.map((skill) => skill.id),
      });
    }
    for (const { mechanic } of slot.produces) triggers.add(mechanic);
    for (const skill of [slot.skill, ...slot.activeSocketedSkills]) {
      for (const tag of ["Melee", "Totem"]) {
        if (tag === "Melee" && !skill.skillTypes.includes("Hit")) continue;
        if (index.skillIdsByFocusTag.get(tag)?.includes(skill.id))
          triggers.add(tag);
      }
    }
  }
  const allocated = new Set(buildPlan.meta?.importedNodeIds);
  for (const { mechanic, consumers } of combos.missingMechanics) {
    const passive = allocated.size
      ? findPassiveSource(
          index.passives,
          new Set([mechanic]),
          triggers,
          allocated,
        )
      : undefined;
    for (const consumer of consumers) {
      if (passive?.allocated) {
        findings.push({
          kind: "conditional",
          code: "passiveTrigger",
          mechanic,
          consumer,
          passive,
        });
      } else {
        findings.push({
          kind: consumer.severity === "core" ? "open" : "conditional",
          code: "missingSource",
          mechanic,
          consumer,
        });
      }
    }
  }

  return {
    assessedSlotIds: combos.slots.map((slot) => slot.slotId),
    findings,
    links: combos.links,
    skillInteractions: raw.skillInteractions,
    explanations: raw.findings.filter(
      (f) =>
        f.source === "activeBuild" &&
        f.evidence.activeSlotIds.length > 0 &&
        (f.code === "MULTI_SLOT_SYNERGY_SUPPORTED" ||
          f.code === "INDIRECT_EXPOSURE" ||
          f.code === "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE" ||
          f.code === "MECHANIC_SOURCE_SUPPORTED"),
    ),
  };
}
