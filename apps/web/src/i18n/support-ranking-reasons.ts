import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type MechanicTag,
  type SupportRankingReason,
  type SupportRankingReasonKind,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { getMechanicLabel } from "./mechanics";
import type { UiMessages } from "./types";

const DE_SELF_BLOCK_CLAUSES: Readonly<Partial<Record<MechanicTag, string>>> = {
  Freeze: "selbst nicht einfrieren",
  Chill: "selbst nicht unterkühlen",
  Ignite: "selbst nicht entzünden",
  Shock: "selbst nicht schocken",
  Bleed: "selbst keine Blutung verursachen",
  Poison: "selbst nicht vergiften",
  Stun: "selbst nicht betäuben",
  ArmourBreak: "selbst keine Rüstung brechen",
  Pin: "selbst nicht festnageln",
  Rage: "selbst keinen Rausch erzeugen",
};

const EN_SELF_BLOCK_CLAUSES: Readonly<Partial<Record<MechanicTag, string>>> = {
  Freeze: "freeze on its own",
  Chill: "chill on its own",
  Ignite: "ignite on its own",
  Shock: "shock on its own",
  Bleed: "inflict bleed on its own",
  Poison: "poison on its own",
  Stun: "stun on its own",
  ArmourBreak: "break armour on its own",
  Pin: "pin on its own",
  Rage: "generate Rage on its own",
};

/**
 * What the skill itself has to do, and what that takes. The rules come from the in-game keywords
 * (`data/generated/keywords.json`). Whether a skill deals a damage type only at times, e.g. after
 * consuming an infusion, is not in the data. So the texts state the rule and never rule it out.
 */
const SELF_TRIGGER_TEXTS: Readonly<
  Partial<Record<MechanicTag, Readonly<Record<SupportedLocale, { must: string; how: string }>>>>
> = {
  Freeze: {
    de: { must: "selbst einfrieren", how: "Dafür brauchen die Treffer Kälteschaden." },
    en: { must: "freeze the enemy itself", how: "That takes hits with Cold damage." },
  },
  Chill: {
    de: { must: "selbst unterkühlen", how: "Dafür brauchen die Treffer Kälteschaden." },
    en: { must: "chill the enemy itself", how: "That takes hits with Cold damage." },
  },
  Ignite: {
    de: { must: "selbst entzünden", how: "Dafür brauchen die Treffer Feuerschaden." },
    en: { must: "ignite the enemy itself", how: "That takes hits with Fire damage." },
  },
  Shock: {
    de: { must: "selbst schocken", how: "Dafür brauchen die Treffer Blitzschaden." },
    en: { must: "shock the enemy itself", how: "That takes hits with Lightning damage." },
  },
  Electrocute: {
    de: { must: "selbst elektrisieren", how: "Dafür brauchen die Treffer Blitzschaden." },
    en: { must: "electrocute the enemy itself", how: "That takes hits with Lightning damage." },
  },
  Bleed: {
    de: {
      must: "selbst Blutung verursachen",
      how: "Das geht nur mit einer Chance auf Blutung, z. B. durch einen Support oder die Ausrüstung.",
    },
    en: {
      must: "inflict Bleeding itself",
      how: "That takes a chance to inflict Bleeding, e.g. from a support or your equipment.",
    },
  },
  Poison: {
    de: {
      must: "selbst vergiften",
      how: "Das geht nur mit einer Chance auf Gift, z. B. durch einen Support oder die Ausrüstung.",
    },
    en: {
      must: "poison the enemy itself",
      how: "That takes a chance to Poison, e.g. from a support or your equipment.",
    },
  },
  Stun: {
    de: {
      must: "selbst schwer betäuben",
      how: "Treffer bauen das nach und nach auf, je nach Schaden.",
    },
    en: {
      must: "inflict the Heavy Stun itself",
      how: "Hits build it up bit by bit, based on their damage.",
    },
  },
  ArmourBreak: {
    de: {
      must: "die Rüstung selbst vollständig brechen",
      how: "Das geht nur mit einem Effekt, der Rüstung bricht, z. B. durch einen Support.",
    },
    en: {
      must: "fully break the enemy's armour itself",
      how: "That takes an effect that breaks armour, e.g. from a support.",
    },
  },
  Pin: {
    de: {
      must: "selbst festnageln",
      how: "Das geht nur mit einem Effekt, der Festnageln aufbaut, z. B. durch einen Support.",
    },
    en: {
      must: "pin the enemy itself",
      how: "That takes an effect that builds up Pin, e.g. from a support.",
    },
  },
};

const DAMAGE_OF_AILMENT: Readonly<
  Partial<Record<MechanicTag, Readonly<Record<SupportedLocale, string>>>>
> = {
  Freeze: { de: "Kälteschaden", en: "Cold damage" },
  Chill: { de: "Kälteschaden", en: "Cold damage" },
  Ignite: { de: "Feuerschaden", en: "Fire damage" },
  Shock: { de: "Blitzschaden", en: "Lightning damage" },
};

function formatSelfTriggerReason(
  skillName: string,
  { mechanic, preparationSources }: SupportRankingReason,
  locale: SupportedLocale,
): string {
  const texts = mechanic && SELF_TRIGGER_TEXTS[mechanic]?.[locale];
  if (!texts) {
    return locale === "de"
      ? `${skillName} muss die Bedingung selbst erfüllen.`
      : `${skillName} must meet the condition itself.`;
  }
  const damage = DAMAGE_OF_AILMENT[mechanic]?.[locale];
  const canDoIt = damage !== undefined && (preparationSources?.length ?? 0) > 0;
  if (locale === "de") {
    const how = canDoIt ? `Das geht, weil die Treffer ${damage} verursachen.` : texts.how;
    return `${skillName} muss ${texts.must}. ${how}`;
  }
  const how = canDoIt ? `It can, because its hits deal ${damage}.` : texts.how;
  return `${skillName} must ${texts.must}. ${how}`;
}

/** You hold these yourself, they are no state of the enemy. */
const OWN_RESOURCES: ReadonlySet<MechanicTag> = new Set<MechanicTag>([
  "EnduranceCharge",
  "FrenzyCharge",
  "PowerCharge",
  "Rage",
]);

function formatMissingStateReason(
  mechanic: MechanicTag | undefined,
  sourceNames: readonly string[],
  locale: SupportedLocale,
): string {
  const label = mechanic ? getMechanicLabel(mechanic, locale) : undefined;
  const sources = formatSkillNameList(sourceNames, locale);
  if (mechanic && OWN_RESOURCES.has(mechanic)) {
    if (locale === "de") {
      return mechanic === "Rage"
        ? `Benötigt ${label}. Plane dafür einen Skill oder Support ein, der ihn erzeugt.`
        : `Benötigt eine ${label}. Plane dafür einen Skill oder Support ein, der sie erzeugt.`;
    }
    const article = mechanic === "Rage" ? "" : mechanic === "EnduranceCharge" ? "an " : "a ";
    return `Requires ${article}${label}. Plan a skill or support that generates it.`;
  }
  if (locale === "de") {
    const need = `Benötigt ${label ?? "einen bestimmten Zustand"} am Ziel.`;
    if (mechanic === "Stun") {
      return "Das Ziel muss schwer betäubt sein. Treffer bauen das nach und nach auf, je nach Schaden.";
    }
    return sources
      ? `${need} Im Plan ${sourceNames.length > 1 ? "können" : "kann"} ${sources} das mit Treffern verursachen.`
      : `${need} Plane dafür einen Skill oder Support ein, der das verursacht.`;
  }
  if (mechanic === "Stun") {
    return "The target must be Heavy Stunned. Hits build that up bit by bit, based on their damage.";
  }
  const need = `Requires ${label ?? "a certain state"} on the target.`;
  return sources
    ? `${need} In this plan, hits of ${sources} can cause it.`
    : `${need} Plan a skill or support that causes it.`;
}

export function getSupportRankingReasonKindLabel(
  kind: SupportRankingReasonKind,
  messages: UiMessages,
): string {
  const copy = messages.supportExplorer;
  switch (kind) {
    case "provenConflict":
      return copy.rankingReasonKindProvenConflict;
    case "localTradeoff":
      return copy.rankingReasonKindLocalTradeoff;
    case "openCondition":
      return copy.rankingReasonKindOpenCondition;
    case "conditionalSynergy":
      return copy.rankingReasonKindConditionalSynergy;
    case "provenSynergy":
      return copy.rankingReasonKindProvenSynergy;
    case "directBenefit":
      return copy.rankingReasonKindDirectBenefit;
  }
}

export function getSupportRankingReasonHeading(
  reason: SupportRankingReason,
  messages: UiMessages,
): string {
  if (
    reason.code === "supportBlocksTargetOrFocusAilment" ||
    reason.code === "supportBlocksTargetPrimedFreeze"
  ) {
    return messages.supportExplorer.rankingReasonKindLocalConflict;
  }
  return getSupportRankingReasonKindLabel(reason.kind, messages);
}

export function formatSupportRankingReasonTarget(
  reason: SupportRankingReason,
  locale: SupportedLocale,
  messages: UiMessages,
): string {
  const copy = messages.supportExplorer;
  const targetName =
    resolveLocalizedText(reason.target.skillName, locale) ??
    reason.target.skillId;
  const prefix =
    reason.target.targetKind === "socketed"
      ? copy.rankingReasonTargetSocketedPrefix
      : copy.rankingReasonTargetMainPrefix;
  return `${prefix}: ${targetName}`;
}

const ROMAN_OR_TIER_STAGE_RE = /^(?:I|II|III|IV|V|T\d+)$/;

export function formatSupportRankingStageAttribution(
  stageLabel: string,
  isLineage: boolean,
  messages: UiMessages,
): string {
  const copy = messages.supportExplorer;
  if (isLineage) {
    return `${copy.rankingReasonStageAttributionLineagePrefix} ${copy.lineageBadge}`;
  }
  if (ROMAN_OR_TIER_STAGE_RE.test(stageLabel.trim())) {
    return `${copy.rankingReasonStageAttributionPrefix} ${stageLabel}`;
  }
  return `${copy.rankingReasonStageAttributionLineagePrefix} ${stageLabel}`;
}

function formatSelfBlockReason(
  skillName: string,
  mechanic: MechanicTag | undefined,
  locale: SupportedLocale,
): string {
  if (locale === "de") {
    if (mechanic) {
      const clause = DE_SELF_BLOCK_CLAUSES[mechanic];
      if (clause) {
        return `${skillName} kann ${clause}.`;
      }
      return `${skillName} kann ${getMechanicLabel(mechanic, "de")} selbst nicht auslösen.`;
    }
    return `${skillName} kann die Auslösebedingung selbst nicht erfüllen.`;
  }

  if (mechanic) {
    const clause = EN_SELF_BLOCK_CLAUSES[mechanic];
    if (clause) {
      return `${skillName} cannot ${clause}.`;
    }
    return `${skillName} cannot trigger ${getMechanicLabel(mechanic, "en")} on its own.`;
  }
  return `${skillName} cannot satisfy this trigger condition on its own.`;
}

function formatSkillNameList(
  names: readonly string[],
  locale: SupportedLocale,
): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) {
    return locale === "de"
      ? `${names[0]} und ${names[1]}`
      : `${names[0]} and ${names[1]}`;
  }
  const head = names.slice(0, -1).join(", ");
  const tail = names[names.length - 1]!;
  return locale === "de" ? `${head} und ${tail}` : `${head}, and ${tail}`;
}

const MAX_NAMED_NOTABLES = 3;

/** Names the planned passives that build on the mechanic of the sentence before. */
function formatPassiveNotables(
  notables: SupportRankingReason["passiveNotables"] = [],
  locale: SupportedLocale,
): string {
  return [false, true]
    .map((isAscendancy) =>
      formatPassivesOf(
        notables.filter((name) => (name.isAscendancy ?? false) === isAscendancy),
        isAscendancy,
        locale,
      ),
    )
    .join("");
}

function formatPassivesOf(
  notables: readonly LocalizedText[],
  isAscendancy: boolean,
  locale: SupportedLocale,
): string {
  if (notables.length === 0) return "";
  const names = notables.map((name) => resolveLocalizedText(name, locale) ?? name.en);
  const hidden = names.length - MAX_NAMED_NOTABLES;
  const shown = hidden > 1 ? names.slice(0, MAX_NAMED_NOTABLES) : names;
  if (hidden > 1) shown.push(locale === "de" ? `${hidden} weitere` : `${hidden} more`);
  const list = formatSkillNameList(shown, locale);
  if (locale === "de") {
    return ` ${isAscendancy ? "In der Aszendenz" : "Im Skillbaum"} ${names.length === 1 ? "baut" : "bauen"} ${list} darauf auf.`;
  }
  return ` In the ${isAscendancy ? "ascendancy" : "passive tree"}, ${list} ${names.length === 1 ? "builds" : "build"} on it.`;
}

/**
 * Formats a typed domain `SupportRankingReason` into a concise, directly
 * readable localized sentence without re-evaluating gem names, stats, or
 * descriptions in React.
 */
export function formatSupportRankingReason(
  reason: SupportRankingReason,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return formatReasonText(reason, locale) + formatPassiveNotables(reason.passiveNotables, locale);
}

function formatReasonText(reason: SupportRankingReason, locale: SupportedLocale): string {
  const skillName =
    resolveLocalizedText(reason.target.skillName, locale) ??
    reason.target.skillId;
  const mechanicLabel = reason.mechanic
    ? getMechanicLabel(reason.mechanic, locale)
    : undefined;
  const preparationNames = (reason.preparationSources ?? []).map(
    (source) =>
      resolveLocalizedText(source.skillName, locale) ?? source.skillId,
  );

  if (locale === "de") {
    switch (reason.code) {
      // provenConflict
      case "requiresFrozenTarget":
        return `Das Ziel muss schon gefroren sein. Mit dieser Unterstützung kann ${skillName} es nicht selbst einfrieren.`;
      case "noFreezeBuildup":
        return `${skillName} verursacht keinen Einfrierungsaufbau. Mehr Aufbau hat hier keine Wirkung.`;
      case "freezePrimedWithoutBuildup": {
        const prepClause =
          preparationNames.length === 1
            ? ` Im Plan kann ${preparationNames[0]} dafür Einfrierungsaufbau liefern.`
            : preparationNames.length > 1
              ? ` Im Plan können ${formatSkillNameList(preparationNames, "de")} dafür Einfrierungsaufbau liefern.`
              : " Plane dafür einen Skill ein, der Gegner mit Kälteschaden vorbereitet.";
        return `${skillName} verursacht keinen Einfrierungsaufbau. Nur vorbereitete Gegner kann die Fertigkeit selbst einfrieren.${prepClause}`;
      }
      case "freezePrimedTarget":
        return `${skillName} kann für das Einfrieren vorbereitete Gegner selbst einfrieren.`;
      case "freezeBuildupOnly":
        return `${skillName} kann Einfrierungsaufbau verursachen. Der Effekt erfordert, dass die Fertigkeit selbst einfriert.`;
      case "targetBlocksSelfTriggerMechanic":
        return formatSelfBlockReason(skillName, reason.mechanic, "de");
      case "supportBlocksTargetDamageType":
        return `Unterdrückt eine primäre Schadensart von ${skillName}.`;
      case "supportBlocksTargetOrFocusAilment":
      case "supportBlocksTargetOwnAilmentTradeoff":
        if (reason.mechanic === "Freeze") {
          return `Mit dieser Unterstützung kann ${skillName} nicht mehr selbst einfrieren.`;
        }
        return mechanicLabel
          ? `Mit dieser Unterstützung kann ${skillName} ${mechanicLabel} nicht mehr selbst auslösen.`
          : `Mit dieser Unterstützung verliert ${skillName} eine eigene Mechanik.`;
      case "supportBlocksTargetPrimedFreeze":
      case "supportBlocksTargetPrimedFreezeTradeoff":
        return `Mit dieser Unterstützung kann ${skillName} vorbereitete Gegner nicht mehr selbst einfrieren.`;
      case "supportBlocksUncertainTargetAilment":
        if (reason.mechanic === "Freeze") {
          return `Mit dieser Unterstützung kann ${skillName} nicht einfrieren.`;
        }
        return mechanicLabel
          ? `Mit dieser Unterstützung kann ${skillName} ${mechanicLabel} nicht auslösen.`
          : `Mit dieser Unterstützung fehlt ${skillName} eine eigene Mechanik.`;
      case "targetBlocksSpeedModification":
        return `${skillName} übernimmt keine Tempo-Modifikatoren.`;

      // localTradeoff
      case "supportCutsPartOfTargetDamage":
        return `Verringert einen Teil des Schadens von ${skillName}.`;
      case "supportCutsFocusDamageType":
        return "Verringert eine Schadensart aus deinem Profil.";
      case "cooldownLimitedAttackSpeed":
        return `Beschleunigt die Ausführung von ${skillName}, verkürzt die Abklingzeit aber nicht.`;

      // openCondition
      case "conditionalSpeedWhileNotAtMaxRage":
        return "Zusätzliches Tempo wirkt nur, solange der Rausch unter dem Maximum liegt.";
      case "cooldownLimitedRageGeneration":
        return `${skillName} hat eine Abklingzeit. Du triffst damit seltener und baust langsamer Rausch auf als mit frei wiederholbaren Angriffen.`;
      case "unprovenSelfTriggerMechanic":
        return formatSelfTriggerReason(skillName, reason, "de");
      case "targetStateProfileGoalOnly":
      case "unmetTargetStateMechanic":
        return formatMissingStateReason(reason.mechanic, preparationNames, "de");
      case "farRangeOnMeleeTarget":
        return `Kein Bonus bis 3,5 m Abstand, der volle ab 7 m. ${skillName} ist ein Nahkampf-Skill und gewinnt direkt am Gegner nichts.`;
      case "closeRangeOnRangedTarget":
        return `Voller Bonus bis 1 m Abstand, ab 3,5 m keiner mehr. ${skillName} ist ein Fernkampf-Skill und gewinnt nur, wenn du nah am Gegner stehst.`;
      case "dotSupportOnNonDotTarget":
        return `Stärkt nur Schaden über Zeit. Die Treffer von ${skillName} werden nicht stärker.`;
      case "usageOrCooldownCondition":
        return "Schränkt den Einsatz ein, z. B. durch eine Abklingzeit. Die Beschreibung nennt die Bedingung.";
      case "unknownRuntimeCondition":
        return "Wirkt nur unter einer Bedingung im Kampf. Die Beschreibung nennt sie.";

      // provenSynergy
      case "fillsMissingComboMechanic":
        return mechanicLabel
          ? `Liefert ${mechanicLabel} für die offene Build-Kombo.`
          : "Schließt eine offene Kombo-Lücke im Build.";
      case "provenSelfTriggerMechanic":
        if (reason.mechanic === "Stun") {
          return `${skillName} betäubt Gegner schwer, die für Betäubung vorbereitet sind.`;
        }
        return mechanicLabel
          ? `${skillName} kann ${mechanicLabel} selbst auslösen.`
          : `${skillName} erfüllt die Auslösebedingung selbst.`;
      case "provenTargetStateMechanic":
        if (reason.mechanic === "Freeze") return "Der Build enthält eine mögliche Quelle. Das Ziel muss beim Treffer bereits gefroren sein.";
        if (reason.mechanic === "Rage") return "Der Build enthält eine Rauschquelle. Beim Einsatz brauchst du genug Rausch.";
        return mechanicLabel
          ? `Nutzt ${mechanicLabel} aus einer aktiven Quelle im Build.`
          : "Nutzt einen aktiv erzeugten Zielzustand aus dem Build.";
      case "focusRageGenerationMatch":
        return "Erzeugt Rausch bei Nahkampftreffern – passend zum Rausch-Ziel.";

      // directBenefit
      case "directAttackSpeedForAttack":
        return "Beschleunigt die Schlagfolge.";
      case "directCastSpeedForSpell":
        return "Beschleunigt das Wirken des Zaubers.";
      case "closeRangeDamageForMelee":
        return "Erhöht den Schaden auf kurze Distanz.";
      case "farRangeDamageForRanged":
        return "Erhöht den Schaden auf größere Distanz.";
      case "rageGenerationOnMeleeHit":
        return "Erzeugt Rausch bei Nahkampftreffern.";
      case "directPrimaryDamageMatch":
        return `Skaliert den primären Schaden von ${skillName}.`;
    }
  }

  switch (reason.code) {
    // provenConflict
    case "requiresFrozenTarget":
      return `The target must already be frozen. With this support, ${skillName} cannot freeze it.`;
    case "noFreezeBuildup":
      return `${skillName} causes no Freeze Buildup, so increasing it has no effect.`;
    case "freezePrimedWithoutBuildup": {
      const prepClause =
        preparationNames.length > 0
          ? ` In this plan, ${formatSkillNameList(preparationNames, "en")} can supply Freeze Buildup to prime targets.`
          : " Plan a skill that primes them with Cold damage.";
      return `${skillName} causes no Freeze Buildup. It can only freeze enemies Primed for Freeze.${prepClause}`;
    }
    case "freezePrimedTarget":
      return `${skillName} can freeze enemies Primed for Freeze.`;
    case "freezeBuildupOnly":
      return `${skillName} can cause Freeze Buildup. The skill itself must freeze the enemy to trigger the effect.`;
    case "targetBlocksSelfTriggerMechanic":
      return formatSelfBlockReason(skillName, reason.mechanic, "en");
    case "supportBlocksTargetDamageType":
      return `Blocks a primary damage type used by ${skillName}.`;
    case "supportBlocksTargetOrFocusAilment":
    case "supportBlocksTargetOwnAilmentTradeoff":
      if (reason.mechanic === "Freeze") {
        return `With this support, ${skillName} can no longer freeze on its own.`;
      }
      return mechanicLabel
        ? `With this support, ${skillName} can no longer inflict ${mechanicLabel} on its own.`
        : `With this support, ${skillName} loses an own mechanic.`;
    case "supportBlocksTargetPrimedFreeze":
    case "supportBlocksTargetPrimedFreezeTradeoff":
      return `With this support, ${skillName} can no longer freeze enemies Primed for Freeze.`;
    case "supportBlocksUncertainTargetAilment":
      if (reason.mechanic === "Freeze") {
        return `With this support, ${skillName} cannot freeze.`;
      }
      return mechanicLabel
        ? `With this support, ${skillName} cannot inflict ${mechanicLabel}.`
        : `With this support, ${skillName} lacks an own mechanic.`;
    case "targetBlocksSpeedModification":
      return `${skillName} cannot benefit from speed modifiers.`;

    // localTradeoff
    case "supportCutsPartOfTargetDamage":
      return `Reduces part of ${skillName}'s damage.`;
    case "supportCutsFocusDamageType":
      return "Reduces a damage type from your profile.";
    case "cooldownLimitedAttackSpeed":
      return `Speeds up ${skillName}'s execution, but does not shorten its cooldown.`;

    // openCondition
    case "conditionalSpeedWhileNotAtMaxRage":
      return "Extra speed applies only while Rage is below maximum.";
    case "cooldownLimitedRageGeneration":
      return `${skillName} has a cooldown. You hit less often and build up Rage more slowly than with freely repeatable attacks.`;
    case "unprovenSelfTriggerMechanic":
      return formatSelfTriggerReason(skillName, reason, "en");
    case "targetStateProfileGoalOnly":
    case "unmetTargetStateMechanic":
      return formatMissingStateReason(reason.mechanic, preparationNames, "en");
    case "farRangeOnMeleeTarget":
      return `No bonus within 3.5 metres, the full one from 7 metres. ${skillName} is a melee skill and gains nothing right next to the enemy.`;
    case "closeRangeOnRangedTarget":
      return `Full bonus within 1 metre, none from 3.5 metres. ${skillName} is a ranged skill and only gains if you stand close to the enemy.`;
    case "dotSupportOnNonDotTarget":
      return `Only boosts damage over time. ${skillName}'s hits do not get stronger.`;
    case "usageOrCooldownCondition":
      return "Limits how you can use the skill, e.g. with a cooldown. The description names the condition.";
    case "unknownRuntimeCondition":
      return "Only works under a condition in combat. The description names it.";

    // provenSynergy
    case "fillsMissingComboMechanic":
      return mechanicLabel
        ? `Supplies missing ${mechanicLabel} for an open build combo.`
        : "Covers an open build combo gap.";
    case "provenSelfTriggerMechanic":
      if (reason.mechanic === "Stun") {
        return `${skillName} inflicts a Heavy Stun on enemies that are Primed for Stun.`;
      }
      return mechanicLabel
        ? `${skillName} can trigger ${mechanicLabel} on its own.`
        : `${skillName} satisfies the trigger condition on its own.`;
    case "provenTargetStateMechanic":
      if (reason.mechanic === "Freeze") return "The build has a possible source. The target must already be frozen when hit.";
      if (reason.mechanic === "Rage") return "The build has a Rage source. You need enough Rage when you use the skill.";
      return mechanicLabel
        ? `Uses ${mechanicLabel} supplied by an active build source.`
        : "Uses a target state supplied by an active build source.";
    case "focusRageGenerationMatch":
      return "Generates Rage on melee hits — matches the Rage goal.";

    // directBenefit
    case "directAttackSpeedForAttack":
      return "Speeds up the attack sequence.";
    case "directCastSpeedForSpell":
      return "Speeds up spell casting.";
    case "closeRangeDamageForMelee":
      return "Increases damage at close range.";
    case "farRangeDamageForRanged":
      return "Increases damage at longer range.";
    case "rageGenerationOnMeleeHit":
      return "Generates Rage on melee hits.";
    case "directPrimaryDamageMatch":
      return `Scales ${skillName}'s primary damage.`;
  }
}
