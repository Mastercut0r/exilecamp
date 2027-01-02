import { resolveAscendancyTreeName } from "./ascendancy-points.js";
import type { BuildPlan } from "./build-plan-types.js";
import { getGainedMechanics, hasChargeChanges } from "./charge-gains.js";
import { createChargeViews, getChargeGains, resolveViewedSlots, type ChargeView } from "./charge-views.js";
import type { ComboCatalog } from "./combo-types.js";
import {
  findCuratedPassive,
  rateCuratedPassive,
  type CuratedPassive,
  type CuratedPassiveNotes,
  type PassiveRating,
} from "./curated-passives.js";
import type {
  GeneratedTreeDataset,
  MechanicTag,
  PassiveNode,
  SkillDefinition,
} from "./data-types.js";
import { buildPassiveTreeIndex, type PassiveTreeIndex } from "./notable-advisor.js";
import {
  assessPassives,
  buildSlotProfiles,
  extractSkillWeapons,
  parsePassiveStatLines,
  type BuildConditionContext,
  type PassiveFit,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  canUseTopic,
  collectBuildTraits,
  type PassiveTopic,
} from "./passive-reach.js";
import { assessSurvival, type SurvivalFit } from "./passive-survival.js";
import {
  createPassiveVerdicts,
  explainTakenCharges,
  isLastingDefence,
  type PassiveVerdict,
  type PassiveVerdictKind,
} from "./passive-verdict.js";
import { skillMatchesFocusTag } from "./skill-discovery.js";

// ---------------------------------------------------------------------------
// Public Contract (#319)
// ---------------------------------------------------------------------------

/**
 * Like `PassiveVerdictKind`, with two differences:
 * - `useful` also covers defence that is no goal of the build, e.g. less damage taken. It has to help
 *   all the time.
 * - `open` instead of `unknown`: the planner cannot judge the notable. Only notables without an entry
 *   in `data/curated/passives.yaml` end up here, e.g. after a patch. That is no downside.
 */
export type AscendancyNodeStatus =
  | Exclude<PassiveVerdictKind, "unknown">
  | "open";

/**
 * Whether a skill fits animal forms. Only set if the build shapeshifts and the skill is cast by hand.
 * The game text settles it (`Shapeshift` and `Talismans` in `keywords.json`): Any skill that is not
 * compatible with the form returns to human form, and cannot be used with a Talisman at all.
 * - `leavesForm`: Casting it returns to human form.
 * - `leavesFormOnCast`: The same, but its effect then goes on in animal form.
 */
export type GrantedSkillFormHint = "leavesForm" | "leavesFormOnCast";

/** A skill that a notable grants. */
export interface AscendancyGrantedSkill {
  readonly statIndex: number;
  /** As in the stat line, e.g. "Apocalypse". */
  readonly name: string;
  /** Missing if the skill catalog does not have the skill. */
  readonly skillId?: string;
  /** Slots of the build that already use the skill. */
  readonly slotIds: readonly string[];
  /** Goals of the profile that the skill matches. */
  readonly matchedGoals: readonly string[];
  /** Mechanics that the skill causes and other skills of the build use. */
  readonly enables: readonly MechanicTag[];
  /** Mechanics that the skill uses and other skills of the build cause. */
  readonly usesFromBuild: readonly MechanicTag[];
  /** What the skill needs and the build lacks. */
  readonly missing: {
    /** Weapons that allow the skill, if the build uses others. One of them is enough. */
    readonly weapons: readonly string[];
    /** What has to trigger the skill, e.g. `skill.melee`. */
    readonly topics: readonly PassiveTopic[];
  };
  /** The build already has it, or can use it for a goal or another skill, and nothing is missing. */
  readonly isUseful: boolean;
  readonly formHint?: GrantedSkillFormHint;
}

/** Rating of an ascendancy notable, or of one of its options. */
export interface AscendancyNodeFit {
  readonly nodeId: number;
  /** `PassiveChoice.id`. Every option of a notable has a rating of its own. */
  readonly choiceId?: number;
  readonly status: AscendancyNodeStatus;
  /** Reasons, missing conditions and downsides, by the same rules as for notables of the main tree. */
  readonly verdict: PassiveVerdict;
  readonly offense: PassiveFit;
  readonly survival: SurvivalFit;
  readonly grantedSkills: readonly AscendancyGrantedSkill[];
  /** Stat lines that the planner does not understand. The rest of the notable may still be rated. */
  readonly openStatIndexes: readonly number[];
  /** Written by hand. Then `verdict`, `offense` and `survival` follow it, not the stat lines. */
  readonly curated?: CuratedPassiveNotes;
}

export interface AssessAscendancyInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly catalog: ComboCatalog;
}

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

/** With the names and stats that the ascendancy gives them, e.g. "Abyssal Lich" those of Lich. */
function listNotables(
  dataset: GeneratedTreeDataset,
  ascendancyName: string,
): PassiveNode[] {
  const treeName = resolveAscendancyTreeName(dataset, ascendancyName);
  return dataset.nodes
    .filter(
      ({ ascendancyNotable, ascendancyName: name, choiceRequirement }) =>
        ascendancyNotable &&
        name === treeName &&
        // "Warband: ..." only stands there until the player picks a warband.
        !(choiceRequirement && choiceRequirement.choiceId === undefined),
    )
    .map((node) => resolvePassiveNodeForClass(node, ascendancyName));
}

interface RatedOption {
  readonly nodeId: number;
  readonly choiceId?: number;
  readonly name: string;
  readonly stats: readonly string[];
}

/** Everything the player can pick: a notable without options, or each of its options. */
function listOptions(nodes: readonly PassiveNode[]): RatedOption[] {
  return nodes.flatMap(({ id, name, stats, choices }): RatedOption[] =>
    choices
      ? choices.map((choice) => ({
          nodeId: id,
          choiceId: choice.id,
          name: choice.name,
          stats: choice.stats,
        }))
      : [{ nodeId: id, name, stats }],
  );
}

const optionKey = ({ nodeId, choiceId }: Pick<RatedOption, "nodeId" | "choiceId">) =>
  choiceId ?? nodeId;

const RATING_TREES = new WeakMap<
  GeneratedTreeDataset,
  Map<string, { readonly options: readonly RatedOption[]; readonly tree: PassiveTreeIndex }>
>();

/**
 * The ratings only look at notables of the main tree. To apply the very same rules, they get the
 * options of the ascendancy as notables of a tree of their own.
 */
function getRatingTree(dataset: GeneratedTreeDataset, ascendancyName: string) {
  let trees = RATING_TREES.get(dataset);
  if (!trees) {
    trees = new Map();
    RATING_TREES.set(dataset, trees);
  }
  let entry = trees.get(ascendancyName);
  if (!entry) {
    const options = listOptions(listNotables(dataset, ascendancyName));
    const nodes = options.map(
      (option): PassiveNode => ({
        id: optionKey(option),
        name: option.name,
        kind: "notable",
        stats: option.stats,
        neighbors: [],
        x: 0,
        y: 0,
      }),
    );
    // `assessAscendancyNodes` applies the entries by hand itself.
    entry = { options, tree: buildPassiveTreeIndex({ ...dataset, nodes, curatedPassives: [] }) };
    trees.set(ascendancyName, entry);
  }
  return entry;
}

// ---------------------------------------------------------------------------
// Granted skills
// ---------------------------------------------------------------------------

const GRANTS_SKILL_RE = /^Grants Skill: (.+)$/;

/**
 * The buff of Apocalypse keeps triggering its skills in animal form: "Triggered Skills and Persistent
 * Skills will continue to function" (`Talismans` in `keywords.json`). Players report the same (#316).
 */
const EFFECT_STAYS_IN_FORM: ReadonlySet<string> = new Set(["Apocalypse"]);

/** Skill types of skills that are not cast by hand, or that may be used in animal form. */
const KEEPS_FORM_TYPES = [
  "InbuiltTrigger",
  "Persistent",
  "Shapeshift",
  "Triggered",
  "UsableWhileShapeshifted",
] as const;

function getFormHint({ id, skillTypes }: SkillDefinition): GrantedSkillFormHint | undefined {
  if (KEEPS_FORM_TYPES.some((type) => skillTypes.includes(type))) return undefined;
  return EFFECT_STAYS_IN_FORM.has(id) ? "leavesFormOnCast" : "leavesForm";
}

const MARTIAL_WEAPONS = [
  "Axe",
  "Bow",
  "Claw",
  "Crossbow",
  "Dagger",
  "Flail",
  "Mace",
  "Quarterstaff",
  "Spear",
  "Sword",
  "Talisman",
] as const;
const RANGED_WEAPONS: ReadonlySet<string> = new Set(["Bow", "Crossbow"]);
const ANY_WEAPON_RE = /^Any (non-Talisman )?(Melee )?Martial Weapon( or Unarmed)?$/;

/** The weapons that allow a skill. Empty if it needs none. */
function getAllowedWeapons(skill: SkillDefinition): string[] {
  const named = [...extractSkillWeapons(skill)].filter(
    (weapon) => weapon === "Unarmed" || MARTIAL_WEAPONS.some((name) => name === weapon),
  );
  const groups = skill.weaponRequirements.flatMap((requirement) => {
    const match = requirement.match(ANY_WEAPON_RE);
    if (!match) return [];
    const [, withoutTalisman, isMelee, withUnarmed] = match;
    return [
      ...MARTIAL_WEAPONS.filter(
        (weapon) =>
          !(withoutTalisman && weapon === "Talisman") &&
          !(isMelee && RANGED_WEAPONS.has(weapon)),
      ),
      ...(withUnarmed ? ["Unarmed"] : []),
    ];
  });
  return [...new Set([...named, ...groups])];
}

/** Without a weapon skill the planner does not know the weapon, so nothing is proven to be missing. */
function getMissingWeapons(skill: SkillDefinition, { weapons }: BuildConditionContext): string[] {
  const allowed = getAllowedWeapons(skill);
  const used = [...MARTIAL_WEAPONS, "Unarmed"].filter((weapon) => weapons.has(weapon));
  return used.length === 0 || used.some((weapon) => allowed.includes(weapon)) ? [] : allowed;
}

/** "Trigger Elemental Expression on Melee Critical Hit" */
const TRIGGER_LINE_RE = /\btrigger\b.*\b(?:on|when)\b/i;
const TRIGGER_TOPICS: readonly (readonly [RegExp, PassiveTopic])[] = [
  [/\bmelee\b/i, "skill.melee"],
  [/\bspells?\b/i, "skill.spell"],
  [/\btotems?\b/i, "skill.totem"],
  [/\bhazards?\b/i, "skill.hazard"],
];

const getTriggerLines = (stats: readonly string[]) =>
  stats.filter((stat) => TRIGGER_LINE_RE.test(stat));

type BuildSkills = ReturnType<typeof collectBuildSkills>;

function collectBuildSkills(
  { tree, buildPlan, catalog }: AssessAscendancyInput,
  view?: ChargeView,
) {
  const { context, slots: profiles } = buildSlotProfiles(buildPlan, catalog, tree, view);
  return {
    skillsById: new Map(catalog.skills.map((skill) => [skill.id, skill])),
    context,
    profiles,
    traits: collectBuildTraits({ buildPlan, catalog }, view),
    focusTags: buildPlan.focusTags,
    chargeGains: getChargeGains({ buildPlan, catalog }),
    slots: [...resolveViewedSlots({ buildPlan, catalog }, view).slots.values()],
  };
}

function assessGrantedSkill(
  stats: readonly string[],
  statIndex: number,
  { grantedSkills }: GeneratedTreeDataset,
  build: BuildSkills,
): AscendancyGrantedSkill | undefined {
  const line = stats[statIndex]!;
  const name = line.match(GRANTS_SKILL_RE)?.[1];
  if (!name) return undefined;
  const skill = build.skillsById.get(grantedSkills?.[line] ?? "");
  if (!skill) {
    return {
      statIndex,
      name,
      slotIds: [],
      matchedGoals: [],
      enables: [],
      usesFromBuild: [],
      missing: { weapons: [], topics: [] },
      isUseful: false,
    };
  }
  const triggers = getTriggerLines(stats).join(" ");
  const others = build.slots.filter((slot) => slot.skill.id !== skill.id);
  const formHint = build.context.hasShapeshiftDamageSkill ? getFormHint(skill) : undefined;
  const slotIds = build.slots
    .filter((slot) => slot.skill.id === skill.id)
    .map(({ slotId }) => slotId);
  const matchedGoals = build.focusTags.filter((tag) => skillMatchesFocusTag(skill, tag));
  const enables = getGainedMechanics(skill.produces, build.chargeGains).filter((mechanic) =>
    others.some(({ consumes }) => consumes.some((entry) => entry.mechanic === mechanic)),
  );
  const usesFromBuild = skill.consumes.filter((mechanic) =>
    others.some(({ produces }) => produces.some((entry) => entry.mechanic === mechanic)),
  );
  const missing = {
    weapons: getMissingWeapons(skill, build.context),
    topics: build.traits.hasSkills
      ? TRIGGER_TOPICS.filter(
          ([re, topic]) => re.test(triggers) && !canUseTopic(topic, build.traits),
        ).map(([, topic]) => topic)
      : [],
  };
  return {
    statIndex,
    name,
    skillId: skill.id,
    slotIds,
    matchedGoals,
    enables,
    usesFromBuild,
    missing,
    isUseful:
      slotIds.length > 0 ||
      (!isMissingSomething(missing) &&
        matchedGoals.length + enables.length + usesFromBuild.length > 0),
    ...(formHint ? { formHint } : {}),
  };
}

const isMissingSomething = ({ weapons, topics }: AscendancyGrantedSkill["missing"]) =>
  weapons.length > 0 || topics.length > 0;

// ---------------------------------------------------------------------------
// Rating
// ---------------------------------------------------------------------------

/** Helps the whole time and costs nothing, just no skill and no goal in particular. */
const isUseful = (rating: PassiveRating) => rating.isGeneral || isLastingDefence(rating);

/**
 * A general stat next to the actual effect says little about an ascendancy notable, e.g. the Movement
 * Speed of "Master at Arms". So it is no answer here, and the entry by hand decides.
 */
const withoutGeneralStats = (verdict: PassiveVerdict): PassiveVerdict =>
  verdict.verdict === "useful" ? { ...verdict, verdict: "unknown" } : verdict;

function getStatus(
  rating: PassiveRating,
  grantedSkills: readonly AscendancyGrantedSkill[],
  openStatIndexes: readonly number[],
  curated: CuratedPassive | undefined,
): AscendancyNodeStatus {
  const status = getBasicStatus(rating.verdict, grantedSkills, openStatIndexes, curated !== undefined);
  // The entry tells when the notable fits, so nothing is left open.
  const answered = status === "open" && curated ? "wouldFit" : status;
  // An entry that replaces the rating says itself whether the notable helps every build.
  const canBeUseful = curated && !curated.keepsRating ? rating.isGeneral : isUseful(rating);
  return canBeUseful && answered !== "fits" ? "useful" : answered;
}

function getBasicStatus(
  { verdict }: PassiveVerdict,
  grantedSkills: readonly AscendancyGrantedSkill[],
  openStatIndexes: readonly number[],
  isCurated: boolean,
): AscendancyNodeStatus {
  // The build already plans with the skill, so it needs the notable.
  if (grantedSkills.some(({ slotIds }) => slotIds.length > 0)) return "fits";
  if (isCurated && verdict !== "unknown") {
    // The entry does not know the weapons of the build, the skill does.
    const isUnusable =
      grantedSkills.length > 0 && grantedSkills.every(({ missing }) => isMissingSomething(missing));
    return isUnusable ? "wouldFit" : verdict;
  }
  if (verdict === "fits") return "fits";
  if (verdict === "partial" || grantedSkills.some(({ isUseful }) => isUseful)) return "partial";
  const usableSkills = grantedSkills.filter(({ missing }) => !isMissingSomething(missing));
  // Everything that a skill could do for the build needs something else.
  if (verdict === "unknown" && usableSkills.length < grantedSkills.length) return "wouldFit";
  // The rest of the notable may lack something, the skill is still there to be judged.
  if (verdict === "unknown" || usableSkills.length > 0) return "open";
  // "Warcries Empower ..." does not help, but "Strikes deal Splash Damage" might.
  return verdict === "noFit" && openStatIndexes.length > 0 ? "open" : verdict;
}

const toNotes = ({ fitsWhen, needs, drawback, sources }: CuratedPassiveNotes): CuratedPassiveNotes => ({
  fitsWhen,
  ...(needs ? { needs } : {}),
  ...(drawback ? { drawback } : {}),
  ...(sources ? { sources } : {}),
});

/**
 * Rates every notable of an ascendancy, no matter which ascendancy the build has. In the order of
 * the tree data. Empty for an unknown ascendancy.
 */
export function assessAscendancyNodes(
  input: AssessAscendancyInput,
  ascendancyName: string,
): AscendancyNodeFit[] {
  const { dataset } = input.tree;
  const { options, tree } = getRatingTree(dataset, ascendancyName);
  if (options.length === 0) return [];

  const ratingInput = { ...input, tree };
  const { fits } = assessPassives(ratingInput);
  const survival = assessSurvival(ratingInput).fits;
  const getVerdict = createPassiveVerdicts({
    ...ratingInput,
    fits,
    survival,
    isAscendancy: true,
  });
  const getBuild = createChargeViews(input, (view) => collectBuildSkills(input, view));
  const chargeGains = getChargeGains(input);
  const named = hasChargeChanges(chargeGains) ? collectBuildTraits(input, "named") : undefined;

  return options.map((option): AscendancyNodeFit => {
    const build = getBuild(option);
    const key = optionKey(option);
    const automatic = {
      verdict: withoutGeneralStats(getVerdict(key)!),
      offense: fits.get(key)!,
      survival: survival.get(key)!,
    };
    const curated = findCuratedPassive(dataset, option.nodeId, option.name, option.choiceId);
    const rating = curated
      ? rateCuratedPassive(curated, option.stats, automatic, {
          traits: build.traits,
          slots: build.profiles,
          focusTags: build.focusTags,
        })
      : automatic;
    const grantedSkills = option.stats.flatMap(
      (_line, index) => assessGrantedSkill(option.stats, index, dataset, build) ?? [],
    );
    const knownSkills = grantedSkills.filter(({ skillId }) => skillId !== undefined);
    // The line of a granted skill, and the one that says what triggers it.
    const isAboutKnownSkill = (index: number) =>
      knownSkills.some(
        ({ statIndex, name }) =>
          statIndex === index ||
          (TRIGGER_LINE_RE.test(option.stats[index]!) && option.stats[index]!.includes(name)),
      );
    const openStatIndexes = parsePassiveStatLines(option.stats, build.context)
      .filter(({ domain, statIndex }) => domain === "unknown" && !isAboutKnownSkill(statIndex))
      .filter(({ statIndex }) => !curated?.lines.includes(option.stats[statIndex]!))
      .map(({ statIndex }) => statIndex);
    return {
      nodeId: option.nodeId,
      ...(option.choiceId !== undefined ? { choiceId: option.choiceId } : {}),
      status: getStatus(rating, grantedSkills, openStatIndexes, curated),
      // An entry by hand has reasons of its own.
      verdict: named
        ? explainTakenCharges(rating.verdict, chargeGains, named)
        : rating.verdict,
      offense: rating.offense,
      survival: rating.survival,
      grantedSkills,
      openStatIndexes,
      ...(curated ? { curated: toNotes(curated) } : {}),
    };
  });
}
