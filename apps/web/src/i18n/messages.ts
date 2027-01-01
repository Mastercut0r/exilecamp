import { getFocusTagLabel } from "@poe2-planner/domain";
import type {
  ProfilePlausibilityFinding,
  SupportedLocale,
} from "@poe2-planner/domain";
import { DE_MESSAGES } from "./de";
import { EN_MESSAGES } from "./en";
import type { UiMessages } from "./types";

export type { UiMessages } from "./types";

export function getUiMessages(locale: SupportedLocale): UiMessages {
  return locale === "de" ? DE_MESSAGES : EN_MESSAGES;
}

export function findingReason(
  { code, evidence }: ProfilePlausibilityFinding,
  locale: SupportedLocale,
) {
  const reason = getUiMessages(locale).profile.overview.findings[code];
  const plan = evidence.stylePlan;
  if (!plan) return reason;
  const de = locale === "de";
  const primary = getFocusTagLabel(plan.primary, locale);
  const linked = code === "INDIRECT_EXPOSURE";
  const trigger = plan.supportTrigger && getFocusTagLabel(plan.supportTrigger, locale);
  return [
    de ? `Hauptstil ist ${primary}.` : `Primary style is ${primary}.`,
    reason,
    plan.frostBombOption && !plan.setupPlanned && (de
      ? "Katalogoption · Frost Bomb kann elementare Anfälligkeit verursachen."
      : "Catalog option for an Elemental Exposure setup is Frost Bomb."),
    plan.setupPlanned && !linked && (de
      ? "Frost Bomb ist eingeplant. Ein passender elementarer Angriff fehlt."
      : "Frost Bomb is planned. A matching elemental attack is missing."),
    trigger && (de ? `Der aktive Support für Anfälligkeit erfordert ${trigger}.` : `The active Exposure support requires ${trigger}.`),
    plan.talisman ? (de
      ? "Für ein manuelles Setup in Menschengestalt auf ein passendes Waffenset ohne Talisman wechseln, dann zum Talisman zurück."
      : "For a manual human-form setup, switch to a compatible weapon set without a Talisman, then back to the Talisman.")
      : (de ? "Waffenanforderungen beider Skills prüfen." : "Check both skills’ weapon requirements."),
    plan.setupPlanned && (de
      ? "Ungeprüft bleiben Ausrüstung, Gegnerstufe und Treffer während der Anfälligkeit nach einem Puls."
      : "Gear, enemy level and hitting during Exposure after a pulse remain unchecked."),
    !linked && !plan.setupPlanned && (de
      ? "Zwei Schadenspfade können zusätzliche Investitionen erfordern."
      : "Scaling two damage paths may require extra investment."),
  ].filter(Boolean).join(" ");
}
