import {
  assessBuildProfile,
  type BuildProfilePlausibilityInput,
  type ProfileAssessment,
} from "@poe2-planner/domain";
import { POE2_PROFILE_RULES } from "virtual:poe2-profile-rules";

export function assessProfile(
  buildPlan: BuildProfilePlausibilityInput["buildPlan"],
  catalog: BuildProfilePlausibilityInput["catalog"],
): ProfileAssessment {
  return assessBuildProfile({
    buildPlan,
    catalog,
    profileRules: POE2_PROFILE_RULES,
  });
}
