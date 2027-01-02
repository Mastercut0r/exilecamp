import {
  changesChargeGains,
  getGainedMechanics,
  NO_CHARGE_CHANGES,
  type ChargeGains,
} from "./charge-gains.js";
import type { ResolvedBuildSlotMechanics } from "./combo-types.js";
import type { MechanicTag, PassiveNode, SkillDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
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
>;

// Only direct generation. Increased gains, maximums, decay and charge
// conversion require an existing source and cannot establish one. `requires` lists
// everything the build must provide (`collectPassiveTriggers`).
const triggers = [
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
    pattern: /^Gain a Power Charge when you consume an Elemental Infusion$/,
    mechanic: "PowerCharge",
    requires: [INFUSION_USE],
    trigger: "infusion",
  },
] as const;

/** A passive that generates a resource, and what makes it do so. */
export interface PassiveResourceSource {
  readonly id: number;
  readonly name: string;
  readonly localizedName?: LocalizedText;
  readonly trigger: (typeof triggers)[number]["trigger"];
  readonly allocated: boolean;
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

export function findPassiveSource(
  nodes: readonly ProfilePassive[],
  targets: ReadonlySet<MechanicTag>,
  selected: ReadonlySet<string>,
  allocated: ReadonlySet<number>,
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): PassiveResourceSource | undefined {
  // Prefer an allocated source, then a trigger matching the intended style
  // over a generic option like being hit. Never suggest another ascendancy.
  let option: PassiveResourceSource | undefined;
  for (const { mechanic, requires, pattern, trigger } of triggers) {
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
        allocated: owned,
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
 * allocated passives: one of them may supply the charge that another one waits for.
 */
export function collectPassiveTriggers(
  slots: readonly ResolvedBuildSlotMechanics[],
  owned: readonly ProfilePassive[] = [],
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
 * Resources that allocated passives generate with the skills of the build. This is the only place
 * that decides it, for the combo loop, the header, the board and the Support Lab alike (#406).
 * The keys are what you really gain (`ChargeGains`), and so are the `slots`.
 */
export function collectAllocatedResources(
  passives: readonly ProfilePassive[],
  allocatedNodeIds: readonly number[],
  slots: readonly ResolvedBuildSlotMechanics[],
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): ReadonlyMap<MechanicTag, PassiveResourceSource> {
  const allocated = new Set(allocatedNodeIds);
  const owned = passives.filter(({ id }) => allocated.has(id));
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
