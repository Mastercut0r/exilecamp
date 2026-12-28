import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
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

/**
 * Formats a typed domain `SupportRankingReason` into a concise, directly
 * readable localized sentence without re-evaluating gem names, stats, or
 * descriptions in React.
 */
export function formatSupportRankingReason(
  reason: SupportRankingReason,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const skillName =
    resolveLocalizedText(reason.target.skillName, locale) ??
    reason.target.skillId;
  const mechanicLabel = reason.mechanic
    ? getMechanicLabel(reason.mechanic, locale)
    : undefined;

  if (locale === "de") {
    switch (reason.code) {
      // provenConflict
      case "requiresFrozenTarget":
        return `Das Ziel muss schon gefroren sein. Mit dieser Unterstützung kann ${skillName} es nicht selbst einfrieren.`;
      case "noFreezeBuildup":
        return `${skillName} verursacht keinen Einfrierungsaufbau. Mehr Aufbau hat hier keine Wirkung.`;
      case "freezePrimedWithoutBuildup":
        return `${skillName} verursacht keinen Einfrierungsaufbau. Nur vorbereitete Gegner kann die Fertigkeit selbst einfrieren.`;
      case "freezePrimedTarget":
        return `${skillName} kann für das Einfrieren vorbereitete Gegner selbst einfrieren.`;
      case "freezeBuildupOnly":
        return `${skillName} kann Einfrierungsaufbau verursachen. Der Effekt erfordert, dass die Fertigkeit selbst einfriert.`;
      case "targetBlocksSelfTriggerMechanic":
        return formatSelfBlockReason(skillName, reason.mechanic, "de");
      case "supportBlocksTargetDamageType":
        return `Unterdrückt eine primäre Schadensart von ${skillName}.`;
      case "supportBlocksTargetOrFocusAilment":
        return mechanicLabel
          ? `Verhindert ${mechanicLabel} für ${skillName} oder das Build-Profil.`
          : `Verhindert eine gewünschte Mechanik für ${skillName}.`;
      case "targetBlocksSpeedModification":
        return `${skillName} übernimmt keine Tempo-Modifikatoren.`;

      // openCondition
      case "conditionalSpeedWhileNotAtMaxRage":
        return "Zusätzliches Tempo, solange die Wut unter dem Maximum liegt.";
      case "unprovenSelfTriggerMechanic":
        if (mechanicLabel) {
          return reason.conditionScope === "profileGoal"
            ? `Offen, ob ${skillName} ${mechanicLabel} selbst auslöst (nur Profilziel).`
            : `Offen, ob ${skillName} ${mechanicLabel} selbst auslöst.`;
        }
        return `Offen, ob ${skillName} die Bedingung selbst auslöst.`;
      case "targetStateProfileGoalOnly":
        if (reason.mechanic === "Rage") return "Wut ist bisher nur Profilziel. Im Build fehlt eine bekannte Quelle.";
        return mechanicLabel
          ? `Benötigt ${mechanicLabel} am Ziel – bisher nur Profilziel ohne aktive Build-Quelle.`
          : "Benötigt einen Zielzustand – bisher nur Profilziel ohne aktive Build-Quelle.";
      case "unmetTargetStateMechanic":
        if (reason.mechanic === "Rage") return "Du brauchst Wut. Im Build fehlt eine bekannte Quelle.";
        return mechanicLabel
          ? `Benötigt ${mechanicLabel} am Ziel – derzeit ohne bekannte Quelle im Build.`
          : "Benötigt einen Zielzustand – derzeit ohne bekannte Quelle im Build.";
      case "farRangeOnMeleeTarget":
        return `Skaliert auf große Distanz – Nutzen für Nahkampf-Einsatz von ${skillName} offen.`;
      case "closeRangeOnRangedTarget":
        return `Skaliert auf kurze Distanz – Nutzen für Fernkampf-Einsatz von ${skillName} offen.`;
      case "dotSupportOnNonDotTarget":
        return `Skaliert Schaden über Zeit – Nutzen für Treffer-Skill ${skillName} offen.`;
      case "usageOrCooldownCondition":
        return "Wirkung hängt von einer offenen Einsatz- oder Abklingzeit-Bedingung ab.";
      case "unknownRuntimeCondition":
        return "Wirkung hängt von einer offenen Kampf- oder Zustandsbedingung ab.";

      // provenSynergy
      case "fillsMissingComboMechanic":
        return mechanicLabel
          ? `Liefert fehlendes ${mechanicLabel} für die offene Build-Kombo.`
          : "Schließt eine offene Kombo-Lücke im Build.";
      case "provenSelfTriggerMechanic":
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
    case "freezePrimedWithoutBuildup":
      return `${skillName} causes no Freeze Buildup. It can only freeze enemies Primed for Freeze.`;
    case "freezePrimedTarget":
      return `${skillName} can freeze enemies Primed for Freeze.`;
    case "freezeBuildupOnly":
      return `${skillName} can cause Freeze Buildup. The skill itself must freeze the enemy to trigger the effect.`;
    case "targetBlocksSelfTriggerMechanic":
      return formatSelfBlockReason(skillName, reason.mechanic, "en");
    case "supportBlocksTargetDamageType":
      return `Blocks a primary damage type used by ${skillName}.`;
    case "supportBlocksTargetOrFocusAilment":
      return mechanicLabel
        ? `Prevents ${mechanicLabel} for ${skillName} or the build profile.`
        : `Prevents a desired mechanic for ${skillName}.`;
    case "targetBlocksSpeedModification":
      return `${skillName} cannot benefit from speed modifiers.`;

    // openCondition
    case "conditionalSpeedWhileNotAtMaxRage":
      return "Extra speed while Rage is below maximum.";
    case "unprovenSelfTriggerMechanic":
      if (mechanicLabel) {
        return reason.conditionScope === "profileGoal"
          ? `Open whether ${skillName} triggers ${mechanicLabel} on its own (profile goal only).`
          : `Open whether ${skillName} triggers ${mechanicLabel} on its own.`;
      }
      return `Open whether ${skillName} triggers this condition on its own.`;
    case "targetStateProfileGoalOnly":
      if (reason.mechanic === "Rage") return "Rage is a profile goal only. The build has no known source.";
      return mechanicLabel
        ? `Requires ${mechanicLabel} on the target — profile goal only with no active build source.`
        : "Requires a target state — profile goal only with no active build source.";
    case "unmetTargetStateMechanic":
      if (reason.mechanic === "Rage") return "You need Rage. The build has no known source.";
      return mechanicLabel
        ? `Requires ${mechanicLabel} on the target — no known source in the build yet.`
        : "Requires a target state — no known source in the build yet.";
    case "farRangeOnMeleeTarget":
      return `Scales at long range — benefit for ${skillName}'s melee range is open.`;
    case "closeRangeOnRangedTarget":
      return `Scales at close range — benefit for ${skillName}'s ranged use is open.`;
    case "dotSupportOnNonDotTarget":
      return `Scales damage over time — benefit for hit-based ${skillName} is open.`;
    case "usageOrCooldownCondition":
      return "Effect depends on an open usage or cooldown condition.";
    case "unknownRuntimeCondition":
      return "Effect depends on an open combat or runtime condition.";

    // provenSynergy
    case "fillsMissingComboMechanic":
      return mechanicLabel
        ? `Supplies missing ${mechanicLabel} for an open build combo.`
        : "Covers an open build combo gap.";
    case "provenSelfTriggerMechanic":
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
