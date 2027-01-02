import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type MechanicTag,
  type SupportedLocale,
} from "@poe2-planner/domain";

const MECHANIC_LABELS: Readonly<Record<MechanicTag, LocalizedText>> = {
  ArmourBreak: { en: "Armour Break", de: "Rüstungsbruch" },
  Bleed: { en: "Bleed", de: "Blutung" },
  Blind: { en: "Blind", de: "Blenden" },
  Chill: { en: "Chill", de: "Unterkühlung" },
  Corpse: { en: "Corpse", de: "Leiche" },
  Curse: { en: "Curse", de: "Fluch" },
  Daze: { en: "Daze", de: "Benommenheit" },
  Detonate: { en: "Detonate", de: "Detonation" },
  Electrocute: { en: "Electrocute", de: "Elektrisieren" },
  Empower: { en: "Empower", de: "Ermächtigung" },
  EnduranceCharge: { en: "Endurance Charge", de: "Widerstands-Ladung" },
  Exposure: { en: "Exposure", de: "Anfälligkeit" },
  Freeze: { en: "Freeze", de: "Einfrieren" },
  FrenzyCharge: { en: "Frenzy Charge", de: "Raserei-Ladung" },
  Glory: { en: "Glory", de: "Ruhm" },
  Hinder: { en: "Hinder", de: "Lähmen" },
  Ignite: { en: "Ignite", de: "Entzünden" },
  Infusion: { en: "Infusion", de: "Infusion" },
  Maim: { en: "Maim", de: "Verstümmeln" },
  Mark: { en: "Mark", de: "Mal" },
  Parried: { en: "Parried", de: "Pariert" },
  Pin: { en: "Pin", de: "Festsetzen" },
  Poison: { en: "Poison", de: "Gift" },
  PowerCharge: { en: "Power Charge", de: "Energie-Ladung" },
  Rage: { en: "Rage", de: "Rausch" },
  Shock: { en: "Shock", de: "Schock" },
  Stun: { en: "Stun", de: "Betäubung" },
};

export function getMechanicLabel(
  mechanic: MechanicTag,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return resolveLocalizedText(MECHANIC_LABELS[mechanic], locale) ?? mechanic;
}

/** Mechanics that sound wrong in the singular. */
const MECHANIC_PLURALS: Readonly<Partial<Record<MechanicTag, LocalizedText>>> = {
  Corpse: { de: "Leichen", en: "Corpses" },
  Curse: { de: "Flüche", en: "Curses" },
  EnduranceCharge: { de: "Widerstands-Ladungen", en: "Endurance Charges" },
  FrenzyCharge: { de: "Raserei-Ladungen", en: "Frenzy Charges" },
  Mark: { de: "Male", en: "Marks" },
  PowerCharge: { de: "Energie-Ladungen", en: "Power Charges" },
};

export function getMechanicPluralLabel(
  mechanic: MechanicTag,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return (
    resolveLocalizedText(MECHANIC_PLURALS[mechanic], locale) ?? getMechanicLabel(mechanic, locale)
  );
}

/** "Freeze, Ignite, or Shock" */
export function formatMechanicChoice(
  mechanics: readonly MechanicTag[],
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return new Intl.ListFormat(locale, { type: "disjunction" }).format(
    mechanics.map((mechanic) => getMechanicLabel(mechanic, locale)),
  );
}
