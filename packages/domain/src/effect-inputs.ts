import type { MechanicTag } from "./data-types.js";

/**
 * How a skill needs an effect that it does not cause itself (#372).
 * - `inflicted`: It reacts to the effect, e.g. "when you Freeze, Electrocute or Pin an enemy".
 * - `primed`: It uses enemies that are close to it, e.g. "Primed for Stun, Electrocution, or Freeze".
 */
export interface EffectInput {
  readonly kind: "inflicted" | "primed";
  /** Other effects that the text lists as well. One of all of them is enough. */
  readonly alternatives: readonly MechanicTag[];
}

const EFFECT_WORDS: readonly (readonly [MechanicTag, string])[] = [
  ["Stun", "(?:heavy |light )?stun(?:ning)?"],
  ["Freeze", "freez(?:e|ing)"],
  ["Electrocute", "electrocut(?:e|ion|ing)"],
  ["Shock", "shock(?:ing)?"],
  ["Ignite", "ignit(?:e|ing)"],
  ["Chill", "chill(?:ing)?"],
  ["Pin", "pin(?:ning)?"],
  ["Poison", "poison(?:ing)?"],
  ["Bleed", "bleed(?:ing)?"],
  ["Blind", "blind(?:ing)?"],
  ["Daze", "daz(?:e|ing)"],
];
const WORD = `(?:${EFFECT_WORDS.map(([, word]) => word).join("|")})\\b`;
/** "Freeze, Shock, or Ignite" */
const LIST = `${WORD}(?:(?:\\s*,\\s*(?:(?:and|or)\\s+)?|\\s+(?:and|or)\\s+)${WORD})*`;

const toRegExp = (lead: string) => new RegExp(`\\b(?:${lead})\\s+${LIST}`, "gi");
const INFLICTED_RE = toRegExp(
  [
    "when(?:ever)? you",
    "enemies you",
    "glory (?:gained )?by(?: applying| inflicting)?",
    "blows strong enough to",
    "their active",
    "takes from",
  ].join("|"),
);
const PRIMED_RE = toRegExp("primed for");

/** The effect is removed, hits the player or is none at all ("freezing time"). */
const NO_CAUSE_RES: readonly RegExp[] = [
  toRegExp("removing"),
  new RegExp(`\\buntil the ${WORD} expires\\b`, "gi"),
  /\bfreezing time\b/gi,
  /\b(?:accumulate|your|this) heavy stun buildup\b/gi,
  /\bbeing hit will cause heavy stun buildup\b/gi,
  /\bheavy stun on you\b/gi,
  /\bheavy stuns? you\b/gi,
];

const listMechanics = (text: string) =>
  EFFECT_WORDS.filter(([, word]) => new RegExp(`\\b${word}\\b`, "i").test(text)).map(
    ([mechanic]) => mechanic,
  );

/** Effects that the description of a skill only asks for. The skill may still cause them as well. */
export function findEffectInputs(description: string): ReadonlyMap<MechanicTag, EffectInput> {
  const inputs = new Map<MechanicTag, EffectInput>();
  for (const [re, kind] of [
    [PRIMED_RE, "primed"],
    [INFLICTED_RE, "inflicted"],
  ] as const) {
    for (const [phrase] of description.matchAll(re)) {
      const mechanics = listMechanics(phrase);
      for (const mechanic of mechanics) {
        inputs.set(mechanic, {
          kind,
          alternatives: mechanics.filter((other) => other !== mechanic),
        });
      }
    }
  }
  return inputs;
}

/** The description without the passages that name an effect which the skill does not cause there. */
export function removeUncausedEffects(description: string): string {
  return [PRIMED_RE, INFLICTED_RE, ...NO_CAUSE_RES].reduce(
    (text, re) => text.replace(re, " "),
    description,
  );
}
