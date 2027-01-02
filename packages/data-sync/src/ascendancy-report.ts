import {
  findCuratedPassive,
  resolveAscendancyTreeName,
  resolvePassiveNodeForClass,
  splitStatSentences,
  type GeneratedTreeDataset,
  type PassiveNode,
  type SkillDefinition,
} from "@poe2-planner/domain";

const GRANTS_SKILL_RE = /^Grants Skill: (.+)$/;

type StatSource = Pick<PassiveNode, "name" | "stats">;

/**
 * All texts a node can have: its own, its class variants and its options. Options with a node of
 * their own are left out, that node brings the same text.
 */
function listStatSources(node: PassiveNode): StatSource[] {
  return [
    node,
    ...Object.values(node.classVariants ?? {}).map((variant) => ({
      name: variant.name ?? node.name,
      stats: variant.stats ?? [],
    })),
    ...(node.choices ?? []).filter((choice) => !choice.ownNode),
  ];
}

/**
 * "Grants Skill: …" line -> ID in the skill catalog. A name that is missing there or stands for
 * several skills has no entry.
 */
export function resolveGrantedSkills(
  nodes: readonly PassiveNode[],
  skills: readonly Pick<SkillDefinition, "id" | "name">[],
): Readonly<Record<string, string>> {
  const idsByName = new Map<string, string[]>();
  for (const { id, name } of skills) {
    const key = name.toLowerCase();
    idsByName.set(key, [...(idsByName.get(key) ?? []), id]);
  }
  const found = new Map<string, string>();
  for (const node of nodes) {
    if (node.kind !== "ascendancy") continue;
    for (const line of listStatSources(node).flatMap(({ stats }) => stats)) {
      const name = line.match(GRANTS_SKILL_RE)?.[1]?.trim().toLowerCase();
      const ids = name ? (idsByName.get(name) ?? []) : [];
      if (ids.length === 1) found.set(line, ids[0]!);
    }
  }
  return Object.fromEntries(
    [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

export interface AscendancyDataGaps {
  readonly notablesWithoutIcon: readonly string[];
  readonly grantsWithoutSkill: readonly string[];
  /** Nodes, options and renamed variants that stay English in the German UI. */
  readonly namesWithoutGerman: readonly string[];
}

/** Ascendancy data that the sources do not provide, as "Ascendancy: name". */
export function findAscendancyDataGaps(
  tree: GeneratedTreeDataset,
): AscendancyDataGaps {
  const notablesWithoutIcon = new Set<string>();
  const grantsWithoutSkill = new Set<string>();
  const namesWithoutGerman = new Set<string>();
  for (const node of tree.nodes) {
    if (node.kind !== "ascendancy") continue;
    if (node.ascendancyNotable && !node.iconFile) {
      notablesWithoutIcon.add(`${node.ascendancyName}: ${node.name}`);
    }
    const variants = Object.values(node.classVariants ?? {}).filter(
      ({ name }) => name && name !== node.name,
    );
    for (const { name, localizedName } of [node, ...variants, ...(node.choices ?? [])]) {
      if (!localizedName?.de) {
        namesWithoutGerman.add(`${node.ascendancyName}: ${name}`);
      }
    }
    for (const line of listStatSources(node).flatMap(({ stats }) => stats)) {
      const skillName = line.match(GRANTS_SKILL_RE)?.[1];
      if (skillName && !tree.grantedSkills?.[line]) {
        grantsWithoutSkill.add(`${node.ascendancyName}: ${skillName}`);
      }
    }
  }
  return {
    notablesWithoutIcon: [...notablesWithoutIcon].sort(),
    grantsWithoutSkill: [...grantsWithoutSkill].sort(),
    namesWithoutGerman: [...namesWithoutGerman].sort(),
  };
}

export interface AscendancyCoverage {
  readonly ascendancyName: string;
  readonly notableCount: number;
  /** Lines of all nodes and options. Equal lines of one node count once. */
  readonly interpretedLines: number;
  readonly openLines: number;
  /** Open lines that grant a skill from the catalog. */
  readonly openLinesWithSkill: number;
  /** Notables with an entry in `data/curated/passives.yaml`, also only for an option. */
  readonly curatedNotables: readonly string[];
  /** Notables without any interpreted line, also not in an option, and without an entry. */
  readonly openNotables: readonly string[];
  /** Those of `openNotables` that grant a skill from the catalog. */
  readonly openNotablesWithSkill: readonly string[];
}

function listAscendancyNodes(
  tree: GeneratedTreeDataset,
  ascendancyName: string,
): PassiveNode[] {
  const treeName = resolveAscendancyTreeName(tree, ascendancyName);
  const nodes = tree.nodes.filter(
    (node) =>
      treeName && node.kind === "ascendancy" && node.ascendancyName === treeName,
  );
  return nodes.map((node) => {
    const { classVariants: _resolved, ...resolved } =
      resolvePassiveNodeForClass(node, ascendancyName);
    return resolved;
  });
}

/** Lines that PoB2 interprets on their own, or as part of a sentence over several lines. */
function listInterpretedLines(
  stats: readonly string[],
  { statEffects = {} }: GeneratedTreeDataset,
): string[] {
  const sentences = splitStatSentences(stats);
  return sentences.flatMap(({ statIndex, text }, index) => {
    const lines = stats.slice(statIndex, sentences[index + 1]?.statIndex);
    return statEffects[text] ? lines : lines.filter((line) => statEffects[line]);
  });
}

export function buildAscendancyCoverage(
  tree: GeneratedTreeDataset,
): AscendancyCoverage[] {
  return tree.classes
    .flatMap(({ ascendancies }) => ascendancies)
    .sort()
    .map((ascendancyName) => {
      const nodes = listAscendancyNodes(tree, ascendancyName);
      let interpretedLines = 0;
      let openLines = 0;
      let openLinesWithSkill = 0;
      const curatedNotables: string[] = [];
      const openNotables: string[] = [];
      const openNotablesWithSkill: string[] = [];
      for (const node of nodes) {
        const sources = listStatSources(node);
        const lines = [...new Set(sources.flatMap(({ stats }) => stats))];
        const interpreted = new Set(
          sources.flatMap(({ stats }) => listInterpretedLines(stats, tree)),
        );
        const open = lines.filter((line) => !interpreted.has(line));
        const withSkill = open.filter((line) => tree.grantedSkills?.[line]);
        interpretedLines += lines.length - open.length;
        openLines += open.length;
        openLinesWithSkill += withSkill.length;
        if (!node.ascendancyNotable) continue;
        const isCurated = node.choices
          ? node.choices.some(({ id, name }) => findCuratedPassive(tree, node.id, name, id))
          : findCuratedPassive(tree, node.id, node.name) !== undefined;
        if (isCurated) {
          curatedNotables.push(node.name);
          continue;
        }
        if (open.length === lines.length) {
          openNotables.push(node.name);
          if (withSkill.length > 0) openNotablesWithSkill.push(node.name);
        }
      }
      return {
        ascendancyName,
        notableCount: nodes.filter((node) => node.ascendancyNotable).length,
        interpretedLines,
        openLines,
        openLinesWithSkill,
        curatedNotables: curatedNotables.sort(),
        openNotables: openNotables.sort(),
        openNotablesWithSkill: openNotablesWithSkill.sort(),
      };
    });
}

/** Markdown table, one row per ascendancy. */
export function formatAscendancyReport(tree: GeneratedTreeDataset): string {
  return [
    "| Aszendenz | Notables | Gedeutete Zeilen | Offene Zeilen (davon Skill im Katalog) | Von Hand beschrieben | Notables ohne gedeutete Zeile (davon Skill im Katalog) | Namen (* = Skill im Katalog) |",
    "| :-- | --: | --: | --: | --: | --: | :-- |",
    ...buildAscendancyCoverage(tree).map((row) => {
      const names = row.openNotables.map((name) =>
        row.openNotablesWithSkill.includes(name) ? `${name}*` : name,
      );
      return `| ${row.ascendancyName} | ${row.notableCount} | ${row.interpretedLines} | ${row.openLines} (${row.openLinesWithSkill}) | ${row.curatedNotables.length} | ${row.openNotables.length} (${row.openNotablesWithSkill.length}) | ${names.join(", ")} |`;
    }),
  ].join("\n");
}
