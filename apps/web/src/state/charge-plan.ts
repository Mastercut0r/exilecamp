import {
  changesChargeGains,
  type AscendancyPlan,
  type BuildPlan,
  type ProfilePassive,
} from "@poe2-planner/domain";

/**
 * The ascendancy plan, if the ratings of passives depend on it: With "Conduit" or "Resonance", a
 * planned node may supply the charge that the build needs. Otherwise a new pick rates nothing again.
 */
export function getChargePlan(
  { ascendancyPlan, meta: { importedNodeIds } }: BuildPlan,
  passives: readonly ProfilePassive[],
): AscendancyPlan | undefined {
  return ascendancyPlan &&
    passives.some((node) => changesChargeGains(node) && importedNodeIds.includes(node.id))
    ? ascendancyPlan
    : undefined;
}
