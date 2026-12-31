import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  ENEMY_MECHANIC_STATE_RULES,
  WEAPON_RULES,
  buildSlotProfiles,
  extractSkillWeapons,
  parsePassiveStatLine,
  type PassiveDamageType,
  type ResolvedSlotProfile,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import { IMMOBILISED_STATE, IMMOBILISING_MECHANICS } from "./passive-reach.js";
import type { PassiveRoute } from "./passive-route.js";

// ---------------------------------------------------------------------------
// Public Contract (#279)
// ---------------------------------------------------------------------------

export interface PassiveDamageGainCase {
  /** States of the enemy that the bonus needs, see `PassiveEnemyState.value`. */
  readonly enemyStates: readonly string[];
  /** Other conditions as written in the stat line, e.g. "while Surrounded". */
  readonly clauses: readonly string[];
}

/**
 * What the "increased Damage" of a passive adds to the hits of some skills at most. "Increased"
 * values add up, so every other source makes the gain smaller. Whatever the planner does not know,
 * or is not sure about, is left out: the result stays an upper bound.
 */
export interface PassiveDamageGain {
  /** Skills with the same result, in the order of the build. */
  readonly slotIds: readonly string[];
  /** Upper bound in percent, not rounded. */
  readonly percent: number;
  /** Increased damage from the other nodes in percent. Negative if "reduced" prevails. */
  readonly fromRoute: number;
  /**
   * When the bonus applies. Several cases stand for separate bonuses that add this much each. A case
   * without any condition always applies. Never empty.
   */
  readonly cases: readonly PassiveDamageGainCase[];
}

export interface CreatePassiveDamageGainsInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly catalog: ComboCatalog;
  /** Result of `planPassiveRoute` for the same build. */
  readonly route: PassiveRoute;
}

// ---------------------------------------------------------------------------
// Reading Stat Lines
// ---------------------------------------------------------------------------

type DamageScope = "attack" | "spell" | "melee" | "projectile" | "area";

/** "20% increased Melee Damage with Spears against Immobilised Enemies while Surrounded" */
export interface IncreasedDamageLine {
  /** Percent, negative for "reduced". */
  readonly value: number;
  readonly scopes: readonly DamageScope[];
  /** PoB2 skill types. A skill needs all of them. */
  readonly skillTypes: readonly string[];
  readonly damageType?: PassiveDamageType;
  /** A name from `WEAPON_RULES`. */
  readonly weapon?: string;
  readonly enemyStates: readonly string[];
  readonly clauses: readonly string[];
}

/** Someone else's damage, damage over time, and critical damage follow their own rules. */
const OTHER_DAMAGE_RE =
  /^(?:minions?|companions?|allies|enemies|withered|hits\s+against\s+you)\b|\bdamage\s+(?:over\s+time|bonus|taken)\b|\b(?:increased|reduced)\s+(?:critical|minion|thorns)\b/i;

/** Up to three words: "increased Spell Area Damage", not "increased Stun Buildup with Melee Damage". */
const DAMAGE_INCREASE_RE =
  /\b(?:increased|reduced)\s+(?:(?!with\b)\w+\s+){0,3}damage\b/i;

const DAMAGE_LINE_RE =
  /^(?:(.+?)\s+(?:deal|have)\s+)?(\d+(?:\.\d+)?)%\s+(increased|reduced)\s+((?:\w+\s+)*?)damage(?:\s+(.+))?$/i;

interface Limit {
  readonly scopes?: readonly DamageScope[];
  readonly skillType?: string;
}

const LIMIT_BY_SUBJECT: Readonly<Record<string, Limit>> = {
  "attack skills": { scopes: ["attack"] },
  attacks: { scopes: ["attack"] },
  "channelling skills": { skillType: "Channel" },
  "detonator skills": { skillType: "Detonator" },
  "herald skills": { skillType: "Herald" },
  projectiles: { scopes: ["projectile"] },
  spells: { scopes: ["spell"] },
};

const LIMIT_BY_WORD: Readonly<Record<string, Limit>> = {
  area: { scopes: ["area"] },
  attack: { scopes: ["attack"] },
  grenade: { skillType: "Grenade" },
  melee: { scopes: ["melee"] },
  projectile: { scopes: ["projectile"] },
  spell: { scopes: ["spell"] },
};

const TYPE_BY_WORD: Readonly<Record<string, PassiveDamageType>> = {
  chaos: "Chaos",
  cold: "Cold",
  elemental: "Elemental",
  fire: "Fire",
  lightning: "Lightning",
  physical: "Physical",
};

const SHAPESHIFTED = "while Shapeshifted";
const SHAPESHIFTED_RE = /\s*\bwhile\s+shapeshifted$/i;
const WITH_WEAPON_RE =
  /^with\s+((?:one|two)\s+handed\s+(melee\s+)?weapons|\w+)(?=\s|$)/i;
/** The value depends on something the planner does not count. */
const VARIABLE_VALUE_RE = /\b(?:per|each|up\s+to)\b/i;
const CLAUSE_RE = /^(?:while|if|against|on\s+targets)\b/i;

/**
 * Reads the bonus to hit damage from a stat line. "unclear" means there is one, but not what it is
 * worth or which skills it helps. `undefined`: the line has none.
 *
 * Reads the text and not `statEffects`: those only cover notables, and PoB2 drops conditions and
 * multipliers such as "per 10 Strength".
 */
export function readIncreasedDamage(
  line: string,
): IncreasedDamageLine | "unclear" | undefined {
  if (OTHER_DAMAGE_RE.test(line) || !DAMAGE_INCREASE_RE.test(line)) {
    return undefined;
  }
  const match = line.match(DAMAGE_LINE_RE);
  if (!match || VARIABLE_VALUE_RE.test(line)) return "unclear";
  const [, subject, amount, direction, words = "", tail = ""] = match;

  const scopes = new Set<DamageScope>();
  const skillTypes = new Set<string>();
  const addLimit = (limit: Limit | undefined) => {
    for (const scope of limit?.scopes ?? []) scopes.add(scope);
    if (limit?.skillType) skillTypes.add(limit.skillType);
    return limit !== undefined;
  };
  if (subject && !addLimit(LIMIT_BY_SUBJECT[subject.toLowerCase()])) {
    return "unclear";
  }
  let damageType: PassiveDamageType | undefined;
  for (const word of words.toLowerCase().split(/\s+/).filter(Boolean)) {
    if (TYPE_BY_WORD[word] && !damageType) damageType = TYPE_BY_WORD[word];
    else if (!addLimit(LIMIT_BY_WORD[word])) return "unclear";
  }

  let rest = tail.trim();
  const take = (re: RegExp): RegExpMatchArray | undefined => {
    const found = rest.match(re);
    if (!found || found.index !== 0) return undefined;
    rest = rest.slice(found[0].length).trim();
    return found;
  };
  const clauses: string[] = [];
  if (SHAPESHIFTED_RE.test(rest)) {
    rest = rest.replace(SHAPESHIFTED_RE, "");
    clauses.push(SHAPESHIFTED);
  }
  take(/^with\s+hits(?=\s|$)/i);
  let weapon: string | undefined;
  if (take(/^with\s+attack(?:s|\s+skills)(?=\s|$)/i)) scopes.add("attack");
  else if (take(/^with\s+spells(?=\s|$)/i)) scopes.add("spell");
  else {
    const withWeapon = take(WITH_WEAPON_RE);
    if (withWeapon) {
      weapon = WEAPON_RULES.find(({ re }) => re.test(withWeapon[1]!))?.name;
      if (!weapon) return "unclear";
      scopes.add("attack");
      if (withWeapon[2]) scopes.add("melee");
    }
  }
  const state = ENEMY_MECHANIC_STATE_RULES.find(({ re }) => take(re))?.mechanic;
  if (rest !== "") {
    if (!CLAUSE_RE.test(rest)) return "unclear";
    clauses.unshift(rest);
  }

  return {
    value: Number(amount) * (direction!.toLowerCase() === "reduced" ? -1 : 1),
    scopes: [...scopes],
    skillTypes: [...skillTypes],
    ...(damageType ? { damageType } : {}),
    ...(weapon ? { weapon } : {}),
    enemyStates: state ? [state] : [],
    clauses,
  };
}

// ---------------------------------------------------------------------------
// Matching Lines and Skills
// ---------------------------------------------------------------------------

/** How much of a skill's hit a bonus covers. "part" also means that it is not certain. */
type Coverage = "whole" | "part" | "none";

function coversScope(scope: DamageScope, has: (type: string) => boolean): Coverage {
  switch (scope) {
    case "attack":
      return has("Attack") ? "whole" : "none";
    case "spell":
      return has("Spell") ? "whole" : "none";
    // Skills with both have a melee hit and separate projectiles.
    case "melee":
      if (!has("Melee")) return "none";
      return has("Projectile") ? "part" : "whole";
    case "projectile":
      if (!has("Projectile")) return "none";
      return has("Melee") ? "part" : "whole";
    // The arrow or the strike itself is no area damage, only the explosion around it.
    case "area":
      if (!has("Area")) return "none";
      return has("Projectile") || has("Strike") ? "part" : "whole";
  }
}

function coversWeapon(weapon: string, { skill, weapons }: ResolvedSlotProfile): Coverage {
  const requirements = skill.weaponRequirements ?? [];
  const alwaysUses = (name: string) =>
    requirements.length > 0 &&
    requirements.every((requirement) =>
      extractSkillWeapons({
        ...skill,
        skillTypes: [],
        weaponRequirements: [requirement],
      }).has(name),
    );
  if (alwaysUses(weapon)) return "whole";
  const isHanded = weapon === "OneHanded" || weapon === "TwoHanded";
  if (isHanded && alwaysUses(weapon === "OneHanded" ? "TwoHanded" : "OneHanded")) {
    return "none";
  }
  const isPossible =
    isHanded ||
    weapons.has(weapon) ||
    requirements.some((requirement) => /^any\b/i.test(requirement));
  return isPossible ? "part" : "none";
}

const ELEMENTS: readonly PassiveDamageType[] = ["Cold", "Fire", "Lightning"];

const includesType = (outer: PassiveDamageType, inner: PassiveDamageType) =>
  outer === inner || (outer === "Elemental" && ELEMENTS.includes(inner));

/** Never "none": weapons and extra damage can add any type. */
function coversType(
  type: PassiveDamageType,
  { damageTypes }: ResolvedSlotProfile,
): Coverage {
  const own = [...damageTypes].filter((entry) => entry !== "Elemental");
  return own.length > 0 && own.every((entry) => includesType(type, entry))
    ? "whole"
    : "part";
}

function getCoverage(line: IncreasedDamageLine, slot: ResolvedSlotProfile): Coverage {
  const has = (type: string) => slot.skill.skillTypes.includes(type);
  const coverages = [
    ...line.scopes.map((scope) => coversScope(scope, has)),
    ...line.skillTypes.map((type): Coverage => (has(type) ? "whole" : "none")),
    ...(line.weapon ? [coversWeapon(line.weapon, slot)] : []),
  ];
  if (coverages.includes("none")) return "none";
  if (line.damageType) coverages.push(coversType(line.damageType, slot));
  return coverages.includes("part") ? "part" : "whole";
}

const conditionKey = ({ enemyStates, clauses }: PassiveDamageGainCase) =>
  JSON.stringify([enemyStates, clauses.map((clause) => clause.toLowerCase())]);

/** Does `needed` hold for certain whenever `given` does? */
function isImplied(
  needed: PassiveDamageGainCase,
  given: PassiveDamageGainCase,
): boolean {
  const givenClauses = given.clauses.map((clause) => clause.toLowerCase());
  return (
    needed.clauses.every((clause) => givenClauses.includes(clause.toLowerCase())) &&
    needed.enemyStates.every(
      (state) =>
        given.enemyStates.includes(state) ||
        (state === IMMOBILISED_STATE &&
          given.enemyStates.some((other) =>
            (IMMOBILISING_MECHANICS as readonly string[]).includes(other),
          )),
    )
  );
}

/** A skill of an animal form is only used while shapeshifted, so that is no condition for it. */
function withoutOwnForm(
  line: IncreasedDamageLine,
  { forms }: ResolvedSlotProfile,
): IncreasedDamageLine {
  if (!forms.has("Shapeshift")) return line;
  return {
    ...line,
    clauses: line.clauses.filter((clause) => clause !== SHAPESHIFTED),
  };
}

const dealsOwnHits = ({
  skill,
  isAttack,
  isDamaging,
  isMinion,
  isCompanion,
}: ResolvedSlotProfile) =>
  isDamaging &&
  (isAttack || skill.skillTypes.includes("Hit")) &&
  !isMinion &&
  !isCompanion;

// ---------------------------------------------------------------------------
// Upper Bound
// ---------------------------------------------------------------------------

type SlotGain = Omit<PassiveDamageGain, "slotIds">;

/**
 * `own`: lines of the passive. `others`: lines of all other nodes. Every set of conditions that a
 * line of the passive has is measured on its own.
 */
function measureSlot(
  slot: ResolvedSlotProfile,
  own: readonly IncreasedDamageLine[],
  others: readonly IncreasedDamageLine[],
): SlotGain[] {
  const lines = own
    .map((line) => withoutOwnForm(line, slot))
    .filter((line) => getCoverage(line, slot) !== "none");
  if (lines.some((line) => getCoverage(line, slot) === "part")) return [];

  const otherLines = others.map((line) => ({
    line: withoutOwnForm(line, slot),
    coverage: getCoverage(line, slot),
  }));
  const conditions = new Map(lines.map((line) => [conditionKey(line), line]));
  const gains = new Map<string, SlotGain & { cases: PassiveDamageGainCase[] }>();
  for (const given of conditions.values()) {
    const active = lines.filter((line) => isImplied(line, given));
    const bonus = active.reduce((sum, { value }) => sum + value, 0);

    let fromRoute = 0;
    for (const { line, coverage } of otherLines) {
      if (coverage === "none") continue;
      // Any chance of less damage has to count, or the result would be no upper bound.
      const counts =
        line.value < 0 ||
        // Weapons or extra damage may add other types, even to a skill with a single one. So a
        // bonus to one type only counts next to a bonus to the same damage.
        (coverage === "whole" &&
          isImplied(line, given) &&
          active.every(
            ({ damageType }) =>
              line.damageType === undefined ||
              (damageType !== undefined && includesType(line.damageType, damageType)),
          ));
      if (counts) fromRoute += line.value;
    }
    if (bonus <= 0 || fromRoute <= -100) continue;

    const { enemyStates, clauses } = given;
    const key = `${bonus}:${fromRoute}`;
    const same = gains.get(key);
    if (same) same.cases.push({ enemyStates, clauses });
    else {
      gains.set(key, {
        percent: (bonus / (100 + fromRoute)) * 100,
        fromRoute,
        cases: [{ enemyStates, clauses }],
      });
    }
  }
  return [...gains.values()];
}

/**
 * Tells for any passive what its increased damage adds at most next to the nodes of the route and
 * the imported ones. Without any such node there is nothing to compare with, so the list is empty.
 */
export function createPassiveDamageGains({
  tree,
  buildPlan,
  catalog,
  route,
}: CreatePassiveDamageGainsInput): (nodeId: number) => readonly PassiveDamageGain[] {
  const { className, importedNodeIds } = buildPlan.meta;
  const { slots, context } = buildSlotProfiles(buildPlan, catalog, tree);
  const hitSlots = slots.filter(dealsOwnHits);
  const statsOf = (nodeId: number): readonly string[] => {
    const node = tree.getNodeById(nodeId);
    return node ? resolvePassiveNodeForClass(node, className).stats : [];
  };

  const takenNodeIds = new Set([...route.nodeIds, ...importedNodeIds]);
  const takenLines = [...takenNodeIds].flatMap((nodeId) =>
    statsOf(nodeId).flatMap((stat) => {
      const line = readIncreasedDamage(stat);
      return line && line !== "unclear" ? [{ nodeId, line }] : [];
    }),
  );

  const measure = (nodeId: number): readonly PassiveDamageGain[] => {
    const own: IncreasedDamageLine[] = [];
    for (const [index, stat] of statsOf(nodeId).entries()) {
      const line = readIncreasedDamage(stat);
      if (!line) continue;
      // A part of the bonus would be missing, so there is no upper bound.
      if (line === "unclear") return [];
      const { conditions } = parsePassiveStatLine(stat, index, context);
      // `coversWeapon` checks "with Bows" for each skill, but not "while Dual Wielding".
      const isMissing = conditions.some(
        ({ kind, state }) =>
          state === "missing" && !(kind === "weapon" && line.weapon !== undefined),
      );
      if (!isMissing) own.push(line);
    }
    if (own.length === 0) return [];

    const others = takenLines
      .filter((entry) => entry.nodeId !== nodeId)
      .map(({ line }) => line);
    const gains = new Map<string, SlotGain & { slotIds: string[] }>();
    for (const slot of hitSlots) {
      for (const gain of measureSlot(slot, own, others)) {
        const key = JSON.stringify(gain);
        const same = gains.get(key);
        if (same) same.slotIds.push(slot.slot.id);
        else gains.set(key, { ...gain, slotIds: [slot.slot.id] });
      }
    }
    return [...gains.values()];
  };

  const cache = new Map<number, readonly PassiveDamageGain[]>();
  return (nodeId) => {
    if (takenNodeIds.size === 0) return [];
    let gains = cache.get(nodeId);
    if (!gains) {
      gains = measure(nodeId);
      cache.set(nodeId, gains);
    }
    return gains;
  };
}
