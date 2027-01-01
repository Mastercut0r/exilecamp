import type { ResolvedBuildSlotMechanics } from "./combo-types.js";
import type { MechanicTag, PassiveNode, SkillDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";

/** Trigger for passives that need a skill to use up an Elemental Infusion. */
export const INFUSION_USE = "InfusionUse";

export type ProfilePassive = Pick<
  PassiveNode,
  "id" | "name" | "localizedName" | "stats" | "ascendancyName"
>;

// Only direct generation. Increased gains, maximums, decay and charge
// conversion require an existing source and cannot establish one.
const triggers = [
  {
    pattern: /^Gain \d+ Rage on Melee Hit$/,
    mechanic: "Rage",
    requires: "Melee",
    trigger: "melee",
  },
  {
    pattern: /^Gain \d+ Rage when your Hit Ignites a target$/,
    mechanic: "Rage",
    requires: "Ignite",
    trigger: "ignite",
  },
  {
    pattern: /^Gain \d+ Rage when you summon a Totem$/,
    mechanic: "Rage",
    requires: "Totem",
    trigger: "totem",
  },
  {
    pattern: /^Gain \d+ Rage when you kill a Bleeding Enemy$/,
    mechanic: "Rage",
    requires: "Bleed",
    trigger: "bleed",
  },
  {
    pattern: /^Gain \d+ Rage when Hit by an Enemy$/,
    mechanic: "Rage",
    requires: null,
    trigger: "hit",
  },
  {
    pattern:
      /^Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy$/,
    mechanic: "EnduranceCharge",
    requires: "Stun",
    trigger: "stun",
  },
  {
    pattern: /^Gain a Power Charge when you consume an Elemental Infusion$/,
    mechanic: "PowerCharge",
    requires: INFUSION_USE,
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

export function isProfileResourcePassive(
  node: Pick<PassiveNode, "stats">,
): boolean {
  return node.stats.some((stat) =>
    triggers.some(({ pattern }) => pattern.test(stat)),
  );
}

export function findPassiveSource(
  nodes: readonly ProfilePassive[],
  targets: ReadonlySet<MechanicTag>,
  selected: ReadonlySet<string>,
  allocated: ReadonlySet<number>,
): PassiveResourceSource | undefined {
  // Prefer an allocated source, then a trigger matching the intended style
  // over a generic option like being hit. Never suggest another ascendancy.
  let option: PassiveResourceSource | undefined;
  for (const { mechanic, requires, pattern, trigger } of triggers) {
    if (!targets.has(mechanic) || (requires && !selected.has(requires)))
      continue;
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

/** Which passive triggers the skills can set off. Wished-for tags never count. */
export function collectPassiveTriggers(
  slots: readonly ResolvedBuildSlotMechanics[],
): ReadonlySet<string> {
  const found = new Set<string>();
  for (const { skill, activeSocketedSkills, produces, consumes } of slots) {
    for (const { mechanic } of produces) found.add(mechanic);
    if (consumes.some(({ mechanic }) => mechanic === "Infusion")) found.add(INFUSION_USE);
    for (const used of [skill, ...activeSocketedSkills]) {
      // A warcry can have the melee tag without ever hitting.
      if (isMeleeSkill(used) && used.skillTypes.includes("Hit")) found.add("Melee");
      if (isTotemSkill(used)) found.add("Totem");
    }
  }
  return found;
}

/**
 * Resources that allocated passives generate with the skills of the build. This is the only place
 * that decides it, for the combo loop, the header, the board and the Support Lab alike (#406).
 */
export function collectAllocatedResources(
  passives: readonly ProfilePassive[],
  allocatedNodeIds: readonly number[],
  slots: readonly ResolvedBuildSlotMechanics[],
): ReadonlyMap<MechanicTag, PassiveResourceSource> {
  const allocated = new Set(allocatedNodeIds);
  const owned = passives.filter(({ id }) => allocated.has(id));
  const resources = new Map<MechanicTag, PassiveResourceSource>();
  if (!owned.length) return resources;
  const available = collectPassiveTriggers(slots);
  for (const { mechanic } of triggers) {
    if (resources.has(mechanic)) continue;
    const source = findPassiveSource(owned, new Set([mechanic]), available, allocated);
    if (source) resources.set(mechanic, source);
  }
  return resources;
}
