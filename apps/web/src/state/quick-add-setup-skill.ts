import {
  addSkillSlot,
  assignSkillToSlot,
  type BuildPlan,
  type SkillRole,
} from "@poe2-planner/domain";

/**
 * Adds a suggested setup skill to the build in 1 click:
 * - If a legacy empty `setup` slot already exists, assigns the skill there.
 * - Otherwise appends a new slot with focus `setup` and the skill assigned
 *   (automatically placed into Active Skills or Spirit & Persistent Buffs on the Macro Board).
 * - No-op if the skill is already assigned to any slot in the build.
 */
export function quickAddSetupSkill(
  plan: BuildPlan,
  skillId: string,
  createSlotId: (role: SkillRole) => string,
): BuildPlan {
  const trimmedSkillId = skillId.trim();
  if (trimmedSkillId.length === 0) return plan;

  if (plan.skillSlots.some((slot) => slot.skillId === trimmedSkillId)) {
    return plan;
  }

  const emptySetupSlot = plan.skillSlots.find(
    (slot) => slot.role === "setup" && !slot.skillId,
  );
  if (emptySetupSlot) {
    return assignSkillToSlot(plan, emptySetupSlot.id, trimmedSkillId);
  }

  return addSkillSlot(plan, {
    id: createSlotId("setup"),
    role: "setup",
    skillId: trimmedSkillId,
  });
}
