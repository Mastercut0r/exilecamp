import type { SkillDefinition } from "./data-types.js";
import type { PassiveSkillTopic } from "./passive-reach.js";

/**
 * Stat lines that only matter for one topic, e.g. traps or Glory. They name no damage, speed, or
 * mechanic, so the patterns in `passive-fit.ts` see no effect in them. Every line here is a clear
 * advantage. What is not clear stays out: the line then only names its topic.
 */

/** Skill types and text traces in lower case. One effect of a skill has to have all of them. */
export interface TopicNeed {
  readonly skill: readonly string[];
  /** Any skill of the build may bring this, e.g. an infusion to consume. */
  readonly build?: string;
}

interface TopicBenefitRule {
  readonly re: RegExp;
  /** One of them is enough. */
  readonly anyOf: readonly TopicNeed[];
}

const INFUSION_ELEMENTS = ["cold", "fire", "lightning"] as const;
type InfusionElement = (typeof INFUSION_ELEMENTS)[number];

const consumesTrace = (element: InfusionElement) => `consumes ${element} infusion`;
const createsTrace = (element: InfusionElement) => `creates ${element} infusion`;
/** More infusions only help if the build creates the kind that the skill consumes. */
const infusionNeed = (element: InfusionElement): TopicNeed => ({
  skill: [consumesTrace(element)],
  build: createsTrace(element),
});
const skill = (...types: readonly string[]): TopicNeed[] => [{ skill: types }];

const TOPIC_BENEFIT_RULES: readonly TopicBenefitRule[] = [
  // Traps, hazards, grenades
  {
    re: /\blevel\s+of\s+all\s+trap\s+skills\b|\bgain\s+a\s+cooldown\s+use\s+of\s+your\s+traps\b|^(?:first|second|third)\s+trap:/i,
    anyOf: skill("throwstrap"),
  },
  { re: /\bto\s+trap\s+limit\b/i, anyOf: skill("throwstrap", "limit") },
  {
    re: /\bskills\s+which\s+throw\s+traps\s+have\s+\+\d+\s+cooldown\s+use\b/i,
    anyOf: skill("throwstrap", "cooldown"),
  },
  {
    re: /\bhazards\s+have\s+\d+%\s+surpassing\s+chance\s+to\s+rearm\b/i,
    anyOf: skill("hazard"),
  },
  {
    re: /\bgrenades\s+have\s+\d+%\s+chance\s+to\s+activate\s+a\s+second\s+time\b/i,
    anyOf: skill("grenade"),
  },
  {
    re: /\bgrenade\s+skills\s+have\s+\+\d+\s+cooldown\s+use\b/i,
    anyOf: skill("grenade", "cooldown"),
  },
  // Remnants and infusions
  {
    re: /\bto\s+create\s+an\s+additional\s+remnant\b|\bremnants\s+can\s+be\s+collected\s+from\s+\d+%\s+further\s+away\b|\bremnants\s+you\s+create\s+to\s+grant\s+their\s+effects\s+twice\b/i,
    anyOf: skill("generatesremnants"),
  },
  // An infusion or a charge does not get any bigger.
  {
    re: /\bremnants\s+you\s+create\s+have\s+\d+%\s+increased\s+effect\b/i,
    anyOf: skill("scaling remnant"),
  },
  {
    re: /\bto\s+maximum\s+number\s+of\s+elemental\s+infusions\b|\bto\s+not\s+remove\s+elemental\s+infusions\b|\bto\s+gain\s+an\s+additional\s+elemental\s+infusion\b|\bincreased\s+elemental\s+infusion\s+duration\b/i,
    anyOf: INFUSION_ELEMENTS.map(infusionNeed),
  },
  ...INFUSION_ELEMENTS.map((element) => ({
    re: new RegExp(`\\bto\\s+maximum\\s+${element}\\s+infusions\\b`, "i"),
    anyOf: [infusionNeed(element)],
  })),
  // Glory
  {
    re: /\bincreased\s+glory\s+generation\b|\bto\s+not\s+consume\s+glory\b|^skills\s+gain\s+\d+\s+glory\b/i,
    anyOf: skill("cangainglory"),
  },
  { re: /\bof\s+the\s+glory\s+required\s+for\s+that\s+banner\b/i, anyOf: skill("banner") },
  // Fissures
  {
    re: /\bto\s+create\s+an\s+additional\s+fissure\b|\bfissures\s+(?:to\s+)?branch\s+an\s+additional\s+time\b/i,
    anyOf: skill("createsfissure"),
  },
  {
    re: /\bfissure\s+skills\s+have\s+\+\d+\s+to\s+limit\b/i,
    anyOf: skill("createsfissure", "limit"),
  },
  // Shades
  {
    re: /\bto\s+shade\s+limit\b|\bshades\s+have\s+\d+%\s+increased\s+maximum\s+life\b|\bincreased\s+shade\s+duration\b/i,
    anyOf: skill("createsshades"),
  },
  // Meta Skills
  { re: /\bmeta\s+skills\s+gain\s+\d+%\s+increased\s+energy\b/i, anyOf: skill("meta", "generatesenergy") },
  {
    re: /\bmeta\s+skills\s+have\s+\d+%\s+increased\s+reservation\s+efficiency\b/i,
    anyOf: skill("meta", "hasreservation"),
  },
  {
    re: /\binvocated\s+skills\s+have\s+\d+%\s+increased\s+maximum\s+energy\b|\binvocated\s+spells\s+have\s+\d+%\s+chance\s+to\s+consume\s+half\s+as\s+much\s+energy\b|\binvocation\s+spells\s+have\s+\d+%\s+increased\s+critical\s+damage\s+bonus\b/i,
    anyOf: skill("invocation"),
  },
  // Auras, orbs, buried blades
  { re: /\baura\s+skills\s+have\s+\d+%\s+increased\s+magnitudes\b/i, anyOf: skill("aura") },
  {
    re: /\bbanner\s+skills\s+have\s+\d+%\s+increased\s+aura\s+magnitudes\b/i,
    anyOf: skill("banner", "aura"),
  },
  { re: /\borb\s+skills\s+have\s+\+\d+\s+to\s+limit\b/i, anyOf: skill("orb", "limit") },
  {
    re: /\bto\s+buried\s+blade\s+limit\b/i,
    anyOf: [...skill("buriedblade"), ...skill("createsburiedblades")],
  },
];

/** What a skill needs to benefit from the line. Empty if the line is no clear advantage. */
export const findTopicNeeds = (lower: string): readonly TopicNeed[] =>
  // "Allies in your Presence have 30% increased Glory generation" does nothing for your own skills.
  /^allies\b/i.test(lower)
    ? []
    : (TOPIC_BENEFIT_RULES.find(({ re }) => re.test(lower))?.anyOf ?? []);

/** What only the description tells about a skill. Not for the further skills of a gem. */
export function collectTextTraces({
  description,
  skillTypes,
}: Pick<SkillDefinition, "description" | "skillTypes">): string[] {
  const traces: string[] = [];
  for (const [type, getTrace] of [
    ["ConsumesInfusion", consumesTrace],
    ["GeneratesInfusion", createsTrace],
  ] as const) {
    if (!skillTypes.includes(type)) continue;
    const named = INFUSION_ELEMENTS.filter((element) =>
      new RegExp(`\\b${element}\\s+infusions?\\b`, "i").test(description),
    );
    // "Can Consume all three types of Elemental Infusion", "leaves behind an Infusion Remnant".
    // Verisium Infusions are a kind of their own.
    const isAny = named.length === 0 && !/\bverisium\b/i.test(description);
    traces.push(...(isAny ? INFUSION_ELEMENTS : named).map(getTrace));
  }
  if (skillTypes.includes("CreatesFissure") && /\bmolten\s+fissures?\b/i.test(description)) {
    traces.push("molten fissure");
  }
  if (
    skillTypes.includes("GeneratesRemnants") &&
    /\bremnant\s+grants\s+you\s+(?:life|mana|rage)\b|\boverflow\s+your\s+runic\s+ward\b/i.test(
      description,
    )
  ) {
    traces.push("scaling remnant");
  }
  return traces;
}

/** "Consumes a Cold Infusion" no longer holds with such a support. */
export const PREVENTS_CONSUMING_INFUSIONS_RE =
  /\bprevents\s+them\s+from\s+consuming\s+(?:\w+\s+)?infusions\b/i;
export const isInfusionConsumption = (trace: string) => /^consumes \w+ infusion$/.test(trace);

/** Circumstances that only a build with the topic can bring about, and then only at times. */
export const TOPIC_CIRCUMSTANCES: readonly (readonly [RegExp, PassiveSkillTopic])[] = [
  [
    /\b(?:per|for\s+each)\s+hazard\s+triggered\s+in\s+the\s+(?:past|last)\s+\d+\s+seconds\b[^;.]*/i,
    "hazard",
  ],
  [/\bif\s+you\s+have\s+collected\s+a\s+remnant\s+recently\b/i, "remnant"],
  [/\bif\s+you\s+have\s+consumed\s+an\s+elemental\s+infusion\s+recently\b/i, "infusion"],
  [/\bwhen\s+you\s+consume\s+an\s+elemental\s+infusion\b/i, "infusion"],
  [
    /\b(?:if|for\s+each\s+time)\s+you've\s+used\s+a\s+skill\s+that\s+requires\s+glory\s+in\s+the\s+past\s+\d+\s+seconds\b/i,
    "glory",
  ],
  [/\bper\s+glory\s+consumed\s+for\s+\d+\s+seconds\b[^;.]*/i, "glory"],
  [
    /(?<=\bglory\b.*)\bfor\s+each\s+rare\s+or\s+unique\s+monster\s+in\s+your\s+presence\b/i,
    "glory",
  ],
  [
    /\bwhile\s+(?:at\s+least\s+\d+\s+buried\s+blades\s+are|a\s+buried\s+blade\s+is)\s+in\s+your\s+presence\b/i,
    "buriedBlade",
  ],
  [/\bper\s+buried\s+blade\s+in\s+your\s+presence\b/i, "buriedBlade"],
];

/** Part of how the topic or the bonus works, so nothing else has to be met. */
export const EXPLAINED_CLAUSE_RE =
  /\bwhen\s+collecting\s+an\s+elemental\s+infusion\b|\bwhen\s+a\s+banner\s+expires\b|\bwhile\s+armed\b[^;.]*|\bas\s+they\s+travel\s+farther,\s+up\s+to\b[^;.]*/i;

/** Value of the condition "Traps Triggered by breaking Stealth", which a heading states. */
export const TRAPS_BY_STEALTH = "Traps Triggered by breaking Stealth";
export const TRAPS_BY_STEALTH_RE = /\btraps\s+triggered\s+by\s+breaking\s+stealth\b/i;
