import { collectGrantedSkillIds } from "./ascendancy-granted-skills.js";
import {
  planAscendancyPoints,
  resolveAscendancyTreeName,
} from "./ascendancy-points.js";
import {
  MAX_SUPPORT_SOCKETS,
  createEmptyBuildPlan,
  updateBuildPlanMeta,
  type AscendancyPick,
  type BuildPlan,
  type BuildSkillSlot,
} from "./build-plan.js";
import type {
  PassiveNode,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import {
  checkMetaSocketSkillCompatibility,
  evaluateSupportTargets,
} from "./meta-skill-sockets.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import {
  suggestFocusTagsFromPassives,
  type PassiveFocusTagSuggestion,
} from "./passive-focus-tags.js";
import {
  PobImportError,
  type PobBuild,
  type PobGem,
  type PobSkillGroup,
  type PobTree,
} from "./pob-code.js";
import { inferDefaultSkillFocus } from "./skill-categorization.js";

/** Something in the export that the planner could not take over, or not as it was. */
export type PobImportNote =
  /** Only the active one of several trees or skill sets was read. */
  | {
      readonly kind: "otherTrees" | "otherSkillSets";
      readonly count: number;
      readonly title?: string;
    }
  | { readonly kind: "noTree" }
  | { readonly kind: "otherTreeVersion"; readonly version: string }
  | { readonly kind: "unknownNodes"; readonly nodeIds: readonly number[] }
  | { readonly kind: "unknownAscendancy"; readonly name: string }
  /** The points of both weapon sets are in the plan, which does not tell them apart. */
  | { readonly kind: "weaponSets"; readonly counts: readonly number[] }
  | {
      readonly kind:
        /** Nodes of another ascendancy than the chosen one, or that cannot be allocated. */
        | "ascendancyNodes"
        /** The node is in the plan, but not its chosen option. */
        | "nodeChoices"
        /** Neither a skill nor a support the planner knows. */
        | "unknownGems"
        | "disabledGems"
        /** Supports in a group without a skill the planner knows. */
        | "supportsWithoutSkill"
        /** Groups that PoB2 adds itself, e.g. the default attack. */
        | "generatedSkills";
      readonly names: readonly LocalizedText[];
    }
  | {
      readonly kind: "incompatibleSupports" | "tooManyGems";
      readonly gems: readonly {
        readonly skill: LocalizedText;
        readonly gem: LocalizedText;
      }[];
    };

export interface PobImport {
  /** Without focus tags. They are only suggestions. */
  readonly plan: BuildPlan;
  /** Ascendancy points spent, including the small nodes on the way to the picks. */
  readonly ascendancyPointCount: number;
  readonly focusTags: readonly PassiveFocusTagSuggestion[];
  readonly notes: readonly PobImportNote[];
}

export interface PobImportCatalog {
  readonly tree: PassiveTreeIndex;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
}

export interface PobImportOptions {
  readonly buildId: string;
  readonly name: string;
  /** Name of the support variant of each skill. */
  readonly variantName: string;
}

type CatalogGem =
  | { readonly kind: "skill"; readonly gem: SkillDefinition }
  | { readonly kind: "support"; readonly gem: SupportDefinition };

function getName({
  localizedName,
  name,
}: {
  readonly localizedName?: LocalizedText;
  readonly name: string;
}): LocalizedText {
  return localizedName ?? { en: name };
}

function uniqueNames(names: readonly LocalizedText[]): LocalizedText[] {
  return [...new Map(names.map((name) => [name.en, name])).values()];
}

function createGemFinder({ skills, supports }: PobImportCatalog) {
  const gems: readonly CatalogGem[] = [
    ...skills.map((gem) => ({ kind: "skill" as const, gem })),
    ...supports.map((gem) => ({ kind: "support" as const, gem })),
  ];
  const indexBy = (getKey: (gem: CatalogGem["gem"]) => string) => {
    const index = new Map<string, CatalogGem | null>();
    for (const entry of gems) {
      const key = getKey(entry.gem);
      // Several gems with one key are no match.
      index.set(key, index.has(key) ? null : entry);
    }
    return (key: string | undefined) => (key && index.get(key)) || undefined;
  };
  const byId = indexBy(({ id }) => id);
  const byEffect = indexBy(({ grantedEffectId }) => grantedEffectId);
  const byGem = indexBy(({ gemId }) => gemId);
  const byName = indexBy(({ name }) => name.toLowerCase());
  return ({ name, variantId, skillId, gemId }: PobGem): CatalogGem | undefined =>
    byId(variantId) ??
    byEffect(skillId) ??
    byGem(gemId) ??
    // PoB2 did not know the gem itself, e.g. a new name in an old version.
    (skillId || gemId ? undefined : byName(name.toLowerCase()));
}

/** The nodes in an order in which they can be taken, starting next to the ascendancy's start. */
function sortFromStart(
  nodes: readonly PassiveNode[],
  startId: number | undefined,
): PassiveNode[] {
  const open = new Map(nodes.map((node) => [node.id, node]));
  const sorted: PassiveNode[] = [];
  let reached = nodes.filter(
    ({ neighbors }) => startId !== undefined && neighbors.includes(startId),
  );
  while (reached.length > 0) {
    for (const node of reached) open.delete(node.id);
    sorted.push(...reached);
    const last = reached;
    reached = [...open.values()].filter(({ neighbors }) =>
      last.some(({ id }) => neighbors.includes(id)),
    );
  }
  return [...sorted, ...open.values()];
}

function readAscendancyPicks(
  tree: PassiveTreeIndex,
  pobTree: PobTree,
  ascendancyName: string | undefined,
  nodes: readonly PassiveNode[],
  startId: number | undefined,
) {
  // The chosen option is either stored apart or allocated as a node of its own.
  const allocatedIds = new Set(pobTree.nodeIds);
  const chosenIds = new Map(
    pobTree.choices.map(({ nodeId, choiceId }) => [nodeId, choiceId]),
  );
  const optionNodeIds = new Set<number>();
  const picks = new Map<number, AscendancyPick>();
  for (const { id, choices = [] } of nodes) {
    const choice =
      choices.find((option) => option.ownNode && allocatedIds.has(option.id)) ??
      choices.find((option) => option.id === chosenIds.get(id));
    if (choice?.ownNode) optionNodeIds.add(choice.id);
    picks.set(id, { nodeId: id, ...(choice ? { choiceId: choice.id } : {}) });
  }

  const planPicks = (selected: readonly AscendancyPick[]) =>
    planAscendancyPoints({
      tree,
      ascendancyName,
      picks: selected,
      pointLimit: Infinity,
    });
  const sorted = sortFromStart(nodes, startId).filter(({ id }) => !optionNodeIds.has(id));
  const toPicks = (selected: readonly PassiveNode[]) =>
    selected.map(({ id }) => picks.get(id)!);
  // The way to a notable follows from the plan, so its small nodes need no picks of their own.
  const notables = toPicks(sorted.filter((node) => node.ascendancyNotable));
  const plannedIds = new Set(planPicks(notables).nodes.map(({ nodeId }) => nodeId));
  const candidates = [
    ...notables,
    ...toPicks(sorted.filter((node) => !node.ascendancyNotable && !plannedIds.has(node.id))),
  ];
  const { steps, cost } = planPicks(candidates);
  const isPlanned = (index: number) => steps[index]!.status === "planned";
  return {
    pointCount: cost,
    picks: candidates.filter((_pick, index) => isPlanned(index)),
    notPlanned: candidates.flatMap(({ nodeId }, index) =>
      isPlanned(index) ? [] : [tree.getNodeById(nodeId)!],
    ),
  };
}

function readTree(
  tree: PassiveTreeIndex,
  pobTree: PobTree,
  ascendancyName: string | undefined,
) {
  const ascendancyTreeName =
    ascendancyName && resolveAscendancyTreeName(tree.dataset, ascendancyName);
  const unknownIds: number[] = [];
  const importedNodeIds: number[] = [];
  const ascendancyNodes: PassiveNode[] = [];
  const otherAscendancyNodes: PassiveNode[] = [];
  let startId: number | undefined;
  for (const nodeId of pobTree.nodeIds) {
    const node = tree.getNodeById(nodeId);
    if (!node) unknownIds.push(nodeId);
    else if (node.kind === "ascendancyStart") {
      if (node.ascendancyName === ascendancyTreeName) startId = nodeId;
    } else if (node.kind === "ascendancy") {
      const isOwn = node.ascendancyName === ascendancyTreeName;
      (isOwn ? ascendancyNodes : otherAscendancyNodes).push(node);
    } else if (node.kind !== "classStart" && !node.decorative) {
      importedNodeIds.push(nodeId);
    }
  }
  const { picks, notPlanned, pointCount } = readAscendancyPicks(
    tree,
    pobTree,
    ascendancyName,
    ascendancyNodes,
    startId,
  );

  const notes: PobImportNote[] = [];
  const { treeVersion } = tree.dataset.meta;
  if (pobTree.version && treeVersion && pobTree.version !== treeVersion) {
    notes.push({ kind: "otherTreeVersion", version: pobTree.version });
  }
  if (unknownIds.length > 0) notes.push({ kind: "unknownNodes", nodeIds: unknownIds });
  const lostNodes = [...otherAscendancyNodes, ...notPlanned];
  if (lostNodes.length > 0) {
    notes.push({ kind: "ascendancyNodes", names: uniqueNames(lostNodes.map(getName)) });
  }
  const allocatedIds = new Set(pobTree.nodeIds);
  const nodesWithLostChoice = pobTree.choices.flatMap(({ nodeId, choiceId }) => {
    const node = allocatedIds.has(nodeId) ? tree.getNodeById(nodeId) : undefined;
    return !node || node.choices?.some(({ id }) => id === choiceId) ? [] : [node];
  });
  if (nodesWithLostChoice.length > 0) {
    notes.push({
      kind: "nodeChoices",
      names: uniqueNames(nodesWithLostChoice.map(getName)),
    });
  }
  if (pobTree.weaponSetCounts.size > 0) {
    notes.push({
      kind: "weaponSets",
      counts: [...pobTree.weaponSetCounts]
        .sort(([a], [b]) => a - b)
        .map(([, count]) => count),
    });
  }
  return {
    importedNodeIds: importedNodeIds.sort((a, b) => a - b),
    ascendancyPicks: picks,
    ascendancyPointCount: pointCount,
    notes,
  };
}

/**
 * PoB2 adds a group for each skill of the tree, even if the user already has one with supports for
 * the same skill.
 */
function withoutRepeatedTreeSkills(slots: readonly ImportedSlot[]): readonly ImportedSlot[] {
  const isFromTree = ({ source }: ImportedSlot) => source?.startsWith("Tree:") ?? false;
  const ownSkillIds = new Set(
    slots.filter((entry) => !isFromTree(entry)).map(({ slot }) => slot.skillId),
  );
  return slots.filter(
    (entry) =>
      !isFromTree(entry) ||
      entry.slot.variants.length > 0 ||
      !ownSkillIds.has(entry.slot.skillId),
  );
}

/** PoB2 adds these groups to every build. With supports, the user has made use of them. */
function isGenerated({ source, gems }: PobSkillGroup): boolean {
  return (
    source === "Thorns" ||
    source === "Explode" ||
    (source === "Default Attack" && gems.length === 1)
  );
}

interface ImportedSlot {
  readonly slot: BuildSkillSlot;
  /** See `PobSkillGroup.source`. */
  readonly source: string | undefined;
}

function readSkills(
  groups: readonly PobSkillGroup[],
  catalog: PobImportCatalog,
  variantName: string,
) {
  const findGem = createGemFinder(catalog);
  const slots: ImportedSlot[] = [];
  const names = {
    unknownGems: [] as LocalizedText[],
    supportsWithoutSkill: [] as LocalizedText[],
    disabledGems: [] as LocalizedText[],
    generatedSkills: [] as LocalizedText[],
  };
  const gemsOfSkill = {
    incompatibleSupports: [] as { skill: LocalizedText; gem: LocalizedText }[],
    tooManyGems: [] as { skill: LocalizedText; gem: LocalizedText }[],
  };

  for (const group of groups) {
    const skills: SkillDefinition[] = [];
    const supports: SupportDefinition[] = [];
    const isGroupGenerated = isGenerated(group);
    for (const pobGem of group.gems) {
      const match = findGem(pobGem);
      const name = match ? getName(match.gem) : { en: pobGem.name };
      if (isGroupGenerated) names.generatedSkills.push(name);
      else if (!group.enabled || !pobGem.enabled) names.disabledGems.push(name);
      else if (!match) names.unknownGems.push(name);
      else if (match.kind === "skill") skills.push(match.gem);
      else supports.push(match.gem);
    }
    const [first, ...others] = skills;
    if (!first) {
      names.supportsWithoutSkill.push(...supports.map(getName));
      continue;
    }

    // Skills in the sockets of a meta skill belong to it. All others get the supports themselves.
    const socketed: SkillDefinition[] = [];
    const hosts = [first];
    for (const skill of others) {
      if (!checkMetaSocketSkillCompatibility(first, skill, socketed).compatible) {
        hosts.push(skill);
      } else if (socketed.length < MAX_SUPPORT_SOCKETS) {
        socketed.push(skill);
      } else {
        gemsOfSkill.tooManyGems.push({ skill: getName(first), gem: getName(skill) });
      }
    }

    const usedIds = new Set<string>();
    const overLimitIds = new Set<string>();
    for (const host of hosts) {
      const inside = host === first ? socketed : [];
      const accepted: SupportDefinition[] = [];
      for (const support of supports) {
        const { compatibility } = evaluateSupportTargets(host, support, inside, accepted);
        if (!compatibility.compatible) continue;
        if (inside.length + accepted.length >= MAX_SUPPORT_SOCKETS) {
          overLimitIds.add(support.id);
        } else {
          accepted.push(support);
          usedIds.add(support.id);
        }
      }
      const number = slots.length + 1;
      const variantId = `variant-${number}`;
      const variant = {
        id: variantId,
        name: variantName,
        supportIds: accepted.map(({ id }) => id),
        ...(inside.length > 0 ? { socketedSkillIds: inside.map(({ id }) => id) } : {}),
      };
      slots.push({
        source: group.source,
        slot: {
          id: `slot-${number}`,
          skillId: host.id,
          role: inferDefaultSkillFocus(host),
          ...(accepted.length + inside.length > 0
            ? { activeVariantId: variantId, variants: [variant] }
            : { variants: [] }),
        },
      });
    }
    for (const support of supports) {
      if (usedIds.has(support.id)) continue;
      const kind = overLimitIds.has(support.id) ? "tooManyGems" : "incompatibleSupports";
      gemsOfSkill[kind].push({ skill: getName(first), gem: getName(support) });
    }
  }

  const notes: PobImportNote[] = [
    ...(
      ["unknownGems", "supportsWithoutSkill", "disabledGems", "generatedSkills"] as const
    ).flatMap((kind) =>
      names[kind].length > 0 ? [{ kind, names: uniqueNames(names[kind]) }] : [],
    ),
    ...(["incompatibleSupports", "tooManyGems"] as const).flatMap((kind) =>
      gemsOfSkill[kind].length > 0 ? [{ kind, gems: gemsOfSkill[kind] }] : [],
    ),
  ];
  return { slots, notes };
}

/**
 * Turns a PoB2 export into a new build plan and lists what was left out. The main tree goes to
 * `importedNodeIds`, the ascendancy to the editable `ascendancyPlan`. Throws `PobImportError` if
 * the planner does not know the class, because every plan needs one.
 */
export function importPobBuild(
  pob: PobBuild,
  catalog: PobImportCatalog,
  { buildId, name, variantName }: PobImportOptions,
): PobImport {
  const { tree } = catalog;
  const findName = (names: readonly string[], wanted = "") =>
    names.find((entry) => entry.toLowerCase() === wanted.toLowerCase());
  const { classes } = tree.dataset;
  const className = findName(
    classes.map((entry) => entry.name),
    pob.className,
  );
  if (!className) throw new PobImportError("unknownClass", pob.className);
  const ascendancyName = findName(
    classes.find((entry) => entry.name === className)!.ascendancies,
    pob.ascendancyName,
  );

  const treeResult = pob.tree && readTree(tree, pob.tree, ascendancyName);
  const skillResult = readSkills(pob.skillGroups, catalog, variantName);
  const notes: PobImportNote[] = [];
  if (pob.treeCount > 1) {
    notes.push({ kind: "otherTrees", count: pob.treeCount - 1, title: pob.tree?.title });
  }
  if (pob.skillSetCount > 1) {
    notes.push({
      kind: "otherSkillSets",
      count: pob.skillSetCount - 1,
      title: pob.skillSetTitle,
    });
  }
  if (pob.ascendancyName && !ascendancyName) {
    notes.push({ kind: "unknownAscendancy", name: pob.ascendancyName });
  }
  if (!treeResult) notes.push({ kind: "noTree" });
  notes.push(...(treeResult?.notes ?? []), ...skillResult.notes);

  const base = updateBuildPlanMeta(
    createEmptyBuildPlan({ id: buildId, name, className, ascendancyName }),
    { level: pob.level },
  );
  const planWithTree: BuildPlan = {
    ...base,
    meta: { ...base.meta, importedNodeIds: treeResult?.importedNodeIds ?? [] },
    ...(treeResult && treeResult.ascendancyPicks.length > 0
      ? { ascendancyPlan: { picks: treeResult.ascendancyPicks } }
      : {}),
  };
  const grantedIds = collectGrantedSkillIds(tree, planWithTree);
  const plan: BuildPlan = {
    ...planWithTree,
    skillSlots: withoutRepeatedTreeSkills(skillResult.slots).map(({ slot }) =>
      grantedIds.has(slot.skillId!) ? { ...slot, grantedByAscendancy: true } : slot,
    ),
  };
  return {
    plan,
    ascendancyPointCount: treeResult?.ascendancyPointCount ?? 0,
    focusTags: suggestFocusTagsFromPassives(tree, plan),
    notes,
  };
}
