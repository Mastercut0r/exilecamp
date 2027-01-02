import type { BuildPlan } from "./build-plan-types.js";
import {
  changesChargeGains,
  CHARGE_TAGS,
  collectChargeGains,
  getGainedMechanics,
  getNamedMechanics,
  hasChargeChanges,
  NO_CHARGE_CHANGES,
  type ChargeGains,
} from "./charge-gains.js";
import { resolveSlotMechanics } from "./combo-graph.js";
import type { ComboCatalog, ResolvedBuildSlotMechanics, SlotMechanicEntry } from "./combo-types.js";
import type { MechanicTag, PassiveNode } from "./data-types.js";
import {
  collectAllocatedResources,
  collectOwnedPassives,
  isChargeSource,
} from "./profile-resources.js";

/**
 * How the rating of a passive sees the charges of a build with "Conduit" or "Resonance" (#454).
 * Without these keystones all views are the same.
 * - `gained`: what you really gain. Charges that the keystones take away cannot be spent either.
 * - `source`: for passives that give charges themselves. Their text names the charge from before the
 *   swap, so the charges of the build are translated back to that.
 * - `named`: for the keystones. They are rated as if they were not allocated.
 */
export type ChargeView = "gained" | "source" | "named";

const VIEWS = new WeakMap<readonly string[], ChargeView>();

export function getChargeView(node: Pick<PassiveNode, "stats">): ChargeView {
  let view = VIEWS.get(node.stats);
  if (!view) {
    view = changesChargeGains(node) ? "named" : isChargeSource(node) ? "source" : "gained";
    VIEWS.set(node.stats, view);
  }
  return view;
}

export interface ViewedSlots {
  /** In the order of the build. Without slots whose skill is unknown. */
  readonly slots: ReadonlyMap<string, ResolvedBuildSlotMechanics>;
  /** Charges that the build has no use for in this view, whatever the types of its skills say. */
  readonly unusableCharges: ReadonlySet<MechanicTag>;
}

interface BuildInput {
  readonly buildPlan: BuildPlan;
  readonly catalog: ComboCatalog;
}

export const getChargeGains = ({ buildPlan, catalog }: BuildInput): ChargeGains =>
  collectChargeGains(collectOwnedPassives(catalog.passives ?? [], buildPlan));

const NO_CHARGES: ReadonlySet<MechanicTag> = new Set();

/** The skill slots of a build as the ratings of passives see them. */
export function resolveViewedSlots(input: BuildInput, view: ChargeView = "gained"): ViewedSlots {
  const { buildPlan, catalog } = input;
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]));
  const supportsById = new Map(catalog.supports.map((support) => [support.id, support]));
  const resolve = (gains: ChargeGains) =>
    new Map(
      buildPlan.skillSlots.flatMap((slot) => {
        const resolved = resolveSlotMechanics(slot, skillsById, supportsById, gains);
        return resolved ? [[slot.id, resolved] as const] : [];
      }),
    );
  const named = resolve(NO_CHARGE_CHANGES);
  const gains = view === "named" ? NO_CHARGE_CHANGES : getChargeGains(input);
  if (!hasChargeChanges(gains)) return { slots: named, unusableCharges: NO_CHARGES };

  if (view === "source") {
    const translate = (entries: readonly SlotMechanicEntry[]) =>
      entries.flatMap((entry) =>
        getNamedMechanics([entry.mechanic], gains).map((mechanic) => ({ ...entry, mechanic })),
      );
    const slots = mapSlots(resolve(gains), ({ produces, consumes }) => ({
      produces: translate(produces),
      consumes: translate(consumes),
    }));
    const used = new Set(
      [...slots.values()].flatMap(({ produces, consumes }) =>
        [...produces, ...consumes].map(({ mechanic }) => mechanic),
      ),
    );
    return { slots, unusableCharges: new Set([...CHARGE_TAGS].filter((tag) => !used.has(tag))) };
  }

  const gained = resolve(gains);
  const owned = collectOwnedPassives(catalog.passives ?? [], buildPlan);
  const collectSupply = (slots: typeof named, chargeGains: ChargeGains) =>
    new Set<MechanicTag>([
      ...[...slots.values()].flatMap(({ produces }) => produces.map(({ mechanic }) => mechanic)),
      ...collectAllocatedResources(owned, [...slots.values()], chargeGains).keys(),
    ]);
  const before = collectSupply(named, NO_CHARGE_CHANGES);
  const now = collectSupply(gained, gains);
  // Without a known source before, the build gets the charge from something the planner does not
  // know. Only "Conduit" certainly takes that away, too.
  const lost = new Set(
    [...CHARGE_TAGS].filter(
      (charge) =>
        !now.has(charge) &&
        (before.has(charge) || getGainedMechanics([charge], gains).length === 0),
    ),
  );
  return {
    slots: mapSlots(gained, ({ produces, consumes }) => ({
      produces,
      consumes: consumes.filter(({ mechanic }) => !lost.has(mechanic)),
    })),
    unusableCharges: lost,
  };
}

function mapSlots(
  slots: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
  change: (
    slot: ResolvedBuildSlotMechanics,
  ) => Pick<ResolvedBuildSlotMechanics, "produces" | "consumes">,
): ReadonlyMap<string, ResolvedBuildSlotMechanics> {
  return new Map([...slots].map(([id, slot]) => [id, { ...slot, ...change(slot) }]));
}

/**
 * Gives every passive the build in the view it needs. Each view is only calculated once, and only
 * one without the keystones.
 */
export function createChargeViews<T>(
  input: BuildInput,
  create: (view: ChargeView) => T,
): (node: Pick<PassiveNode, "stats">) => T {
  const byView = new Map<ChargeView, T>();
  const get = (view: ChargeView): T => {
    let value = byView.get(view);
    if (value === undefined) {
      value = create(view);
      byView.set(view, value);
    }
    return value;
  };
  return hasChargeChanges(getChargeGains(input))
    ? (node) => get(getChargeView(node))
    : () => get("gained");
}
