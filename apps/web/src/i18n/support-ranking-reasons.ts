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
  Rage: "selbst keine Wut erzeugen",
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
              : " Im Plan ist dafür noch kein Einfrierungsaufbau belegt.";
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
          return `Die Skilldaten belegen nicht eindeutig, ob ${skillName} selbst einfrieren kann. Mit dieser Unterstützung kann ${skillName} nicht einfrieren.`;
        }
        return mechanicLabel
          ? `Die Skilldaten belegen nicht eindeutig, ob ${skillName} ${mechanicLabel} selbst auslöst. Mit dieser Unterstützung kann ${skillName} ${mechanicLabel} nicht auslösen.`
          : `Die Skilldaten belegen nicht eindeutig, ob ${skillName} diese Mechanik selbst auslöst.`;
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
        return "Zusätzliches Tempo wirkt nur, solange die Wut unter dem Maximum liegt.";
      case "cooldownLimitedRageGeneration":
        return `${skillName} hat eine Abklingzeit. Wutgewinn pro Treffer ist dadurch schwerer einschätzbar als bei frei wiederholbaren Angriffen.`;
      case "unprovenSelfTriggerMechanic": {
        const suffix =
          reason.conditionScope === "profileGoal"
            ? "Das Profilziel allein belegt diese Auslösung nicht."
            : "Die App kann diese Auslösung aus den Skilldaten nicht bestätigen.";
        if (reason.mechanic === "Stun") {
          return `${skillName} muss für den Effekt selbst schwer betäuben. ${suffix}`;
        }
        if (reason.mechanic === "ArmourBreak") {
          return `${skillName} muss für den Effekt Rüstung selbst vollständig brechen. ${suffix}`;
        }
        if (mechanicLabel) {
          return `${skillName} muss ${mechanicLabel} selbst auslösen. ${suffix}`;
        }
        return `${skillName} muss die Auslösebedingung selbst erfüllen. ${suffix}`;
      }
      case "targetStateProfileGoalOnly":
        if (reason.mechanic === "Rage") return "Benötigt Wut. Das Profilziel allein belegt keine aktive Quelle im Plan.";
        return mechanicLabel
          ? `Benötigt ${mechanicLabel} am Ziel. Das Profilziel allein belegt keine aktive Quelle im Plan.`
          : "Benötigt einen Zielzustand. Das Profilziel allein belegt keine aktive Quelle im Plan.";
      case "unmetTargetStateMechanic":
        if (reason.mechanic === "Rage") return "Benötigt Wut. Der Plan enthält dafür derzeit keine bekannte Quelle.";
        return mechanicLabel
          ? `Benötigt ${mechanicLabel} am Ziel. Der Plan enthält dafür derzeit keine bekannte Quelle.`
          : "Benötigt einen Zielzustand. Der Plan enthält dafür derzeit keine bekannte Quelle.";
      case "farRangeOnMeleeTarget":
        return `Skaliert auf große Distanz. Für den Nahkampf-Einsatz von ${skillName} ist dieser Nutzen nicht belegt.`;
      case "closeRangeOnRangedTarget":
        return `Skaliert auf kurze Distanz. Für den Fernkampf-Einsatz von ${skillName} ist dieser Nutzen nicht belegt.`;
      case "dotSupportOnNonDotTarget":
        return `Skaliert Schaden über Zeit. Für Treffer-Skill ${skillName} ist kein Zeitschaden belegt.`;
      case "usageOrCooldownCondition":
        return "Die Wirkung hängt von Einsatz- oder Abklingzeit-Bedingungen ab, die der Plan nicht belegen kann.";
      case "unknownRuntimeCondition":
        return "Die Wirkung hängt von einer Kampf- oder Zustandsbedingung ab, die der Plan nicht belegen kann.";

      // provenSynergy
      case "fillsMissingComboMechanic":
        return mechanicLabel
          ? `Liefert fehlendes ${mechanicLabel} für die offene Build-Kombo.`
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
        if (reason.mechanic === "Rage") return "Der Build enthält eine Wutquelle. Deine aktuelle Wut bleibt offen.";
        return mechanicLabel
          ? `Nutzt ${mechanicLabel} aus einer aktiven Quelle im Build.`
          : "Nutzt einen aktiv erzeugten Zielzustand aus dem Build.";
      case "focusRageGenerationMatch":
        return "Erzeugt Wut bei Nahkampftreffern – passend zum Wut-Ziel.";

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
        return "Erzeugt Wut bei Nahkampftreffern.";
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
          : " No Freeze Buildup source is proven in the plan yet.";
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
        return `Skill data does not confirm whether ${skillName} can freeze on its own. With this support, ${skillName} cannot freeze.`;
      }
      return mechanicLabel
        ? `Skill data does not confirm whether ${skillName} inflicts ${mechanicLabel} on its own. With this support, ${skillName} cannot inflict ${mechanicLabel}.`
        : `Skill data does not confirm whether ${skillName} triggers this mechanic on its own.`;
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
      return `${skillName} has a cooldown. Rage gain per hit is less predictable here than on freely repeatable attacks.`;
    case "unprovenSelfTriggerMechanic": {
      const suffix =
        reason.conditionScope === "profileGoal"
          ? "A profile goal alone does not prove this trigger."
          : "Skill data alone cannot confirm this trigger.";
      if (reason.mechanic === "Stun") {
        return `${skillName} must inflict a Heavy Stun itself to trigger this effect. ${suffix}`;
      }
      if (reason.mechanic === "ArmourBreak") {
        return `${skillName} must fully break armour itself to trigger this effect. ${suffix}`;
      }
      if (mechanicLabel) {
        return `${skillName} must trigger ${mechanicLabel} itself. ${suffix}`;
      }
      return `${skillName} must satisfy this trigger condition itself. ${suffix}`;
    }
    case "targetStateProfileGoalOnly":
      if (reason.mechanic === "Rage") return "Requires Rage. A profile goal alone does not prove an active source in the plan.";
      return mechanicLabel
        ? `Requires ${mechanicLabel} on the target. A profile goal alone does not prove an active source in the plan.`
        : "Requires a target state. A profile goal alone does not prove an active source in the plan.";
    case "unmetTargetStateMechanic":
      if (reason.mechanic === "Rage") return "Requires Rage. The plan has no known source for it yet.";
      return mechanicLabel
        ? `Requires ${mechanicLabel} on the target. The plan has no known source for it yet.`
        : "Requires a target state. The plan has no known source for it yet.";
    case "farRangeOnMeleeTarget":
      return `Scales at long range. Benefit for ${skillName}'s melee use is not proven.`;
    case "closeRangeOnRangedTarget":
      return `Scales at close range. Benefit for ${skillName}'s ranged use is not proven.`;
    case "dotSupportOnNonDotTarget":
      return `Scales damage over time. No damage over time is proven for hit-based ${skillName}.`;
    case "usageOrCooldownCondition":
      return "This effect depends on usage or cooldown conditions that the plan cannot confirm.";
    case "unknownRuntimeCondition":
      return "This effect depends on a combat or runtime condition that the plan cannot confirm.";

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
      if (reason.mechanic === "Rage") return "The build has a Rage source. Your current Rage is unknown.";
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
