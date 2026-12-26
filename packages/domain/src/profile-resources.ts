import type { MechanicTag, PassiveNode } from "./data-types.js";

export type ProfilePassive = Pick<
  PassiveNode,
  "id" | "name" | "stats" | "ascendancyName"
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
    requires: null,
    trigger: "infusion",
  },
] as const;

export interface ResourcePlan {
  readonly tag: string;
  readonly stage: "profile" | "skills" | "tree";
  readonly passive?: {
    id: number;
    name: string;
    trigger: (typeof triggers)[number]["trigger"];
    allocated: boolean;
  };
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
): ResourcePlan["passive"] {
  // Prefer an allocated source, then a trigger matching the intended style
  // over a generic option like being hit. Never suggest another ascendancy.
  let option: ResourcePlan["passive"];
  for (const { mechanic, requires, pattern, trigger } of triggers) {
    if (!targets.has(mechanic) || (requires && !selected.has(requires)))
      continue;
    for (const node of nodes) {
      const owned = allocated.has(node.id);
      if (!owned && (option || node.ascendancyName)) continue;
      if (!node.stats.some((stat) => pattern.test(stat))) continue;
      const match = { id: node.id, name: node.name, trigger, allocated: owned };
      if (owned) return match;
      option = match;
    }
  }
  return option;
}
