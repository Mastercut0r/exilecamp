import type { MechanicTag, PassiveNode } from "./data-types.js";

/** A passive that changes which charges you gain. */
export type ChargePassive = Pick<PassiveNode, "id" | "name" | "localizedName">;

interface ChargeSwap {
  readonly gained: MechanicTag;
  readonly passive: ChargePassive;
}

/**
 * Which charge you really gain. "Conduit" gives all of them to your allies, and you are not your
 * own ally. "Resonance" turns each gain into another type. That happens once per gain: the result
 * is no further gain and is not swapped again. With both keystones you gain nothing, whichever
 * comes first.
 */
export interface ChargeGains {
  /** All charges go to allies. */
  readonly toAllies?: ChargePassive;
  /** Keyed by the charge that the source names. */
  readonly swaps: ReadonlyMap<MechanicTag, ChargeSwap>;
}

/** Why a charge is missing or comes from an unexpected source. */
export type ChargeNote =
  | { readonly kind: "toAllies"; readonly passive: ChargePassive }
  | {
      readonly kind: "swap";
      readonly passive: ChargePassive;
      readonly gained: MechanicTag;
      /** What the source names. */
      readonly insteadOf: MechanicTag;
    };

export const NO_CHARGE_CHANGES: ChargeGains = { swaps: new Map() };

const CHARGES = { Endurance: "EnduranceCharge", Frenzy: "FrenzyCharge", Power: "PowerCharge" } as const;
export const CHARGE_TAGS: ReadonlySet<MechanicTag> = new Set(Object.values(CHARGES));
const TO_ALLIES_RE =
  /^If you would gain a Charge, Allies in your Presence gain that Charge instead$/;
const SWAP_RE =
  /^Gain (Endurance|Frenzy|Power) Charges instead of (Endurance|Frenzy|Power) Charges$/;

export const changesChargeGains = ({ stats }: Pick<PassiveNode, "stats">): boolean =>
  stats.some((stat) => TO_ALLIES_RE.test(stat) || SWAP_RE.test(stat));

/** The only place that reads these keystones (#440). `passives` are the allocated ones. */
export function collectChargeGains(
  passives: readonly (ChargePassive & Pick<PassiveNode, "stats">)[],
): ChargeGains {
  let toAllies: ChargePassive | undefined;
  const swaps = new Map<MechanicTag, ChargeSwap>();
  for (const { id, name, localizedName, stats } of passives) {
    const passive = { id, name, ...(localizedName ? { localizedName } : {}) };
    for (const stat of stats) {
      if (TO_ALLIES_RE.test(stat)) toAllies = passive;
      const [, gained, insteadOf] = SWAP_RE.exec(stat) ?? [];
      if (gained && insteadOf) {
        swaps.set(CHARGES[insteadOf as keyof typeof CHARGES], {
          gained: CHARGES[gained as keyof typeof CHARGES],
          passive,
        });
      }
    }
  }
  return { ...(toAllies ? { toAllies } : {}), swaps };
}

export const hasChargeChanges = ({ toAllies, swaps }: ChargeGains): boolean =>
  toAllies !== undefined || swaps.size > 0;

/** What a source has to name, so that you gain these effects. The reverse of `getGainedMechanics`. */
export function getNamedMechanics(
  gained: readonly MechanicTag[],
  { toAllies, swaps }: ChargeGains,
): readonly MechanicTag[] {
  if (toAllies) return gained.filter((mechanic) => !CHARGE_TAGS.has(mechanic));
  if (!swaps.size) return gained;
  return gained.flatMap((mechanic) => {
    const sources = [...swaps].flatMap(([named, swap]) => (swap.gained === mechanic ? [named] : []));
    return sources.length || swaps.has(mechanic) ? sources : [mechanic];
  });
}

/** What you gain from a source that names these effects. Everything but charges stays. */
export function getGainedMechanics(
  named: readonly MechanicTag[],
  { toAllies, swaps }: ChargeGains,
): readonly MechanicTag[] {
  if (!toAllies && !swaps.size) return named;
  return named.flatMap((mechanic) =>
    toAllies && CHARGE_TAGS.has(mechanic) ? [] : (swaps.get(mechanic)?.gained ?? mechanic),
  );
}

/**
 * Explains charges among `mechanics`. They are needed but missing, really gained, or only named by
 * a source.
 */
export function getChargeNotes(
  mechanics: readonly MechanicTag[],
  { toAllies, swaps }: ChargeGains,
  role: "missing" | "gained" | "named",
): readonly ChargeNote[] {
  const charges = mechanics.filter((mechanic) => CHARGE_TAGS.has(mechanic));
  if (!charges.length) return [];
  if (toAllies) return [{ kind: "toAllies", passive: toAllies }];
  return [...swaps].flatMap(([insteadOf, { gained, passive }]) =>
    (role !== "named" && charges.includes(gained)) ||
    (role !== "gained" && charges.includes(insteadOf))
      ? [{ kind: "swap" as const, passive, gained, insteadOf }]
      : [],
  );
}
