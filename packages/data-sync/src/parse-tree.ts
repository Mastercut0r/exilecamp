import type {
  GeneratedDatasetMeta,
  GeneratedTreeDataset,
  PassiveClassDefinition,
  PassiveNode,
  PassiveNodeKind,
} from "@poe2-planner/domain";

interface RawTreeConnection {
  readonly id: number;
  readonly orbit?: number;
}

interface RawTreeNode {
  readonly skill: number;
  readonly name?: string;
  readonly stats?: readonly string[];
  readonly connections?: readonly RawTreeConnection[];
  readonly group?: number;
  readonly orbit?: number;
  readonly orbitIndex?: number;
  readonly isNotable?: boolean;
  readonly isKeystone?: boolean;
  readonly isJewelSocket?: boolean;
  readonly isAscendancyStart?: boolean;
  readonly ascendancyName?: string;
  readonly classesStart?: readonly string[];
  readonly recipe?: readonly string[];
}

interface RawTreeGroup {
  readonly x: number;
  readonly y: number;
}

interface RawTreeClass {
  readonly name: string;
  readonly ascendancies?: readonly { readonly name: string }[];
}

export interface RawPob2TreeJson {
  readonly classes: readonly RawTreeClass[];
  readonly groups: Readonly<Record<string, RawTreeGroup | null>>;
  readonly nodes: Readonly<Record<string, RawTreeNode>>;
  readonly constants: {
    readonly orbitRadii: readonly number[];
    readonly skillsPerOrbit: readonly number[];
    readonly orbitAnglesByOrbit?: readonly (readonly number[])[];
  };
  readonly min_x: number;
  readonly max_x: number;
  readonly min_y: number;
  readonly max_y: number;
}

function computeOrbitAngleRadians(
  constants: RawPob2TreeJson["constants"],
  orbit: number,
  orbitIndex: number,
): number {
  const precomputed = constants.orbitAnglesByOrbit?.[orbit]?.[orbitIndex];
  if (typeof precomputed === "number") {
    return precomputed;
  }
  const skillsInOrbit = constants.skillsPerOrbit[orbit] ?? 1;
  if (skillsInOrbit <= 0) return 0;
  return (2 * Math.PI * orbitIndex) / skillsInOrbit;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function classifyNode(raw: RawTreeNode): PassiveNodeKind {
  if (raw.classesStart && raw.classesStart.length > 0) return "classStart";
  if (raw.isAscendancyStart) return "ascendancyStart";
  if (raw.ascendancyName) return "ascendancy";
  if (raw.isKeystone) return "keystone";
  if (raw.isNotable) return "notable";
  if (raw.isJewelSocket) return "jewel";
  return "small";
}

export function parsePob2TreeJson(
  rawJsonText: string,
  meta: GeneratedDatasetMeta,
): GeneratedTreeDataset {
  const raw = JSON.parse(rawJsonText) as RawPob2TreeJson;
  const rawNodesById = new Map<number, RawTreeNode>();

  for (const [key, node] of Object.entries(raw.nodes)) {
    const id = typeof node.skill === "number" ? node.skill : Number(key);
    if (!Number.isFinite(id)) continue;
    rawNodesById.set(id, { ...node, skill: id });
  }

  // Symmetrize edges: tree.json stores connections in only one direction!
  const adjacency = new Map<number, Set<number>>();
  for (const id of rawNodesById.keys()) {
    adjacency.set(id, new Set<number>());
  }

  for (const [id, node] of rawNodesById) {
    for (const conn of node.connections ?? []) {
      const targetId = conn.id;
      if (targetId === id || !rawNodesById.has(targetId)) continue;
      adjacency.get(id)?.add(targetId);
      adjacency.get(targetId)?.add(id);
    }
  }

  const classStartByClass = new Map<string, number>();
  const nodes: PassiveNode[] = [];

  for (const [id, node] of rawNodesById) {
    const group =
      node.group !== undefined ? raw.groups[String(node.group)] : undefined;
    const orbit = node.orbit ?? 0;
    const orbitIndex = node.orbitIndex ?? 0;
    const radius = raw.constants.orbitRadii[orbit] ?? 0;
    const angle = computeOrbitAngleRadians(raw.constants, orbit, orbitIndex);

    const x = round1((group?.x ?? 0) + radius * Math.sin(angle));
    const y = round1((group?.y ?? 0) - radius * Math.cos(angle));

    const kind = classifyNode(node);
    const neighbors = [...(adjacency.get(id) ?? [])].sort((a, b) => a - b);

    if (node.classesStart) {
      for (const cls of node.classesStart) {
        classStartByClass.set(cls, id);
      }
    }

    const isAnointOnly =
      kind === "notable" && !node.ascendancyName && neighbors.length === 0;

    nodes.push({
      id,
      name: node.name ?? "",
      kind,
      stats: node.stats ? [...node.stats] : [],
      neighbors,
      x,
      y,
      ...(node.ascendancyName ? { ascendancyName: node.ascendancyName } : {}),
      ...(node.classesStart && node.classesStart.length > 0
        ? { classesStart: [...node.classesStart] }
        : {}),
      ...(isAnointOnly ? { anointOnly: true as const } : {}),
      ...(node.recipe && node.recipe.length > 0
        ? { recipe: [...node.recipe] }
        : {}),
    });
  }

  nodes.sort((a, b) => a.id - b.id);

  const classes: PassiveClassDefinition[] = raw.classes
    .map((cls) => {
      const startNodeId = classStartByClass.get(cls.name);
      if (startNodeId === undefined) {
        throw new Error(
          `Could not resolve startNodeId in tree.json for class "${cls.name}".`,
        );
      }
      return {
        name: cls.name,
        startNodeId,
        ascendancies: (cls.ascendancies ?? []).map((a) => a.name).sort(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    meta,
    classes,
    bounds: {
      minX: raw.min_x,
      maxX: raw.max_x,
      minY: raw.min_y,
      maxY: raw.max_y,
    },
    nodes,
  };
}
