import type { BuildPlan, BuildSkillSlot } from "./build-plan-types.js";
import { addSkillSlot } from "./build-plan.js";
import type { SkillDefinition } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import { listPlannedAscendancyNodes } from "./passive-gain-sources.js";

/**
 * Catalog IDs of the skills that the planned ascendancy nodes grant ("Grants Skill: …"). Picks
 * beyond the points, and those of another ascendancy, grant nothing.
 */
export function collectGrantedSkillIds(
  tree: PassiveTreeIndex,
  plan: BuildPlan,
): ReadonlySet<string> {
  const { grantedSkills = {} } = tree.dataset;
  return new Set(
    listPlannedAscendancyNodes(tree, plan).flatMap(({ stats }) =>
      stats.flatMap((line) => grantedSkills[line] ?? []),
    ),
  );
}

/** Adds a skill that the ascendancy grants. Returns the original plan if a slot already has it. */
export function adoptGrantedSkill(
  plan: BuildPlan,
  slotId: string,
  skill: SkillDefinition,
): BuildPlan {
  if (plan.skillSlots.some((slot) => slot.skillId === skill.id)) return plan;
  return addSkillSlot(plan, { id: slotId, skill, grantedByAscendancy: true });
}

/** Slots with a skill taken over from the ascendancy that no planned node grants any more. */
export function findUngrantedSlots(
  plan: Pick<BuildPlan, "skillSlots">,
  grantedSkillIds: ReadonlySet<string>,
): readonly BuildSkillSlot[] {
  return plan.skillSlots.filter(
    ({ skillId, grantedByAscendancy }) =>
      grantedByAscendancy && skillId !== undefined && !grantedSkillIds.has(skillId),
  );
}
