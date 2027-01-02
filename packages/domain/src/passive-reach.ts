import { resolveViewedSlots, type ChargeView } from "./charge-views.js";
import { collectEmpoweredSlots, EMPOWERED_ATTACKS } from "./empowered-attacks.js";
import { MECHANIC_TAGS, type MechanicTag } from "./data-types.js";
import type {
  AssessPassivesInput,
  OffensiveEffectKind,
  ParsedPassiveStatLine,
  PassiveCondition,
  PassiveDamageType,
} from "./passive-fit.js";
import {
  PREVENTS_CONSUMING_INFUSIONS_RE,
  collectTextTraces,
  isInfusionConsumption,
} from "./passive-topic-benefits.js";

/** Things a passive can build on besides damage types and mechanics. */
export const PASSIVE_SKILL_TOPICS = [
  "allies",
  "area",
  "attack",
  "aura",
  "ballista",
  "banner",
  "buriedBlade",
  "channelling",
  "coldInfusion",
  "combo",
  "command",
  "companion",
  "cooldown",
  "damageOverTime",
  "damagingSpell",
  "darkness",
  "detonatable",
  "detonator",
  "duration",
  "empoweredAttack",
  "energy",
  "fireInfusion",
  "fissure",
  "fragment",
  "glory",
  "grenade",
  "hazard",
  "herald",
  "impale",
  "infusion",
  "invocation",
  "lightningInfusion",
  "limitedElemental",
  "melee",
  "metaBuff",
  "minion",
  "moltenFissure",
  "offering",
  "orb",
  "plant",
  "projectile",
  "ranged",
  "remnant",
  "repeatableSpell",
  "sandDisk",
  "shade",
  "slam",
  "spell",
  "stealth",
  "stormOrPlantSpell",
  "strike",
  "totem",
  "trap",
  "warcry",
] as const;
export type PassiveSkillTopic = (typeof PASSIVE_SKILL_TOPICS)[number];

export type PassiveTopic =
  | `damage.${PassiveDamageType}`
  | `mechanic.${MechanicTag}`
  | `skill.${PassiveSkillTopic}`;

const DAMAGE_TYPES = [
  "Physical",
  "Elemental",
  "Cold",
  "Fire",
  "Lightning",
  "Chaos",
] as const satisfies readonly PassiveDamageType[];

export const PASSIVE_TOPICS: readonly PassiveTopic[] = [
  ...DAMAGE_TYPES.map((type) => `damage.${type}` as const),
  ...MECHANIC_TAGS.map((tag) => `mechanic.${tag}` as const),
  ...PASSIVE_SKILL_TOPICS.map((topic) => `skill.${topic}` as const),
];

/** Value of the condition "against Immobilised Enemies". Any of these mechanics meets it. */
export const IMMOBILISED_STATE = "Immobilised";
export const IMMOBILISING_MECHANICS = [
  "Electrocute",
  "Freeze",
  "Pin",
  "Stun",
] as const satisfies readonly MechanicTag[];

// ---------------------------------------------------------------------------
// What the build has
// ---------------------------------------------------------------------------

/**
 * Topics that the skill types do not or not always tell, so the description decides. A test lists
 * every skill and support found this way.
 */
const TOPIC_TEXTS = {
  /** Gains, spends, or scales with Darkness. */
  darkness: /\bdarkness\b/i,
  /**
   * Leaves something behind that Detonator Skills set off: gas, Oil, or explosives. Grenades only
   * with a support, as their fuse sets them off.
   */
  detonatable:
    /\bdetonator\s+skills?\b|\bdetonated\b|\bto\s+be\s+detonatable\b|\b(?:creating|in)\s+oil\b/i,
  /** Inflicts Impale on enemies. Extracting it is something else. */
  impale:
    /\bimpal(?:es?|ing)\s+(?:nearby\s+)?(?:enemies|targets|them)\b|\bto\s+impale\s+on\s+hit\b|\binflict(?:s|ing)?\s+(?:\w+\s+){0,2}impales?\b|\band\s+impale\b/i,
  /** Attacks count as Ambushing without the player entering Stealth. */
  stealth: /\bcounts?\s+as\s+(?:being\s+used|attacking)\s+from\s+stealth\b/i,
} as const satisfies Partial<Record<PassiveSkillTopic, RegExp>>;
type TextTopic = keyof typeof TOPIC_TEXTS;
const TEXT_TOPICS = Object.keys(TOPIC_TEXTS) as TextTopic[];

export interface BuildTraits {
  readonly hasSkills: boolean;
  /**
   * Lower-case skill types and tags of all skills, including the further skills of a gem, socketed
   * skills, and active supports. To claim that something is missing, all of them must lack it.
   */
  readonly traces: ReadonlySet<string>;
  readonly mechanics: ReadonlySet<MechanicTag>;
  /** See `ViewedSlots`. */
  readonly unusableCharges: ReadonlySet<MechanicTag>;
  readonly hasDamagingSpell: boolean;
  /** An Elemental Skill with a Limit, e.g. Orb of Storms. */
  readonly hasLimitedElemental: boolean;
  /** A Spell that can Echo or Repeat. */
  readonly hasRepeatableSpell: boolean;
  /**
   * Something in the build empowers an attack. For a slot: its attack is empowered, or it could be
   * if the build empowers none yet.
   */
  readonly hasEmpoweredAttack: boolean;
  /** From the descriptions of skills, socketed skills, and active supports. */
  readonly textTopics: ReadonlySet<PassiveSkillTopic>;
  /** The traces of every single effect, for bonuses that one effect has to meet on its own. */
  readonly parts: readonly ReadonlySet<string>[];
  /** The same per skill slot. */
  readonly slots: ReadonlyMap<string, BuildTraits>;
}

const EMPTY_SLOTS: ReadonlyMap<string, BuildTraits> = new Map();

export function collectBuildTraits(
  { buildPlan, catalog }: Pick<AssessPassivesInput, "buildPlan" | "catalog">,
  view?: ChargeView,
): BuildTraits {
  const { slots: resolvedSlots, unusableCharges } = resolveViewedSlots({ buildPlan, catalog }, view);
  const traces = new Set<string>();
  const mechanics = new Set<MechanicTag>();
  const slots = new Map<string, BuildTraits>();
  const { attacks, empowered } = collectEmpoweredSlots(buildPlan, catalog);
  const empoweredSlotIds = empowered.size > 0 ? empowered : attacks;

  for (const slot of buildPlan.skillSlots) {
    const resolved = resolvedSlots.get(slot.id);
    if (!resolved) continue;
    const slotTraces = new Set<string>();
    const slotMechanics = new Set(
      [...resolved.produces, ...resolved.consumes].map((m) => m.mechanic),
    );
    let hasDamagingSpell = false;
    let hasLimitedElemental = false;
    let hasRepeatableSpell = false;
    const added = resolved.activeSupports.flatMap((support) => [
      ...support.tags,
      ...support.addSkillTypes,
    ]);
    const keepsInfusions = resolved.activeSupports.some(({ description }) =>
      PREVENTS_CONSUMING_INFUSIONS_RE.test(description),
    );
    const slotParts: ReadonlySet<string>[] = [];
    const parts = [resolved.skill, ...resolved.activeSocketedSkills].flatMap(
      (skill) => [
        {
          ...skill,
          types: [
            ...skill.skillTypes,
            ...skill.tags,
            ...collectTextTraces(skill).filter(
              (trace) => !keepsInfusions || !isInfusionConsumption(trace),
            ),
          ],
        },
        ...(skill.secondarySkills ?? []).map((secondary) => ({
          ...secondary,
          types: secondary.skillTypes,
        })),
      ],
    );
    for (const { types, skillParts = [] } of parts) {
      const own = new Set(
        [
          ...types,
          ...added,
          ...skillParts.flatMap((part) =>
            (part.physicalConversion ?? []).map(({ element }) => element),
          ),
        ].map((type) => type.toLowerCase()),
      );
      slotParts.push(own);
      for (const type of own) slotTraces.add(type);
      hasDamagingSpell ||=
        own.has("spell") &&
        ["hit", "damage", "damageovertime"].some((type) => own.has(type));
      hasLimitedElemental ||=
        own.has("limit") && ["cold", "fire", "lightning"].some((type) => own.has(type));
      hasRepeatableSpell ||=
        own.has("spell") && ["cascadable", "multicastable"].some((type) => own.has(type));
    }
    const descriptions = [
      resolved.skill,
      ...resolved.activeSocketedSkills,
      ...resolved.activeSupports,
    ].map(({ description }) => description);
    const textTopics = new Set(
      TEXT_TOPICS.filter((topic) => descriptions.some((text) => TOPIC_TEXTS[topic].test(text))),
    );
    for (const type of slotTraces) traces.add(type);
    for (const mechanic of slotMechanics) mechanics.add(mechanic);
    slots.set(slot.id, {
      hasSkills: true,
      traces: slotTraces,
      mechanics: slotMechanics,
      unusableCharges,
      hasDamagingSpell,
      hasLimitedElemental,
      hasRepeatableSpell,
      hasEmpoweredAttack: empoweredSlotIds.has(slot.id),
      textTopics,
      parts: slotParts,
      slots: EMPTY_SLOTS,
    });
  }
  return {
    hasSkills: slots.size > 0,
    traces,
    mechanics,
    unusableCharges,
    hasDamagingSpell: [...slots.values()].some((s) => s.hasDamagingSpell),
    hasLimitedElemental: [...slots.values()].some((s) => s.hasLimitedElemental),
    hasRepeatableSpell: [...slots.values()].some((s) => s.hasRepeatableSpell),
    hasEmpoweredAttack: empowered.size > 0,
    textTopics: new Set([...slots.values()].flatMap((s) => [...s.textTopics])),
    parts: [...slots.values()].flatMap(({ parts }) => parts),
    slots,
  };
}

/** Any of these skill types or tags means that the build can use the topic. */
const SKILL_TOPIC_TRACES: Readonly<
  Record<
    Exclude<
      PassiveSkillTopic,
      | "damagingSpell"
      | "empoweredAttack"
      | "limitedElemental"
      | "metaBuff"
      | "repeatableSpell"
      | "stormOrPlantSpell"
    >,
    readonly string[]
  >
> = {
  allies: [],
  area: ["area"],
  attack: ["attack"],
  aura: ["aura"],
  ballista: ["totemsareballistae"],
  banner: ["banner"],
  buriedBlade: ["buriedblade", "createsburiedblades"],
  channelling: ["channel", "channelled", "channelling"],
  coldInfusion: ["consumes cold infusion"],
  /** Skills that use up Combo. Strikes build it for them. */
  combo: ["combostacking"],
  command: ["command", "commandableminion", "commandsminions"],
  companion: ["companion", "createscompanion", "createspackcompanion"],
  cooldown: ["cooldown", "dynamiccooldown"],
  // Fire damage can ignite.
  damageOverTime: ["damageovertime", "degenonlyspelldamage", "fire"],
  // Attacks from Stealth spend it, and ascendancies grant it without a skill.
  darkness: ["grantsstealth"],
  detonatable: ["createsgascloud"],
  detonator: ["detonator"],
  duration: ["duration", "auraduration"],
  energy: ["generatesenergy"],
  fireInfusion: ["consumes fire infusion"],
  fissure: ["createsfissure"],
  fragment: ["fragment", "icefragment"],
  /** Skills that spend Glory. Banners do so with their second skill. */
  glory: ["cangainglory"],
  grenade: ["grenade"],
  hazard: ["hazard"],
  herald: ["herald"],
  impale: [],
  /** Skills that consume infusions. Creating them alone gains nothing. */
  infusion: ["consumesinfusion"],
  invocation: ["invocation"],
  lightningInfusion: ["consumes lightning infusion"],
  melee: ["melee", "meleesingletarget"],
  minion: [
    "minion",
    "createsminion",
    "createsskeletonminion",
    "createsundeadminion",
    "createsdemonminion",
    "commandableminion",
    "commandsminions",
    "golem",
  ],
  moltenFissure: ["molten fissure"],
  offering: ["offering"],
  orb: ["orb"],
  plant: ["plant"],
  projectile: ["projectile"],
  ranged: ["rangedattack", "bow", "crossbowskill", "projectile"],
  /** Creates objects that the player walks over, e.g. Elemental Infusions. */
  remnant: ["generatesremnants"],
  sandDisk: ["createssanddisk"],
  shade: ["createsshades"],
  slam: ["slam"],
  spell: ["spell"],
  stealth: ["grantsstealth"],
  strike: ["strike"],
  totem: [
    "totem",
    "summonstotem",
    "summonsattacktotem",
    "totemsareballistae",
    "usedbytotem",
  ],
  trap: ["throwstrap"],
  warcry: ["warcry"],
};

/** Damage that causes a mechanic by itself, even if no skill is built around it. */
const NATIVE_MECHANIC_TRACES: Readonly<
  Partial<Record<MechanicTag, readonly string[]>>
> = {
  Chill: ["cold"],
  Freeze: ["cold"],
  Ignite: ["fire"],
  Shock: ["lightning"],
  Stun: ["hit"],
  Rage: ["consumesrage"],
  EnduranceCharge: ["skillconsumesendurancechargesonuse"],
  FrenzyCharge: ["skillconsumesfrenzychargesonuse"],
  PowerCharge: ["skillconsumespowerchargesonuse"],
  Curse: ["appliescurse", "hex"],
  Corpse: ["cantargetunusablecorpse", "targetsdestructiblecorpses"],
  ArmourBreak: ["nondamagearmourbreak", "consumesfullybrokenarmour"],
  Maim: ["appliesmaim"],
  Parried: ["appliesparried"],
};

/** False only if nothing in the build has anything to do with the topic. */
export function canUseTopic(topic: PassiveTopic, build: BuildTraits): boolean {
  const { traces, mechanics } = build;
  const hasAny = (types: readonly string[]) =>
    types.some((type) => traces.has(type));
  const [group, value] = topic.split(".") as [string, string];

  if (group === "mechanic") {
    const mechanic = value as MechanicTag;
    if (build.unusableCharges.has(mechanic)) return false;
    return (
      mechanics.has(mechanic) ||
      traces.has(value.toLowerCase()) ||
      hasAny(NATIVE_MECHANIC_TRACES[mechanic] ?? [])
    );
  }
  if (group === "damage") {
    if (value === "Elemental") return hasAny(["cold", "fire", "lightning"]);
    // Attacks start with the physical damage of the weapon.
    return hasAny(
      value === "Physical" ? ["physical", "attack"] : [value.toLowerCase()],
    );
  }
  const skillTopic = value as PassiveSkillTopic;
  if (skillTopic === "damagingSpell") return build.hasDamagingSpell;
  if (skillTopic === "empoweredAttack") return build.hasEmpoweredAttack;
  if (skillTopic === "limitedElemental") return build.hasLimitedElemental;
  if (skillTopic === "repeatableSpell") return build.hasRepeatableSpell;
  if (skillTopic === "stormOrPlantSpell") {
    return build.parts.some((part) => part.has("spell") && (part.has("storm") || part.has("plant")));
  }
  if (skillTopic === "metaBuff") {
    // Meta Skills that stay active, e.g. Cast on Critical. Pounce is a Meta Skill too, but no buff.
    return build.slots.size > 0
      ? [...build.slots.values()].some((slot) => canUseTopic(topic, slot))
      : traces.has("meta") && traces.has("hasreservation");
  }
  if (skillTopic === "allies") {
    return (["minion", "companion", "totem"] as const).some((ally) =>
      hasAny(SKILL_TOPIC_TRACES[ally]),
    );
  }
  return (
    hasAny(SKILL_TOPIC_TRACES[skillTopic]) ||
    build.textTopics.has(skillTopic) ||
    (skillTopic === "damageOverTime" &&
      (["Bleed", "Poison", "Ignite"] as const).some((m) => mechanics.has(m)))
  );
}

// ---------------------------------------------------------------------------
// What a stat line builds on
// ---------------------------------------------------------------------------

/**
 * The stat parser sees a damage type or a mechanic in these lines, but they do not boost it:
 * conversions, "Deal no ... Damage", parried hits, and effects of enemies' hits on the player.
 */
const NOT_A_BOOST_RE =
  /\bconvert(?:s|ed)?\b|\bdeals?\s+no\b|\bhits\s+taken\b|\byour\s+heavy\s+stun\s+buildup\b|\bparrying\b/i;
/** Damage that does not come from the skills themselves, so their damage types do not matter. */
const OWN_DAMAGE_RE = /\bexplode\b|\badds\s+\d+\s+to\s+\d+\b/i;
/** Rage strengthens attacks by itself, no skill has to use it. */
const GRANTS_RAGE_RE = /\b(?:gain|regenerate)\s+\d+\s+rage\b/i;
/** The passive causes the mechanic itself, e.g. "Attacks have 10% chance to Maim on Hit". */
const GRANTS_MECHANIC_RE = /\bchance\s+to\s+(?:\w+\s+){1,3}on\s+hit\b/i;
const SPELL_SUBJECT_RE =
  /\b(?:fire|cold|lightning|chaos|physical|echoed|triggered)\s+spells?\b/i;

const ALLIES_RE = /\ballies\s+in\s+your\s+presence\b/i;

const SKILL_SUBJECT_RULES: readonly (readonly [RegExp, PassiveSkillTopic])[] = [
  [/\bsand\s+disks?\b/i, "sandDisk"],
  [/\bplant\s+skills?\b/i, "plant"],
  [/\bgrenades?\b/i, "grenade"],
  [/\bhazards?\b/i, "hazard"],
  [/\bbanner\s+skills?\b|\bbanner\s+expires\b/i, "banner"],
  [/\boffering\s+skills?\b/i, "offering"],
  [/\bballista\s+skills?\b/i, "ballista"],
  [/\bfragment\s+skills?\b/i, "fragment"],
  [/\bherald\s+skills?\b/i, "herald"],
  [/\bwarcr(?:y|ies|ied)\b/i, "warcry"],
  [/\btraps?\b/i, "trap"],
  [/\bremnants?\b(?<!\binfusion\s+remnants)/i, "remnant"],
  [/\belemental\s+infusions?\b|\binfusion\s+remnants\b/i, "infusion"],
  [/\bmaximum\s+cold\s+infusions\b/i, "coldInfusion"],
  [/\bmaximum\s+fire\s+infusions\b/i, "fireInfusion"],
  [/\bmaximum\s+lightning\s+infusions\b/i, "lightningInfusion"],
  [/\bglory\b/i, "glory"],
  [/(?<!\bmolten\s+)\bfissures?\b/i, "fissure"],
  [/\bmolten\s+fissures?\b/i, "moltenFissure"],
  [/\bshades?\b/i, "shade"],
  [/\bdarkness\b/i, "darkness"],
  [/\binvocat(?:ion|ed)\s+(?:skills|spells)\b|\binvoked\s+spells\b/i, "invocation"],
  [/\bmeta\s+skills\s+gain\b.*\benergy\b|\benergy\s+spent\b/i, "energy"],
  [/\bmeta\s+skills\s+have\b.*\breservation\b/i, "metaBuff"],
  [/\baura\s+skills\b|\baura\s+buffs\b/i, "aura"],
  [/\borb\s+skills\b/i, "orb"],
  [/\bburied\s+blades?\b/i, "buriedBlade"],
];

/** Lines that say what they are for, even if the planner cannot tell what they are worth. */
export const namesSkillTopic = (lower: string): boolean =>
  !ALLIES_RE.test(lower) && SKILL_SUBJECT_RULES.some(([re]) => re.test(lower));

/** Topic of a skill type that PoB2 names as a requirement. */
const TOPIC_BY_SKILL_TYPE: ReadonlyMap<string, PassiveSkillTopic> = new Map(
  (
    [
      "area",
      "attack",
      "ballista",
      "banner",
      "channelling",
      "companion",
      "grenade",
      "hazard",
      "herald",
      "minion",
      "slam",
      "spell",
      "warcry",
    ] as const
  ).flatMap((topic) =>
    SKILL_TOPIC_TRACES[topic].map((type) => [type, topic] as const),
  ),
);

const CHARGE_RULES: readonly (readonly [RegExp, MechanicTag])[] = [
  [/\bendurance\b[^.]*\bcharge/i, "EnduranceCharge"],
  [/\bfrenzy\b[^.]*\bcharge/i, "FrenzyCharge"],
  [/\bpower\b[^.]*\bcharge/i, "PowerCharge"],
  [/\bevery\s+(?:\w+\s+)?rage\b/i, "Rage"],
];

/** Things the rating does not know about, so it cannot tell whether the build has them. */
const UNRATED_SUBJECT_RE =
  /\b(?:detonator\s+skills|archon\s+buffs?|(?:jagged|blood|chilled|shocked|ignited)\s+ground|storm\s+and\s+plant\s+spells|thorns|ancestrally\s+boosted\s+attacks|consuming\s+heat|per\s+combo\s+consumed|opening\s+blows)\b/i;

export function isMechanicTag(value: string | undefined): value is MechanicTag {
  return (MECHANIC_TAGS as readonly (string | undefined)[]).includes(value);
}

/** Topics that can stand in for each other: the build needs only one of them. */
export type TopicGroup = readonly PassiveTopic[];

export const canUseAny = (group: TopicGroup, build: BuildTraits) =>
  group.some((topic) => canUseTopic(topic, build));

/** Topics of a condition that stands for something the build has or lacks. Any one meets it. */
export function getConditionTopics(condition: PassiveCondition): TopicGroup {
  switch (condition.kind) {
    case "minion":
    case "totem":
    case "companion":
      return [`skill.${condition.kind}`];
    case "state":
      if (condition.value === EMPOWERED_ATTACKS) return ["skill.empoweredAttack"];
      if (condition.value === IMMOBILISED_STATE) {
        return IMMOBILISING_MECHANICS.map((m) => `mechanic.${m}` as const);
      }
      return isMechanicTag(condition.value)
        ? [`mechanic.${condition.value}`]
        : [];
    default:
      return [];
  }
}

/** What a passive does for creatures and totems may still depend on something else. */
const CREATURE_SUBJECT_RULES: readonly (readonly [RegExp, PassiveTopic])[] = [
  [/\bcommand\s+skills?\b/i, "skill.command"],
  [/\bofferings?\b/i, "skill.offering"],
  [/\bevery\s+(?:\w+\s+)?rage\b/i, "mechanic.Rage"],
];

/** When a line works, e.g. "8% increased Damage for each time you've Warcried Recently". */
const CIRCUMSTANCE_RE = /\b(?:while|if|when|whenever|after|for\s+(?:each|every)|per)\b[^,]*/gi;

interface LineTopics {
  /** Everything the line builds on, as far as the planner can tell. One topic of each is enough. */
  readonly groups: readonly TopicGroup[];
  /** Topics that only say when the line works. Another skill of the build may take care of them. */
  readonly shared: ReadonlySet<PassiveTopic>;
  /** Groups that only repeat a condition of the line. */
  readonly conditional: ReadonlySet<TopicGroup>;
}

const NO_TOPICS: LineTopics = {
  groups: [],
  shared: new Set(),
  conditional: new Set(),
};

/** Bonuses that also help spells without damage. */
const HARMLESS_SPELL_BONUSES: ReadonlySet<OffensiveEffectKind> = new Set([
  "areaOfEffect",
  "attackAndCastSpeed",
  "castSpeed",
  "cooldown",
  "duration",
  "skillSpeed",
  "topic",
]);

/** Per parsed line, which exists only once. The rating reads all of them for every change. */
const LINE_TOPICS_CACHE = new WeakMap<
  ParsedPassiveStatLine["scope"],
  Map<string, LineTopics>
>();

function getLineTopics(line: ParsedPassiveStatLine, build: BuildTraits): LineTopics {
  let cache = LINE_TOPICS_CACHE.get(line.scope);
  if (!cache) {
    cache = new Map();
    LINE_TOPICS_CACHE.set(line.scope, cache);
  }
  // Headings add conditions, and the topics of spells depend on the build.
  const key = [
    line.raw,
    build.traces.has("spell"),
    ...line.conditions.map(({ kind, value }) => `${kind}:${value}`),
  ].join("|");
  let topics = cache.get(key);
  if (!topics) {
    topics = readLineTopics(line, build);
    cache.set(key, topics);
  }
  return topics;
}

function readLineTopics(line: ParsedPassiveStatLine, build: BuildTraits): LineTopics {
  /** What remains is about the skill that gains from the line. */
  const subject = line.lower.replace(CIRCUMSTANCE_RE, "");
  const groups = getTopicGroups(line, build);
  const conditionTopics = new Set<PassiveTopic>(
    line.conditions.flatMap(getConditionTopics),
  );
  // Not a circumstance: the empowered attack itself gains from the line.
  conditionTopics.delete("skill.empoweredAttack");
  const shared = new Set(conditionTopics);
  for (const [re, topic] of SKILL_SUBJECT_RULES) {
    if (re.test(line.lower) && !re.test(subject)) shared.add(`skill.${topic}`);
  }
  // "Consuming Glory grants you ...": the attacks that gain from it need no Glory themselves.
  if (/^consuming\s+glory\b/i.test(subject)) shared.add("skill.glory");
  // "Your Warcries cause your Molten Fissures to Aftershock"
  if (/^your\s+warcries\s+cause\s+your\b/i.test(subject)) shared.add("skill.warcry");
  if (!/\btotems?\b/i.test(subject)) shared.add("skill.totem");
  if (!/\bofferings?\b/i.test(subject)) shared.add("skill.offering");
  const conditional = new Set(
    groups.filter((group) => group.every((topic) => conditionTopics.has(topic))),
  );
  return { groups, shared, conditional };
}

/** Empty if the planner cannot tell. The build needs one topic of each group. */
function getTopicGroups(
  line: ParsedPassiveStatLine,
  build: BuildTraits,
): TopicGroup[] {
  const { lower, scope, offensiveEffects } = line;
  const forCreature = (topic: PassiveTopic): TopicGroup[] => [
    [topic],
    ...CREATURE_SUBJECT_RULES.filter(([re]) => re.test(lower)).map(
      ([, other]) => [other],
    ),
  ];
  // For allies nothing else matters, e.g. not whether a skill deals the damage type.
  if (ALLIES_RE.test(lower)) return [["skill.allies"]];
  if (
    line.target === "minion" ||
    line.target === "totem" ||
    line.target === "companion"
  ) {
    return forCreature(`skill.${line.target}`);
  }
  if (/\btotems?\b/i.test(lower)) return forCreature("skill.totem");

  const spellTopic: PassiveTopic = build.traces.has("spell")
    ? "skill.damagingSpell"
    : "skill.spell";
  const topics = new Set<PassiveTopic>();
  // A spell without damage still gains from a larger area.
  const spellSubject: PassiveTopic =
    offensiveEffects.length > 0 &&
    offensiveEffects.every(({ kind }) => HARMLESS_SPELL_BONUSES.has(kind))
      ? "skill.spell"
      : spellTopic;
  if (scope.requiresSpell || SPELL_SUBJECT_RE.test(lower)) topics.add(spellSubject);
  const toGroups = (): TopicGroup[] => [...topics].map((topic) => [topic]);
  if (NOT_A_BOOST_RE.test(lower)) return toGroups();

  if (scope.requiresAttack) topics.add("skill.attack");
  if (scope.requiresMelee) topics.add("skill.melee");
  for (const [re, topic] of SKILL_SUBJECT_RULES) {
    if (re.test(lower)) topics.add(`skill.${topic}`);
  }
  for (const type of scope.skillTypes) {
    const topic = TOPIC_BY_SKILL_TYPE.get(type.toLowerCase());
    if (topic) topics.add(topic === "spell" ? spellSubject : `skill.${topic}`);
  }
  const anyOf: TopicGroup[] = [];
  for (const condition of line.conditions) {
    const conditionTopics = getConditionTopics(condition);
    if (conditionTopics.length > 1) anyOf.push(conditionTopics);
    else for (const topic of conditionTopics) topics.add(topic);
  }
  if (OWN_DAMAGE_RE.test(lower)) return [...toGroups(), ...anyOf];

  /** Boosted mechanics, e.g. "Duration of Ignite, Shock and Chill": one is enough. */
  const boosted = new Set<PassiveTopic>();
  for (const effect of offensiveEffects) {
    switch (effect.kind) {
      case "attackSpeed":
        topics.add("skill.attack");
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "attackDamage":
      case "attackAreaDamage":
      case "attackAreaOfEffect":
      case "accuracy":
        topics.add("skill.attack");
        break;
      case "spellDamage":
        topics.add(spellTopic);
        break;
      case "castSpeed":
        topics.add("skill.spell");
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "meleeDamage":
        topics.add("skill.melee");
        break;
      case "rangedDamage":
        topics.add("skill.ranged");
        break;
      case "projectileDamage":
      case "projectile":
        topics.add("skill.projectile");
        break;
      case "areaDamage":
      case "areaOfEffect":
        topics.add("skill.area");
        break;
      case "damageOverTime":
      case "cooldown":
      case "duration":
      case "warcry":
      case "herald":
      case "strike":
      case "slam":
      case "channelling":
        topics.add(`skill.${effect.kind}`);
        break;
      case "damageType":
      case "penetration":
      case "skillLevel":
      case "attackAndCastSpeed":
        if (effect.damageType) topics.add(`damage.${effect.damageType}`);
        break;
      case "extraDamage":
        if (effect.sourceDamageType) {
          topics.add(`damage.${effect.sourceDamageType}`);
        }
        break;
      case "mechanic":
        if (
          effect.mechanic &&
          !effect.mechanic.endsWith("Charge") &&
          !GRANTS_MECHANIC_RE.test(lower) &&
          !(effect.mechanic === "Rage" && GRANTS_RAGE_RE.test(lower))
        ) {
          boosted.add(`mechanic.${effect.mechanic}`);
        }
        break;
      case "mark":
        topics.add("mechanic.Mark");
        break;
      case "curse":
        topics.add("mechanic.Curse");
        break;
      case "genericDamage":
      case "skillSpeed":
      case "crit":
      case "topic":
        break;
    }
  }
  if (offensiveEffects.length > 0) {
    // The parser only sees the last one in "Endurance, Frenzy and Power Charge".
    for (const [re, mechanic] of CHARGE_RULES) {
      if (re.test(lower)) boosted.add(`mechanic.${mechanic}`);
    }
  }
  // What a condition already asks for is no alternative.
  const alternatives = [...boosted].filter((topic) => !topics.has(topic));
  return [
    ...toGroups(),
    ...anyOf,
    ...(alternatives.length > 0 ? [alternatives] : []),
  ];
}

// ---------------------------------------------------------------------------
// Which skills a line reaches
// ---------------------------------------------------------------------------

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** A stat line with everything needed to tell which skills it reaches. */
export interface PassiveSentence {
  readonly line: ParsedPassiveStatLine;
  /** All stat lines of the sentence. */
  readonly statIndexes: readonly number[];
  /** With the rest of the sentence when the data splits it over two lines. */
  readonly text: string;
  /** Any of its stat lines boosts skills, even if the heading alone does not. */
  readonly isOffensive: boolean;
  /** Something the line depends on and the planner knows nothing about. */
  readonly unratedSubject: string | undefined;
  /** The build needs one topic of each group. */
  readonly topicGroups: readonly TopicGroup[];
  readonly topics: readonly PassiveTopic[];
  /** Topics that any skill of the build may bring, not only the one that gains from the line. */
  readonly sharedTopics: ReadonlySet<PassiveTopic>;
  /** Groups that only repeat a condition of the line. */
  readonly conditionalGroups: ReadonlySet<TopicGroup>;
}

/** "..., up to" has to go on, even if the next line starts with a number. */
const UNFINISHED_LINE_RE = /\bup\s+to$/i;

/** Whether the line goes on with the sentence of the line before. */
export function isContinuation(stats: readonly string[], statIndex: number): boolean {
  const stat = stats[statIndex];
  const previous = stats[statIndex - 1];
  return (
    stat !== undefined &&
    previous !== undefined &&
    (/^[a-z]/.test(stat) || UNFINISHED_LINE_RE.test(previous.trimEnd()))
  );
}

/** The whole sentence of a stat line, as the data splits some over two lines. */
export function getSentenceText(stats: readonly string[], statIndex: number): string {
  let start = statIndex;
  while (isContinuation(stats, start)) start -= 1;
  let end = statIndex + 1;
  while (isContinuation(stats, end)) end += 1;
  return stats.slice(start, end).join(" ");
}

export interface PassiveStatSentence {
  /** The line that the sentence starts with. */
  readonly statIndex: number;
  /** The whole sentence. Also the key in `statEffects`. */
  readonly text: string;
  /** "Unarmed Attacks ... have:" */
  readonly isHeading: boolean;
}

/**
 * The sentences of a passive, for the data and all ratings alike. Every line below a heading such as
 * "Storm and Plant Spells:" stands on its own, even if it starts in lower case.
 */
export function splitStatSentences(stats: readonly string[]): PassiveStatSentence[] {
  const sentences: PassiveStatSentence[] = [];
  let isBelowHeading = false;
  for (const [statIndex, stat] of stats.entries()) {
    if (!isBelowHeading && isContinuation(stats, statIndex)) continue;
    const isHeading = stat.trimEnd().endsWith(":");
    isBelowHeading ||= isHeading;
    sentences.push({
      statIndex,
      text: isBelowHeading ? stat : getSentenceText(stats, statIndex),
      isHeading,
    });
  }
  return sentences;
}

/** `lines` are the parsed `stats`, with the conditions of their headings. */
export function analyzePassiveSentences(
  stats: readonly string[],
  lines: readonly ParsedPassiveStatLine[],
  build: BuildTraits,
): PassiveSentence[] {
  const offensive = new Set(
    lines
      .filter(({ offensiveEffects }) => offensiveEffects.length > 0)
      .map(({ statIndex }) => statIndex),
  );
  /** "Skills used by Overgrown Totems have:" holds for every line below it. */
  let heading: ParsedPassiveStatLine | undefined;
  const sentences = lines
    .filter(({ statIndex }) => !isContinuation(stats, statIndex))
    .map((line): PassiveSentence => {
      const statIndexes = [line.statIndex];
      while (isContinuation(stats, statIndexes.at(-1)! + 1)) {
        statIndexes.push(statIndexes.at(-1)! + 1);
      }
      const text = getSentenceText(stats, line.statIndex);
      const {
        groups: ownGroups,
        shared,
        conditional,
      } = line.domain === "unknown" ? NO_TOPICS : getLineTopics(line, build);
      const groups =
        heading && line.domain !== "unknown"
          ? [...getLineTopics(heading, build).groups, ...ownGroups]
          : ownGroups;
      const subjects = heading ? `${heading.raw} ${text}` : text;
      if (line.raw.trimEnd().endsWith(":")) heading = line;
      return {
        line,
        statIndexes,
        text,
        isOffensive: statIndexes.some((index) => offensive.has(index)),
        unratedSubject: line.conditions.some(({ state }) => state !== "met")
          ? undefined
          : subjects.match(UNRATED_SUBJECT_RE)?.[0],
        topicGroups: groups,
        topics: unique(groups.flat()),
        sharedTopics: shared,
        conditionalGroups: conditional,
      };
    });

  // A passive that grants Rage itself needs no skill for it, only what brings the Rage.
  const source = sentences.find(({ line }) => GRANTS_RAGE_RE.test(line.lower));
  if (!source) return sentences;
  return sentences.map((entry) => {
    if (!entry.topics.includes("mechanic.Rage")) return entry;
    const own = entry.topicGroups.flatMap((group): TopicGroup[] => {
      if (!group.includes("mechanic.Rage")) return [group];
      const others = group.filter((topic) => topic !== "mechanic.Rage");
      return others.length > 0 ? [others] : [];
    });
    const topicGroups = [...own, ...source.topicGroups];
    return {
      ...entry,
      topicGroups,
      topics: unique(topicGroups.flat()),
      sharedTopics: new Set([
        ...entry.sharedTopics,
        ...source.topics.filter((topic) => !own.flat().includes(topic)),
      ]),
    };
  });
}

/** "Skills that have consumed a Frenzy Charge ...": here the skill itself has to do it. */
const CONSUMING_SKILL_RE = /\bskills\s+that\s+(?:have\s+consumed|consume)\b/i;

/**
 * Whether the line is made for this skill. Mechanics and circumstances may come from any other
 * skill. Whether its conditions are met is a different question.
 */
export function reachesSlot(
  { line, topicGroups, sharedTopics, conditionalGroups, unratedSubject }: PassiveSentence,
  slotId: string,
  build: BuildTraits,
): boolean {
  const slot = build.slots.get(slotId);
  if (!slot || unratedSubject) return false;
  const consumesItself = CONSUMING_SKILL_RE.test(line.lower);
  const traitsFor = (topic: PassiveTopic) =>
    (topic.startsWith("skill.") && !sharedTopics.has(topic)) ||
    (topic.startsWith("mechanic.") && consumesItself)
      ? slot
      : build;
  return topicGroups.every(
    (group) =>
      conditionalGroups.has(group) ||
      group.some((topic) => canUseTopic(topic, traitsFor(topic))),
  );
}

// ---------------------------------------------------------------------------
// What a line strengthens
// ---------------------------------------------------------------------------

/** When a line works, or against whom. What it names there is not what it strengthens. */
const DEPENDS_ON_RE =
  /\b(?:while|if|when|whenever|after|for\s+(?:each|every)|per|every|against|that\s+have)\b[^,]*/gi;
/** "Lightning Damage ... Contributes to Electrocution Buildup" does not raise the damage. */
const NO_BOOST_RE = /\bcontributes?\s+to\b/i;

/**
 * The damage types and mechanics among `topics` that the line strengthens. Only those it calls by
 * name, so nothing that merely belongs to a group such as "Ailments" or "Immobilisation".
 */
export function filterBoosts(
  topics: readonly PassiveTopic[],
  text: string,
): PassiveTopic[] {
  if (NO_BOOST_RE.test(text)) return [];
  const subject = text.replace(DEPENDS_ON_RE, "");
  return topics.filter((topic) => {
    const [group, name = ""] = topic.split(".");
    // The beginning is enough: "Freeze", "Freezing", "Ignites", "Endurance" of "EnduranceCharge".
    return group !== "skill" && new RegExp(`\\b${name.slice(0, 4)}`, "i").test(subject);
  });
}
