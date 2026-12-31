import type { BuildPlan } from "./build-plan-types.js";
import type { MechanicTag } from "./data-types.js";
import {
  FOCUS_TAG_CATALOG,
  getFocusTagDefinition,
  type ProfileTagGroup,
} from "./focus-tags.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  buildPassiveConditionContext,
  parsePassiveStatLines,
  type OffensiveEffectKind,
  type ParsedPassiveStatLine,
} from "./passive-fit.js";
import { listPlannedAscendancyNodes } from "./passive-gain-sources.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  extractSurvivalPillarsFromLine,
  getSurvivalGoalOfPillar,
} from "./passive-survival.js";
import { PROFILE_FOCUS_FREE_ALLOWANCES } from "./profile-focus.js";

export interface PassiveFocusTagSuggestion {
  readonly tagId: string;
  /** Allocated nodes that support the tag. */
  readonly nodeCount: number;
  /** One of the main topics of the tree. The others are only worth offering. */
  readonly isMain: boolean;
}

/** Fewer nodes are a detour or a by-product. */
const MIN_NODES = 3;
/** A main topic has at least this share of the nodes of the strongest tag in its group. */
const MIN_SHARE_OF_STRONGEST = 1 / 2;

/** As many main topics as a focused profile has, and two defences. */
const MAX_MAIN_TAGS: Readonly<Record<ProfileTagGroup, number>> = {
  ...PROFILE_FOCUS_FREE_ALLOWANCES,
  defense: 2,
};

const TAG_OF_TARGET: Readonly<Partial<Record<ParsedPassiveStatLine["target"], string>>> = {
  minion: "Minion",
  totem: "Totem",
  companion: "Companion",
};

const TAG_OF_EFFECT: Readonly<Partial<Record<OffensiveEffectKind, string>>> = {
  meleeDamage: "Melee",
  rangedDamage: "Ranged",
  projectileDamage: "Projectile",
  projectile: "Projectile",
  spellDamage: "Spell",
  castSpeed: "Spell",
  areaDamage: "Area",
  attackAreaDamage: "Area",
  areaOfEffect: "Area",
  attackAreaOfEffect: "Area",
  damageOverTime: "DoT",
  crit: "Crit",
  warcry: "Warcry",
  strike: "Strike",
  slam: "Slam",
  channelling: "Channelling",
};

const MANA_RE = /\bincreased (?:maximum mana|mana regeneration)\b/;

function getMechanicTagId(mechanic: MechanicTag): string {
  return mechanic.endsWith("Charge") ? "Charges" : mechanic;
}

function readFocusTags(line: ParsedPassiveStatLine): string[] {
  if (line.isDrawback) return [];
  const tagIds = extractSurvivalPillarsFromLine(line).flatMap(
    (pillar) => getSurvivalGoalOfPillar(pillar) ?? [],
  ) as string[];
  if (line.known ? line.known.utilities.includes("mana") : MANA_RE.test(line.lower)) {
    tagIds.push("Mana");
  }
  for (const { kind, value } of line.conditions) {
    if (kind === "form") tagIds.push(value ?? "Shapeshift");
  }
  const target = TAG_OF_TARGET[line.target];
  if (target) {
    // "Minions deal increased Fire Damage" says nothing about the damage of the player.
    return [...tagIds, target];
  }
  if (line.scope.requiresMelee) tagIds.push("Melee");
  if (line.scope.requiresSpell) tagIds.push("Spell");
  if (line.scope.requiresProjectile) tagIds.push("Projectile");
  for (const { kind, damageType, mechanic, isGroupMember } of line.offensiveEffects) {
    const tagId = TAG_OF_EFFECT[kind];
    if (tagId) tagIds.push(tagId);
    if (damageType) tagIds.push(damageType);
    if (mechanic && !isGroupMember) tagIds.push(getMechanicTagId(mechanic));
  }
  return tagIds;
}

/**
 * Reads from the stats of the allocated main tree nodes and the planned ascendancy nodes which
 * focus tags the character has invested in. In the order of the tag catalog.
 */
export function suggestFocusTagsFromPassives(
  tree: PassiveTreeIndex,
  plan: BuildPlan,
): PassiveFocusTagSuggestion[] {
  const context = buildPassiveConditionContext(plan, { skills: [], supports: [] }, tree);
  const statsByNode = [
    ...plan.meta.importedNodeIds.flatMap((nodeId) => {
      const node = tree.getNodeById(nodeId);
      return node ? [resolvePassiveNodeForClass(node, plan.meta.className).stats] : [];
    }),
    ...listPlannedAscendancyNodes(tree, plan).map(({ stats }) => stats),
  ];

  const nodeCounts = new Map<string, number>();
  for (const stats of statsByNode) {
    const tagIds = new Set(parsePassiveStatLines(stats, context).flatMap(readFocusTags));
    for (const tagId of [...tagIds]) {
      const parent = getFocusTagDefinition(tagId)?.parentTagId;
      if (parent) tagIds.add(parent);
    }
    for (const tagId of tagIds) nodeCounts.set(tagId, (nodeCounts.get(tagId) ?? 0) + 1);
  }

  const found = FOCUS_TAG_CATALOG.flatMap((tag) => {
    const nodeCount = nodeCounts.get(tag.id) ?? 0;
    return nodeCount >= MIN_NODES ? [{ tag, nodeCount }] : [];
  });
  // "Wolf" says more than "Shapeshift" if most of the nodes agree.
  const isUmbrella = (tagId: string) =>
    found.some(
      ({ tag, nodeCount }) =>
        tag.parentTagId === tagId &&
        nodeCount >= nodeCounts.get(tagId)! * MIN_SHARE_OF_STRONGEST,
    );
  const mainTagIds = new Set(
    Object.entries(MAX_MAIN_TAGS).flatMap(([group, limit]) => {
      const ranked = found
        .filter(({ tag }) => tag.profileGroup === group && !isUmbrella(tag.id))
        .sort((a, b) => b.nodeCount - a.nodeCount);
      const strongest = ranked[0]?.nodeCount ?? 0;
      return ranked
        .slice(0, limit)
        .filter(({ nodeCount }) => nodeCount >= strongest * MIN_SHARE_OF_STRONGEST)
        .map(({ tag }) => tag.id);
    }),
  );
  return found.map(({ tag: { id }, nodeCount }) => ({
    tagId: id,
    nodeCount,
    isMain: mainTagIds.has(id),
  }));
}
