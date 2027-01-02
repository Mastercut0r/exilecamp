import {
  getChargeNotes,
  getDisplayName,
  type ChargeGains,
  type MechanicTag,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { getMechanicPluralLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";

/** Why an allocated keystone changes the charges among `mechanics`. Empty for everything else. */
export function ChargeNotes({
  mechanics,
  chargeGains,
  role,
  locale,
  messages,
  className = "",
}: {
  readonly mechanics: readonly MechanicTag[];
  readonly chargeGains: ChargeGains | undefined;
  readonly role: Parameters<typeof getChargeNotes>[2];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly className?: string;
}) {
  const notes = chargeGains ? getChargeNotes(mechanics, chargeGains, role) : [];
  const [first] = notes;
  if (!first) return null;
  const copy = messages.comboOverview;
  const passive = getDisplayName(first.passive, locale);
  const swaps = notes.flatMap((note) =>
    note.kind === "swap"
      ? [
          {
            gained: getMechanicPluralLabel(note.gained, locale),
            insteadOf: getMechanicPluralLabel(note.insteadOf, locale),
          },
        ]
      : [],
  );
  return (
    <p
      data-testid="charge-notes"
      className={`text-xs leading-snug text-accent-brass-bright ${className}`}
    >
      {swaps.length ? copy.chargesSwapped(passive, swaps) : copy.chargesToAllies(passive)}
    </p>
  );
}
