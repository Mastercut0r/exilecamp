import type {
  DamageElementTag,
  EffectCondition,
  MechanicTag,
  SupportedLocale,
} from "@poe2-planner/domain";

export type KillExplosionValues = Extract<
  EffectCondition,
  { kind: "killExplosion" }
>["explosion"];

/** One text for each state, because the state changes the whole clause. */
const TRIGGER_TEXTS: Readonly<
  Record<SupportedLocale, Partial<Record<MechanicTag, (skills: string) => string>>>
> = {
  en: {
    Freeze: (skills) => `When ${skills} kills a Frozen enemy`,
    Ignite: (skills) => `When an enemy Ignited by ${skills} dies`,
    Electrocute: (skills) => `When an enemy Electrocuted by ${skills} dies`,
  },
  de: {
    Freeze: (skills) => `Wenn ${skills} einen eingefrorenen Gegner tötet`,
    Ignite: (skills) => `Wenn ein Gegner stirbt, den ${skills} entzündet hat`,
    Electrocute: (skills) => `Wenn ein Gegner stirbt, den ${skills} elektrisiert hat`,
  },
};

const DAMAGE_NAMES: Readonly<
  Record<SupportedLocale, Readonly<Record<DamageElementTag, string>>>
> = {
  en: { physical: "Physical", fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos" },
  de: {
    physical: "physischen Schaden",
    fire: "Feuerschaden",
    cold: "Kälteschaden",
    lightning: "Blitzschaden",
    chaos: "Chaosschaden",
  },
};

export function getKillExplosionText(
  triggeredBy: readonly string[],
  { state, damage }: KillExplosionValues,
  locale: SupportedLocale,
): string {
  const skills = new Intl.ListFormat(locale, { type: "disjunction" }).format(triggeredBy);
  const trigger = TRIGGER_TEXTS[locale][state]?.(skills) ?? skills;
  const { lifePercent, explosions = 1, chancePercent, delaySeconds } = damage;
  const type = DAMAGE_NAMES[locale][damage.type];
  if (locale === "de") {
    const chance = chancePercent ? ` mit ${chancePercent} % Chance` : "";
    const delay = delaySeconds ? ` nach ${delaySeconds.toLocaleString("de")} s` : "";
    const count = explosions > 1 ? `${explosions} Explosionen mit je` : "eine Explosion mit";
    const verb = explosions > 1 ? "entstehen" : "entsteht";
    return `${trigger}, ${verb}${delay}${chance} ${count} ${lifePercent} % seines maximalen Lebens als ${type}.`;
  }
  const chance = chancePercent ? `there is a ${chancePercent}% chance of ` : "it causes ";
  const count = explosions > 1 ? `${explosions} explosions, each` : "an explosion";
  const delay = delaySeconds ? ` after ${delaySeconds}s` : "";
  return `${trigger}, ${chance}${count} dealing ${lifePercent}% of its maximum Life as ${type} damage${delay}.`;
}
