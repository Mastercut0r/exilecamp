import { planAscendancyPoints, type AscendancyNodeSource } from "./ascendancy-points.js";
import type { BuildPlan } from "./build-plan-types.js";
import {
  changesChargeGains,
  getGainedMechanics,
  NO_CHARGE_CHANGES,
  type ChargeGains,
} from "./charge-gains.js";
import type { ResolvedBuildSlotMechanics } from "./combo-types.js";
import type { MechanicTag, PassiveNode, SkillDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import { getSupportedSkillEffects } from "./support-compatibility.js";

/** Trigger for passives that need a skill to use up an Elemental Infusion. */
export const INFUSION_USE = "InfusionUse";
/** A skill spends Frenzy Charges and another effect of the build supplies them without Rage. */
const FRENZY_USE = "FrenzyUse";
/** A melee hit that only an axe can deal. */
const AXE_MELEE = "AxeMelee";
const BURIED_BLADE = "BuriedBlade";

export type ProfilePassive = Pick<
  PassiveNode,
  "id" | "name" | "localizedName" | "stats" | "ascendancyName"
> &
  // Only the nodes of an ascendancy need these, for its points and options.
  Partial<
    Pick<
      PassiveNode,
      | "kind"
      | "neighbors"
      | "decorative"
      | "unlock"
      | "classVariants"
      | "choices"
      | "choiceRequirement"
      | "freeAllocate"
      | "onePerWeaponSet"
    >
  >;

/** A passive the build has. */
export interface OwnedPassive extends ProfilePassive {
  /** From the ascendancy plan instead of the allocated tree. */
  readonly planned?: true;
}

/** The part of a build that says which passives it has. */
export type PassiveOwner = Partial<Pick<BuildPlan, "ascendancyPlan">> & {
  readonly meta?: Pick<BuildPlan["meta"], "importedNodeIds" | "ascendancyName"> | undefined;
};

// Only direct generation. Increased gains, maximums, decay and charge
// conversion require an existing source and cannot establish one. `requires` lists
// everything the build must provide (`collectPassiveTriggers`). `always` marks the lines
// that need nothing to happen in a fight either. In doubt, leave it out.
const triggers = [
  {
    // Starts without any other source and never stops.
    pattern: /^Regenerate \d+% of your maximum Rage per second$/,
    mechanic: "Rage",
    requires: [],
    trigger: "regeneration",
    always: true,
  },
  {
    pattern: /^Gain \d+ Rage on Melee Hit$/,
    mechanic: "Rage",
    requires: ["Melee"],
    trigger: "melee",
  },
  {
    pattern: /^Gain \d+ Rage when your Hit Ignites a target$/,
    mechanic: "Rage",
    requires: ["Ignite"],
    trigger: "ignite",
  },
  {
    pattern: /^Gain \d+ Rage when you summon a Totem$/,
    mechanic: "Rage",
    requires: ["Totem"],
    trigger: "totem",
  },
  {
    pattern: /^Gain \d+ Rage when you kill a Bleeding Enemy$/,
    mechanic: "Rage",
    requires: ["Bleed"],
    trigger: "bleed",
  },
  {
    pattern: /^Gain \d+ Rage when Hit by an Enemy$/,
    mechanic: "Rage",
    requires: [],
    trigger: "hit",
  },
  {
    // Every character carries a Life Flask, so no skill is needed.
    pattern: /^Gain \d+ Rage when you use a Life Flask$/,
    mechanic: "Rage",
    requires: [],
    trigger: "lifeFlask",
  },
  {
    pattern: /^Gain \d+ Rage on Melee Axe Hit$/,
    mechanic: "Rage",
    requires: [AXE_MELEE],
    trigger: "axe",
  },
  {
    pattern:
      /^Gain \d+ Rage on Melee Hit if you've spent a Frenzy Charge Recently$/,
    mechanic: "Rage",
    requires: ["Melee", FRENZY_USE],
    trigger: "frenzy",
  },
  {
    pattern:
      /^Gain \d+ Rage on Melee Hit while a Buried Blade is in your Presence$/,
    mechanic: "Rage",
    requires: ["Melee", BURIED_BLADE],
    trigger: "buriedBlade",
  },
  {
    pattern:
      /^Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy$/,
    mechanic: "EnduranceCharge",
    requires: ["Stun"],
    trigger: "stun",
  },
  {
    // "Bait and Switch" itself deflects the hit, so no Deflection Rating is needed.
    pattern: /^Deflecting grants a Frenzy Charge if you haven't Deflected Recently$/,
    mechanic: "FrenzyCharge",
    requires: [],
    trigger: "deflect",
  },
  {
    pattern: /^Gain a Power Charge when you consume an Elemental Infusion$/,
    mechanic: "PowerCharge",
    requires: [INFUSION_USE],
    trigger: "infusion",
  },
] as const;

type ResourceTrigger = (typeof triggers)[number];

/** A passive that generates a resource, and what makes it do so. */
export interface PassiveResourceSource {
  readonly id: number;
  readonly name: string;
  readonly localizedName?: LocalizedText;
  readonly trigger: ResourceTrigger["trigger"];
  /** Supplies the resource without any condition. */
  readonly always?: true;
  /** In the tree or the ascendancy plan of the build. */
  readonly allocated: boolean;
  /** Only in the ascendancy plan. */
  readonly planned?: true;
}

export interface ResourcePlan {
  readonly tag: string;
  readonly stage: "profile" | "skills" | "tree";
  readonly passive?: PassiveResourceSource;
}

export function isMeleeSkill({ skillTypes, tags }: SkillDefinition): boolean {
  return skillTypes.includes("Melee") || tags.includes("melee");
}

export function isTotemSkill({ skillTypes, tags, gemType }: SkillDefinition): boolean {
  return (
    tags.includes("totem") ||
    skillTypes.includes("Totem") ||
    skillTypes.includes("SummonsTotem") ||
    gemType === "Totem"
  );
}

/** Passives that generate a resource or change which charges you gain. */
export function isProfileResourcePassive(
  node: Pick<PassiveNode, "stats">,
): boolean {
  return (
    node.stats.some((stat) => triggers.some(({ pattern }) => pattern.test(stat))) ||
    changesChargeGains(node)
  );
}

/** Lines that are a source of charges without naming the type. */
const ANY_CHARGE_RE = /^Grants Thaumaturgical Dynamism$/;

/** Whether the passive itself gives you charges, not only more of them. */
export const isChargeSource = ({ stats }: Pick<PassiveNode, "stats">): boolean =>
  stats.some(
    (stat) =>
      ANY_CHARGE_RE.test(stat) ||
      triggers.some(({ mechanic, pattern }) => mechanic !== "Rage" && pattern.test(stat)),
  );

/** Also the lines of options and of variants for a class or ascendancy. */
function listAllStats({
  stats,
  choices = [],
  classVariants = {},
}: Pick<PassiveNode, "stats" | "choices" | "classVariants">): string[] {
  return [
    ...stats,
    ...choices.flatMap((choice) => choice.stats),
    ...Object.values(classVariants).flatMap((variant) => variant.stats ?? []),
  ];
}

/**
 * The passives to pass as `passives` of a catalog: those of `isProfileResourcePassive`, and every
 * node of an ascendancy that has one. The points of a planned ascendancy depend on all its nodes.
 */
export function selectProfilePassives(nodes: readonly PassiveNode[]): readonly ProfilePassive[] {
  const ascendancies = new Set(
    nodes
      .filter((node) => isProfileResourcePassive({ stats: listAllStats(node) }))
      .flatMap(({ ascendancyName }) => ascendancyName ?? []),
  );
  return nodes.flatMap((node): ProfilePassive[] => {
    const { id, name, localizedName, stats, ascendancyName } = node;
    const base = { id, name, ...(localizedName ? { localizedName } : {}), stats };
    if (!ascendancyName) return isProfileResourcePassive(node) ? [base] : [];
    if (!ascendancies.has(ascendancyName)) return [];
    const {
      kind,
      neighbors,
      decorative,
      unlock,
      classVariants,
      choices,
      choiceRequirement,
      freeAllocate,
      onePerWeaponSet,
    } = node;
    return [
      {
        ...base,
        ascendancyName,
        kind,
        neighbors,
        ...(decorative ? { decorative } : {}),
        ...(unlock ? { unlock } : {}),
        ...(classVariants ? { classVariants } : {}),
        ...(choices ? { choices } : {}),
        ...(choiceRequirement ? { choiceRequirement } : {}),
        ...(freeAllocate ? { freeAllocate } : {}),
        ...(onePerWeaponSet ? { onePerWeaponSet } : {}),
      },
    ];
  });
}

type AscendancyPassive = ProfilePassive & Pick<PassiveNode, "kind" | "neighbors">;
interface AscendancySource extends AscendancyNodeSource {
  readonly getNodeById: (nodeId: number) => AscendancyPassive | undefined;
}
const ASCENDANCY_SOURCES = new WeakMap<readonly ProfilePassive[], AscendancySource>();

function getAscendancySource(passives: readonly ProfilePassive[]): AscendancySource {
  let source = ASCENDANCY_SOURCES.get(passives);
  if (!source) {
    const nodes = passives.filter(
      (node): node is AscendancyPassive =>
        node.ascendancyName !== undefined && node.kind !== undefined && node.neighbors !== undefined,
    );
    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    source = { dataset: { nodes }, getNodeById: (id) => nodesById.get(id) };
    ASCENDANCY_SOURCES.set(passives, source);
  }
  return source;
}

/**
 * The known passives a build has: allocated ones, and those its ascendancy plan pays for. A node
 * with options counts with the chosen one only, and without one not at all. Weapon Masteries are
 * left out, because the planner does not know which skills use their weapon set.
 */
export function collectOwnedPassives(
  passives: readonly ProfilePassive[],
  { meta, ascendancyPlan }: PassiveOwner,
): readonly OwnedPassive[] {
  const allocated = new Set(meta?.importedNodeIds);
  const owned = allocated.size ? passives.filter(({ id }) => allocated.has(id)) : [];
  if (!meta?.ascendancyName || !ascendancyPlan?.picks.length) return owned;
  const { ascendancyName } = meta;
  const source = getAscendancySource(passives);
  const { nodes, choiceIds } = planAscendancyPoints({
    tree: source,
    ascendancyName,
    picks: ascendancyPlan.picks,
  });
  const planned = nodes.flatMap(({ nodeId }): OwnedPassive[] => {
    const known = source.getNodeById(nodeId);
    if (!known || known.onePerWeaponSet || allocated.has(nodeId)) return [];
    const node = resolvePassiveNodeForClass(known, ascendancyName);
    // An option with a node of its own is allocated itself.
    const choice = node.choices?.find(
      ({ id, ownNode }) => !ownNode && id === choiceIds.get(nodeId),
    );
    const { name, localizedName, stats } = choice ?? node;
    return [
      {
        id: nodeId,
        name,
        ...(localizedName ? { localizedName } : {}),
        stats,
        ascendancyName: known.ascendancyName!,
        planned: true,
      },
    ];
  });
  return [...owned, ...planned];
}

/** `allocated` has the IDs of all passives of the build, see `collectOwnedPassives`. */
export function findPassiveSource(
  nodes: readonly OwnedPassive[],
  targets: ReadonlySet<MechanicTag>,
  selected: ReadonlySet<string>,
  allocated: ReadonlySet<number>,
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): PassiveResourceSource | undefined {
  // Prefer an allocated source, then a trigger matching the intended style
  // over a generic option like being hit. Never suggest another ascendancy.
  let option: PassiveResourceSource | undefined;
  for (const resourceTrigger of triggers) {
    const { mechanic, requires, pattern, trigger } = resourceTrigger;
    if (!getGainedMechanics([mechanic], chargeGains).some((gained) => targets.has(gained)))
      continue;
    if (!requires.every((need) => selected.has(need))) continue;
    for (const node of nodes) {
      const owned = allocated.has(node.id);
      if (!owned && (option || node.ascendancyName)) continue;
      if (!node.stats.some((stat) => pattern.test(stat))) continue;
      const match = {
        id: node.id,
        name: node.name,
        ...(node.localizedName ? { localizedName: node.localizedName } : {}),
        trigger,
        ...("always" in resourceTrigger ? { always: resourceTrigger.always } : {}),
        allocated: owned,
        ...(node.planned ? { planned: true as const } : {}),
      };
      if (owned) return match;
      option = match;
    }
  }
  return option;
}

/** The build does not know its weapon. Only a skill that works with nothing but axes proves one. */
function needsAxe({ weaponRequirements }: SkillDefinition): boolean {
  return (
    weaponRequirements.length > 0 && weaponRequirements.every((weapon) => /\bAxes?$/.test(weapon))
  );
}

function createsBuriedBlades({
  skill,
  activeSocketedSkills,
  activeSupports,
}: ResolvedBuildSlotMechanics): boolean {
  const used = [skill, ...activeSocketedSkills];
  return (
    used
      .flatMap((entry) => [entry, ...(entry.secondarySkills ?? [])])
      .some(({ skillTypes }) =>
        skillTypes.some((type) => type === "CreatesBuriedBlades" || type === "BuriedBlade"),
      ) ||
    // E.g. "Blade Eruption", but only where it really supports the skill.
    activeSupports.some(
      (support) =>
        support.addSkillTypes.includes("CreatesBuriedBlades") &&
        used.some((entry) => {
          const { main, secondaryEffectIds } = getSupportedSkillEffects(entry, support);
          return main || secondaryEffectIds.length > 0;
        }),
    )
  );
}

/** "Blood Rage" turns Rage into Frenzy Charges, so its charges cannot be what Rage starts from. */
function suppliesFrenzyWithoutRage({
  skill,
  activeSocketedSkills,
  activeSupports,
  produces,
}: ResolvedBuildSlotMechanics): boolean {
  const needRage = new Set([
    ...[skill, ...activeSocketedSkills].filter((s) => s.consumes.includes("Rage")).map((s) => s.id),
    ...activeSupports.filter((s) => s.addsConsumes.includes("Rage")).map((s) => s.id),
  ]);
  return produces.some(
    ({ mechanic, sources }) =>
      mechanic === "FrenzyCharge" &&
      sources.some(
        (source) => !needRage.has(source.kind === "support" ? source.supportId : source.skillId),
      ),
  );
}

/**
 * Which passive triggers the build can set off. Wished-for tags never count. `owned` are the
 * passives of the build: one of them may supply the charge that another one waits for.
 */
export function collectPassiveTriggers(
  slots: readonly ResolvedBuildSlotMechanics[],
  owned: readonly OwnedPassive[] = [],
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): ReadonlySet<string> {
  const found = new Set<string>();
  let spendsFrenzy = false;
  for (const slot of slots) {
    const { skill, activeSocketedSkills, produces, consumes } = slot;
    for (const { mechanic } of produces) found.add(mechanic);
    if (consumes.some(({ mechanic }) => mechanic === "Infusion")) found.add(INFUSION_USE);
    spendsFrenzy ||= consumes.some(({ mechanic }) => mechanic === "FrenzyCharge");
    if (createsBuriedBlades(slot)) found.add(BURIED_BLADE);
    for (const used of [skill, ...activeSocketedSkills]) {
      // A warcry can have the melee tag without ever hitting.
      if (isMeleeSkill(used) && used.skillTypes.includes("Hit")) {
        found.add("Melee");
        if (needsAxe(used)) found.add(AXE_MELEE);
      }
      if (isTotemSkill(used)) found.add("Totem");
    }
  }
  // No passive needs Rage to generate a charge.
  const suppliesFrenzy = () =>
    slots.some(suppliesFrenzyWithoutRage) ||
    findPassiveSource(
      owned,
      new Set(["FrenzyCharge"]),
      found,
      new Set(owned.map(({ id }) => id)),
      chargeGains,
    ) !== undefined;
  if (spendsFrenzy && suppliesFrenzy()) found.add(FRENZY_USE);
  return found;
}

/**
 * Resources that the passives of the build generate with the skills of the build. This is the only place
 * that decides it, for the combo loop, the header, the board and the Support Lab alike (#406).
 * The keys are what you really gain (`ChargeGains`), and so are the `slots`.
 */
export function collectAllocatedResources(
  owned: readonly OwnedPassive[],
  slots: readonly ResolvedBuildSlotMechanics[],
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): ReadonlyMap<MechanicTag, PassiveResourceSource> {
  const allocated = new Set(owned.map(({ id }) => id));
  const resources = new Map<MechanicTag, PassiveResourceSource>();
  if (!owned.length) return resources;
  const available = collectPassiveTriggers(slots, owned, chargeGains);
  const named = [...new Set(triggers.map(({ mechanic }) => mechanic))];
  for (const mechanic of getGainedMechanics(named, chargeGains)) {
    const source = findPassiveSource(
      owned,
      new Set([mechanic]),
      available,
      allocated,
      chargeGains,
    );
    if (source) resources.set(mechanic, source);
  }
  return resources;
}
