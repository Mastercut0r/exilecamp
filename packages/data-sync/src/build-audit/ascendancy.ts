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
 *
 * The planner may make no suggestion (#334). Then only the other builds count, compared with
 * guessing for the same builds.
 */
export function measureAscendancySuggestions(
  plans: readonly BuildPlan[],
  tree: PassiveTreeIndex,
  catalog: ComboCatalog,
) {
  const granted = new Set(Object.values(tree.dataset.grantedSkills ?? {}));
  const count = (listSkills: (plan: BuildPlan) => BuildPlan["skillSlots"]) => {
    const hits = { sole: 0, tied: 0, ties: 0, expected: 0 };
    const chances: number[] = [];
    for (const plan of measured) {
      const { ascendancyName: played, ...meta } = plan.meta;
      const { suggestion } = assessAscendancies({
        tree,
        catalog,
        buildPlan: { ...plan, meta, skillSlots: listSkills(plan) },
      });
      const names = suggestion.kind === "suggested" ? suggestion.ascendancyNames : [];
      const isHit = names.some((name) => name === played);
      if (names.length === 0) continue;
      chances.push(getChance(plan));
      if (names.length > 1) hits.ties += 1;
      if (!isHit) continue;
      if (names.length > 1) hits.tied += 1;
      else hits.sole += 1;
      hits.expected += 1 / names.length;
    }
    const random = sum(chances);
    const deviation = Math.sqrt(sum(chances.map((chance) => chance * (1 - chance))));
    return {
      ...hits,
      expected: Number(hits.expected.toFixed(2)),
      suggested: chances.length,
      silent: measured.length - chances.length,
      /** Hits to expect from guessing for the builds with a suggestion. */
      random: Number(random.toFixed(2)),
      /** Two standard deviations above guessing. Fewer hits may be luck. */
      needed: Math.ceil(random + 2 * deviation),
    };
  };

  const choices = new Map(
    tree.dataset.classes.flatMap(({ ascendancies }) =>
      ascendancies.map((name) => [name, ascendancies.length] as const),
    ),
  );
  const measured = plans.filter(({ meta }) => choices.has(meta.ascendancyName ?? ""));
  const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
  /** Of guessing right within the class. */
  const getChance = ({ meta }: BuildPlan) => 1 / choices.get(meta.ascendancyName!)!;
  const random = sum(measured.map(getChance));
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
