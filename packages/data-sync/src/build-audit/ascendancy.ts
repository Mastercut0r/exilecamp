import {
  assessAscendancies,
  type BuildPlan,
  type ComboCatalog,
  type PassiveTreeIndex,
} from "@poe2-planner/domain";

/**
 * How often the suggestion names the ascendancy that is really played (#319).
 *
 * The plan is rated without its ascendancy. `withoutGranted` also leaves out the skills that only
 * an ascendancy grants, because they give the answer away.
 */
export function measureAscendancySuggestions(
  plans: readonly BuildPlan[],
  tree: PassiveTreeIndex,
  catalog: ComboCatalog,
) {
  const granted = new Set(Object.values(tree.dataset.grantedSkills ?? {}));
  const count = (listSkills: (plan: BuildPlan) => BuildPlan["skillSlots"]) => {
    const hits = { sole: 0, tied: 0, ties: 0, expected: 0 };
    for (const plan of measured) {
      const { ascendancyName: played, ...meta } = plan.meta;
      const { suggestion } = assessAscendancies({
        tree,
        catalog,
        buildPlan: { ...plan, meta, skillSlots: listSkills(plan) },
      });
      const names = suggestion.kind === "suggested" ? suggestion.ascendancyNames : [];
      const isHit = names.some((name) => name === played);
      if (names.length > 1) hits.ties += 1;
      if (!isHit) continue;
      if (names.length > 1) hits.tied += 1;
      else hits.sole += 1;
      hits.expected += 1 / names.length;
    }
    return { ...hits, expected: Number(hits.expected.toFixed(2)) };
  };

  const choices = new Map(
    tree.dataset.classes.flatMap(({ ascendancies }) =>
      ascendancies.map((name) => [name, ascendancies.length] as const),
    ),
  );
  const measured = plans.filter(({ meta }) => choices.has(meta.ascendancyName ?? ""));
  const random = measured.reduce(
    (sum, { meta }) => sum + 1 / choices.get(meta.ascendancyName!)!,
    0,
  );
  return {
    builds: measured.length,
    /** Hits to expect if one picks any ascendancy of the class, or any of several equal ones. */
    random: Number(random.toFixed(2)),
    withoutGranted: count(({ skillSlots }) =>
      skillSlots.filter(({ skillId }) => !granted.has(skillId ?? "")),
    ),
    withGranted: count(({ skillSlots }) => skillSlots),
  };
}
