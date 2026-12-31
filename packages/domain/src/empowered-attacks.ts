import type { BuildPlan } from "./build-plan-types.js";
import { resolveSlotMechanics } from "./combo-graph.js";
import type { ComboCatalog } from "./combo-types.js";
import type { SkillDefinition } from "./data-types.js";

/** Value of the condition "Empowered Attacks deal ...", as the stat lines spell it. */
export const EMPOWERED_ATTACKS = "Empowered Attacks";

/** Which attacks a skill or support empowers. Without limits these are all attacks. */
interface EmpoweredKind {
  /** The attack needs one of these skill types. */
  readonly anyOf?: readonly string[];
  readonly not?: readonly string[];
  /** Matches a weapon requirement that the attack may be used with. */
  readonly weapon?: RegExp;
}

const MELEE: EmpoweredKind = { anyOf: ["Melee"] };
const SWORD_RE = /^Any .*Martial|Sword/;

/**
 * Only the descriptions say what a skill empowers, e.g. "subsequent Melee Attacks". `null` means
 * spells only. A test checks that every skill of the type `EmpowersOtherSkill` is listed.
 */
export const EMPOWERED_BY_SKILL: Readonly<Record<string, EmpoweredKind | null>> = {
  AncestralCry: { anyOf: ["Strike", "Slam"] },
  AscendancyAlignFate: null,
  Barrage: { anyOf: ["Barrageable"] },
  EchoingStrikes: { anyOf: ["Strike"], weapon: SWORD_RE },
  EmergencyReload: { anyOf: ["CrossbowAmmoSkill"] },
  EternalManaTempest: null,
  FerociousRoar: {},
  FortifyingCry: { anyOf: ["ShieldSkill"] },
  IceTippedArrows: { anyOf: ["Barrageable"], not: ["Sustained"] },
  InfernallCry: MELEE,
  Intimidate: MELEE,
  ManaTempest: null,
  MantraOfDestruction: { ...MELEE, weapon: /^Any .*Martial|Quarterstaff/ },
  PrimalBounty: { anyOf: ["Projectile"] },
  RainOfBlades: { anyOf: ["Projectile"] },
  SeismicCry: { anyOf: ["Slam"] },
  SlicingWinds: { weapon: SWORD_RE },
  TemperWeapon: { ...MELEE, weapon: /^(?!Talisman$)/ },
  TriskelionCascade: null,
  Unleash: null,
  ViperStrike: MELEE,
  WhispersOfTheDamned: {},
  WolfArcticHowl: {},
};

/** Supports that boost the attack they support. Boosted skills count as Empowered. */
export const BOOSTING_SUPPORT_IDS: ReadonlySet<string> = new Set([
  "AncestralAidSupport",
  "AncestralCallSupport",
  "AncestralCallSupportThree",
  "AncestralCallSupportTwo",
  "CrescendoSupportThree",
  "FistOfKalguurSupport",
  "FistOfWarSupport",
  "FistOfWarSupportThree",
  "FistOfWarSupportTwo",
  "SevirasHungerSupport",
  "VampirismSupport",
]);

/** Supports that empower the next attack, whichever it is. */
export const EMPOWERED_BY_SUPPORT: Readonly<Record<string, EmpoweredKind>> = {
  AncestralAdvantageSupport: { anyOf: ["Strike", "Slam"] },
  OverchannelSupport: { not: ["Channel"] },
};

/** Triggered attacks, totems, and Heralds do not count as attacks that the player uses. */
const NOT_USED_TYPES = [
  "NoAttackOrCastTime",
  "Persistent",
  "SummonsTotem",
  "Triggered",
  "UsedByTotem",
];

const isUsedAttack = (types: readonly string[]) =>
  types.includes("Attack") && !NOT_USED_TYPES.some((type) => types.includes(type));

function isEmpoweredBy(
  { skillTypes, secondarySkills = [], weaponRequirements = [] }: SkillDefinition,
  { anyOf, not = [], weapon }: EmpoweredKind,
): boolean {
  // Only the bolts have the types of the shot, the gem itself is the ammunition.
  const types = skillTypes.includes("CrossbowAmmoSkill")
    ? [...skillTypes, ...secondarySkills.flatMap((shot) => shot.skillTypes)]
    : skillTypes;
  return (
    (!anyOf || anyOf.some((type) => types.includes(type))) &&
    !not.some((type) => types.includes(type)) &&
    (!weapon ||
      weaponRequirements.length === 0 ||
      weaponRequirements.some((requirement) => weapon.test(requirement)))
  );
}

export interface EmpoweredSlots {
  /** Slots whose attack is used by the player. */
  readonly attacks: ReadonlySet<string>;
  /** Those of them that something in the build empowers. */
  readonly empowered: ReadonlySet<string>;
}

export function collectEmpoweredSlots(
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): EmpoweredSlots {
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]));
  const supportsById = new Map(
    catalog.supports.map((support) => [support.id, support]),
  );
  const attacks = new Map<string, SkillDefinition>();
  const empowered = new Set<string>();
  const kinds: EmpoweredKind[] = [];
  for (const slot of buildPlan.skillSlots) {
    const resolved = resolveSlotMechanics(slot, skillsById, supportsById);
    if (!resolved) continue;
    const { skill, activeSupports, activeSocketedSkills } = resolved;
    if (isUsedAttack(skill.skillTypes)) attacks.set(slot.id, skill);
    for (const { id } of [skill, ...activeSocketedSkills]) {
      const kind = EMPOWERED_BY_SKILL[id];
      if (kind) kinds.push(kind);
    }
    for (const { id } of activeSupports) {
      const kind = EMPOWERED_BY_SUPPORT[id];
      if (kind) kinds.push(kind);
      if (BOOSTING_SUPPORT_IDS.has(id) && attacks.has(slot.id)) empowered.add(slot.id);
    }
  }
  for (const [slotId, skill] of attacks) {
    if (kinds.some((kind) => isEmpoweredBy(skill, kind))) empowered.add(slotId);
  }
  return { attacks: new Set(attacks.keys()), empowered };
}
