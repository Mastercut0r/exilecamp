import type {
  ResolvedBuildSlotMechanics,
  SlotMechanicEntry,
} from "./combo-graph.js";
import type { SkillDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { DAMAGE_TYPE_FILTER_META } from "./skill-discovery.js";

/** Shares of one base damage type, before any gear or support modifiers. */
export interface ProfileDamageConversion {
  readonly skillId: string;
  readonly skillName: LocalizedText;
  readonly from: string;
  readonly targets: readonly {
    readonly to: string;
    readonly percent: number;
  }[];
  readonly remainingPercent: number;
}

const damageTags = new Map<string, string>(
  DAMAGE_TYPE_FILTER_META.map(({ id, focusTagId }) => [id, focusTagId]),
);

export function readSkillConversions(
  skill: SkillDefinition,
): readonly ProfileDamageConversion[] {
  const groups = new Map<string, { to: string; percent: number }[]>();
  for (const { id, value } of skill.constantStats) {
    // Excludes minions, triggered non-skill damage and conditional modifiers.
    const match =
      /^active_skill_base_([a-z]+)_damage_%_to_convert_to_([a-z]+)$/.exec(id);
    if (!match) continue;
    const from = damageTags.get(match[1]!);
    const to = damageTags.get(match[2]!);
    if (!from || !to || from === to || !Number.isFinite(value) || value <= 0)
      continue;
    const targets = groups.get(from) ?? [];
    targets.push({ to, percent: value });
    groups.set(from, targets);
  }

  const conversions: ProfileDamageConversion[] = [];
  for (const [from, targets] of groups) {
    const total = targets.reduce((sum, t) => sum + t.percent, 0);
    if (
      total > 100 ||
      new Set(targets.map((t) => t.to)).size !== targets.length
    )
      continue;
    conversions.push({
      skillId: skill.id,
      skillName: skill.localizedName,
      from,
      targets,
      remainingPercent: 100 - total,
    });
  }
  return conversions;
}

/** Skill-specific conditions that the generic producer/consumer tags omit.
 * These explain active slots only and never contribute to the compass score. */
export type ProfileSkillInteraction =
  | "lunarFreeze"
  | "howlFreeze"
  | "shredFragments"
  | "shredCrossSlash"
  | "pounceCrossSlash"
  | "heraldShatter"
  | "heraldNeedsAttack";

export function assessActiveSkills(
  slots: readonly ResolvedBuildSlotMechanics[],
) {
  const skills = slots.flatMap((slot) => [
    slot.skill,
    ...slot.activeSocketedSkills,
  ]);
  const active = new Map(skills.map((skill) => [skill.id, skill]));
  const hasNonHeraldAttackHit = skills.some(
    ({ skillTypes }) =>
      skillTypes.includes("Attack") &&
      skillTypes.includes("Hit") &&
      !skillTypes.includes("Herald"),
  );
  const notes: ProfileSkillInteraction[] = [];
  if (active.get("LunarAssault")?.produces.includes("Freeze")) {
    notes.push("lunarFreeze");
  }
  if (active.get("WolfArcticHowl")?.produces.includes("Freeze")) {
    notes.push("howlFreeze");
  }
  const crossSlash = active.get("WolfCrossSlash");
  const shred = active.get("WolfShred");
  if (shred?.consumes.includes("Freeze") && shred.tags.includes("fragment")) {
    const hasFreeze = slots.some((slot) =>
      slot.produces.some(({ mechanic }) => mechanic === "Freeze"),
    );
    notes.push(hasFreeze && crossSlash ? "shredCrossSlash" : "shredFragments");
  }
  if (
    active.get("WolfPounce")?.produces.includes("Mark") &&
    crossSlash?.consumes.includes("Mark")
  ) {
    notes.push("pounceCrossSlash");
  }
  // Freeze alone never proves a shatter. Describe the prerequisite only.
  if (active.get("HeraldOfIce")?.consumes.includes("Freeze")) {
    notes.push(hasNonHeraldAttackHit ? "heraldShatter" : "heraldNeedsAttack");
  }
  // An unmet requirement is still a consumer. Only count a synergy if
  // at least one source in the slot can use the provided mechanic.
  function canUseMechanic({ mechanic, sources }: SlotMechanicEntry) {
    if (mechanic !== "Freeze" || hasNonHeraldAttackHit) return true;
    return sources.some(
      (src) => src.kind === "support" || src.skillId !== "HeraldOfIce",
    );
  }
  return { notes, canUseMechanic };
}
