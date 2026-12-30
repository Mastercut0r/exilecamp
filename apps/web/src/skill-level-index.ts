import { buildSkillLevelIndex } from "@poe2-planner/domain";
import { POE2_SKILL_LEVELS } from "virtual:poe2-skill-levels";

/** Values per gem level, shared by the support ranking and the comparison. */
export const SKILL_LEVEL_INDEX = buildSkillLevelIndex(POE2_SKILL_LEVELS);
