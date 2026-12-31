import type {
  GeneratedDatasetMeta,
  GeneratedTreeDataset,
  PassiveChoice,
  PassiveChoiceRequirement,
  PassiveClassDefinition,
  PassiveClassVariant,
  PassiveNode,
  PassiveNodeKind,
  PassiveUnlock,
} from "@poe2-planner/domain";

interface RawTreeConnection {
  readonly id: number;
  readonly orbit?: number;
}

interface RawTreeUnlockConstraint {
  readonly ascendancy?: string;
  readonly nodes?: readonly number[];
}

interface RawTreeVariantRequirement {
  readonly nodeId: number;
  readonly effectId?: number;
}

interface RawTreeClassOption {
  readonly name?: string;
  readonly stats?: readonly string[];
  readonly icon?: string;
}

/** Entry of an `options` array, of which the player picks one. */
interface RawTreeChoiceOption extends RawTreeClassOption {
  readonly effectId?: number;
}

interface RawTreeNode {
  readonly skill: number;
  readonly name?: string;
  readonly icon?: string;
  readonly stats?: readonly string[];
  readonly connections?: readonly RawTreeConnection[];
  readonly group?: number;
  readonly orbit?: number;
  readonly orbitIndex?: number;
  readonly isNotable?: boolean;
  readonly isKeystone?: boolean;
  readonly isJewelSocket?: boolean;
  readonly isAscendancyStart?: boolean;
  readonly isOnlyImage?: boolean;
  readonly isSwitchable?: boolean;
  /** The options are the connected nodes with `isMultipleChoiceOption`. */
  readonly isMultipleChoice?: boolean;
  readonly isMultipleChoiceOption?: boolean;
  readonly ascendancyName?: string;
  readonly classesStart?: readonly string[];
  readonly recipe?: readonly string[];
  readonly isFreeAllocate?: boolean;
  readonly isOnlyWeaponSet?: boolean;
  readonly variantRequirement?: RawTreeVariantRequirement;
  readonly unlockConstraint?: RawTreeUnlockConstraint;
  readonly options?:
    | Readonly<Record<string, RawTreeClassOption>>
    | readonly RawTreeChoiceOption[];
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
  readonly groups:
    | readonly (RawTreeGroup | null)[]
    | Readonly<Record<string, RawTreeGroup | null>>;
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
  readonly ddsCoords?: Readonly<
    Record<string, Readonly<Record<string, number | readonly number[]>>>
  >;
}

function resolveGroup(
  groups: RawPob2TreeJson["groups"],
  groupIndex: number | undefined,
): RawTreeGroup | undefined {
  if (groupIndex === undefined) return undefined;
  if (Array.isArray(groups)) {
    return groups[groupIndex - 1] ?? undefined;
  }
  return (groups as Readonly<Record<string, RawTreeGroup | null>>)[
    String(groupIndex)
  ] ?? undefined;
}

/**
 * Cleans PoB2 passive stat lines: splits embedded real/escaped line breaks and
 * removes stray leading `n` artifacts left over from `\n` (e.g. `nSkills ...`)
 * without touching regular words starting with `n`.
 */
export function normalizePassiveStatLines(
  rawStats: readonly string[] | undefined,
): string[] {
  if (!rawStats || rawStats.length === 0) return [];
  const cleaned: string[] = [];
  for (const rawLine of rawStats) {
    const parts = rawLine.split(/\r?\n|\\n/);
    for (const part of parts) {
      const normalized = part.trim().replace(/^n(?=[A-Z])/, "");
      if (normalized.length > 0) {
        cleaned.push(normalized);
      }
    }
  }
  return cleaned;
}

function parseUnlockConstraint(
  raw: RawTreeUnlockConstraint | undefined,
): PassiveUnlock | undefined {
  if (!raw) return undefined;
  const nodeIds = [
    ...new Set((raw.nodes ?? []).filter((id) => Number.isFinite(id))),
  ].sort((a, b) => a - b);
  const ascendancyName = raw.ascendancy?.trim() || undefined;
  if (!ascendancyName && nodeIds.length === 0) return undefined;
  return {
    ...(ascendancyName ? { ascendancyName } : {}),
    nodeIds,
  };
}

function parseChoiceRequirement(
  raw: RawTreeVariantRequirement | undefined,
): PassiveChoiceRequirement | undefined {
  if (!raw) return undefined;
  return {
    nodeId: raw.nodeId,
    ...(raw.effectId !== undefined ? { choiceId: raw.effectId } : {}),
  };
}

function parseClassVariants(
  node: RawTreeNode,
  includeIcons: boolean,
  iconFileByRawPath?: ReadonlyMap<string, string>,
): Readonly<Record<string, PassiveClassVariant>> | undefined {
  if (!node.isSwitchable || !node.options || Array.isArray(node.options)) {
    return undefined;
  }
  const entries = Object.entries(
    node.options as Readonly<Record<string, RawTreeClassOption>>,
  ).sort(([a], [b]) => a.localeCompare(b, "en"));

  const variants: Record<string, PassiveClassVariant> = {};
  let hasAny = false;

  for (const [className, opt] of entries) {
    if (!opt || typeof opt !== "object") continue;
    const name = opt.name?.trim() || undefined;
    const stats =
      opt.stats !== undefined
        ? normalizePassiveStatLines(opt.stats)
        : undefined;
    const iconFile =
      includeIcons && opt.icon ? iconFileByRawPath?.get(opt.icon) : undefined;
    if (name === undefined && stats === undefined && iconFile === undefined) {
      continue;
    }
    variants[className] = {
      ...(name !== undefined ? { name } : {}),
      ...(stats !== undefined ? { stats } : {}),
      ...(iconFile !== undefined ? { iconFile } : {}),
    };
    hasAny = true;
  }

  return hasAny ? variants : undefined;
}

/**
 * Options of an ascendancy node that the player picks from. PoB2 stores them either as an `options`
 * array or as connected nodes of their own.
 */
function parseChoices(
  node: RawTreeNode,
  neighbors: readonly RawTreeNode[],
  iconFileByRawPath?: ReadonlyMap<string, string>,
): readonly PassiveChoice[] | undefined {
  if (!node.ascendancyName) return undefined;
  const toChoice = (
    id: number,
    option: RawTreeClassOption,
    ownNode: boolean,
  ): PassiveChoice => {
    const iconFile = option.icon
      ? iconFileByRawPath?.get(option.icon)
      : undefined;
    return {
      id,
      ...(ownNode ? { ownNode: true as const } : {}),
      name: option.name?.trim() ?? "",
      stats: normalizePassiveStatLines(option.stats),
      ...(iconFile ? { iconFile } : {}),
    };
  };

  const choices = Array.isArray(node.options)
    ? (node.options as readonly RawTreeChoiceOption[]).map((option) => {
        if (option.effectId === undefined) {
          throw new Error(
            `Option "${option.name}" of node ${node.skill} has no effectId.`,
          );
        }
        return toChoice(option.effectId, option, false);
      })
    : node.isMultipleChoice
      ? neighbors
          .filter((neighbor) => neighbor.isMultipleChoiceOption)
          .map((neighbor) => toChoice(neighbor.skill, neighbor, true))
      : [];
  return choices.length > 0 ? choices : undefined;
}

/** Nodes with an icon: notables and keystones of all trees, and options that are ascendancy nodes. */
function hasPassiveIcon(node: RawTreeNode): boolean {
  if (node.isOnlyImage) return false;
  return Boolean(
    node.isNotable ||
      (node.ascendancyName ? node.isMultipleChoiceOption : node.isKeystone),
  );
}

/**
 * Collects all raw `icon` paths referenced by the nodes of `hasPassiveIcon`,
 * their class variants, and the options of ascendancy nodes.
 */
export function collectRequiredPassiveIconPaths(
  raw: RawPob2TreeJson,
): Set<string> {
  const required = new Set<string>();
  for (const node of Object.values(raw.nodes)) {
    if (!hasPassiveIcon(node)) continue;
    if (node.icon) {
      required.add(node.icon);
    }
    if (node.isSwitchable && node.options && !Array.isArray(node.options)) {
      for (const opt of Object.values(
        node.options as Readonly<Record<string, RawTreeClassOption>>,
      )) {
        if (opt && typeof opt === "object" && opt.icon) {
          required.add(opt.icon);
        }
      }
    }
    if (node.ascendancyName && Array.isArray(node.options)) {
      for (const { icon } of node.options as readonly RawTreeChoiceOption[]) {
        if (icon) required.add(icon);
      }
    }
  }
  return required;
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
  iconFileByRawPath?: ReadonlyMap<string, string>,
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
    if (node.isOnlyImage) continue;
    for (const conn of node.connections ?? []) {
      const targetId = conn.id;
      if (targetId === id) continue;
      const targetNode = rawNodesById.get(targetId);
      if (!targetNode || targetNode.isOnlyImage) continue;
      adjacency.get(id)?.add(targetId);
      adjacency.get(targetId)?.add(id);
    }
  }

  const classStartByClass = new Map<string, number>();
  const nodes: PassiveNode[] = [];

  for (const [id, node] of rawNodesById) {
    const group = resolveGroup(raw.groups, node.group);
    const orbit = node.orbit ?? 0;
    const orbitIndex = node.orbitIndex ?? 0;
    const radius = raw.constants.orbitRadii[orbit] ?? 0;
    const angle = computeOrbitAngleRadians(raw.constants, orbit, orbitIndex);

    const x = round1((group?.x ?? 0) + radius * Math.sin(angle));
    const y = round1((group?.y ?? 0) - radius * Math.cos(angle));

    const kind = classifyNode(node);
    const isDecorative = node.isOnlyImage === true;
    const neighbors = isDecorative
      ? []
      : [...(adjacency.get(id) ?? [])].sort((a, b) => a - b);

    if (node.classesStart) {
      for (const cls of node.classesStart) {
        classStartByClass.set(cls, id);
      }
    }

    const isAnointOnly =
      kind === "notable" &&
      !node.ascendancyName &&
      !isDecorative &&
      neighbors.length === 0;

    const hasIcon = hasPassiveIcon(node);
    const iconFile =
      hasIcon && node.icon
        ? iconFileByRawPath?.get(node.icon)
        : undefined;

    const unlock = parseUnlockConstraint(node.unlockConstraint);
    const classVariants = parseClassVariants(
      node,
      hasIcon,
      iconFileByRawPath,
    );
    const choices = parseChoices(
      node,
      neighbors.map((neighborId) => rawNodesById.get(neighborId)!),
      iconFileByRawPath,
    );

    const choiceRequirement = parseChoiceRequirement(node.variantRequirement);

    nodes.push({
      id,
      name: node.name ?? "",
      kind,
      stats: normalizePassiveStatLines(node.stats),
      neighbors,
      x,
      y,
      ...(node.ascendancyName ? { ascendancyName: node.ascendancyName } : {}),
      ...(kind === "ascendancy" && node.isNotable
        ? { ascendancyNotable: true as const }
        : {}),
      ...(node.classesStart && node.classesStart.length > 0
        ? { classesStart: [...node.classesStart] }
        : {}),
      ...(isAnointOnly ? { anointOnly: true as const } : {}),
      ...(node.recipe && node.recipe.length > 0
        ? { recipe: [...node.recipe] }
        : {}),
      ...(isDecorative ? { decorative: true as const } : {}),
      ...(unlock ? { unlock } : {}),
      ...(classVariants ? { classVariants } : {}),
      ...(choices ? { choices } : {}),
      ...(choiceRequirement ? { choiceRequirement } : {}),
      ...(kind === "ascendancy" && node.isFreeAllocate
        ? { freeAllocate: true as const }
        : {}),
      ...(kind === "ascendancy" && node.isOnlyWeaponSet
        ? { onePerWeaponSet: true as const }
        : {}),
      ...(iconFile ? { iconFile } : {}),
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

/** English names of class variants that rename their base notable. */
export function collectNotableVariantNames(
  nodes: readonly PassiveNode[],
): Set<string> {
  const names = new Set<string>();
  for (const node of nodes) {
    if (node.kind !== "notable") continue;
    for (const variant of Object.values(node.classVariants ?? {})) {
      if (variant.name && variant.name !== node.name) names.add(variant.name);
    }
  }
  return names;
}

/**
 * English names of ascendancy options and renamed variants (e.g. "Abyssal Lich") without a node of
 * their own. RePoE does not know them.
 */
export function collectCuratedAscendancyNames(
  nodes: readonly PassiveNode[],
): Set<string> {
  const names = new Set<string>();
  for (const node of nodes) {
    if (node.kind !== "ascendancy") continue;
    for (const { name } of [
      ...Object.values(node.classVariants ?? {}),
      ...(node.choices ?? []).filter(({ ownNode }) => !ownNode),
    ]) {
      if (name && name !== node.name) names.add(name);
    }
  }
  return names;
}

/**
 * Adds German names to an ascendancy node, its options and its renamed variants. `nodeNames` is
 * keyed by node ID, `curatedNames` by English name.
 */
export function localizeAscendancyNode(
  node: PassiveNode,
  nodeNames: ReadonlyMap<number, string>,
  curatedNames: Readonly<Record<string, string>>,
): PassiveNode {
  const withGerman = <T extends { readonly name?: string }>(entry: T, de?: string): T =>
    entry.name && de ? { ...entry, localizedName: { en: entry.name, de } } : entry;
  const nodeName = nodeNames.get(node.id);

  return withGerman(
    {
      ...node,
      ...(node.classVariants
        ? {
            classVariants: Object.fromEntries(
              Object.entries(node.classVariants).map(([key, variant]) => [
                key,
                // Variants keeping the name inherit the translation of the node.
                variant.name && variant.name !== node.name
                  ? withGerman(variant, curatedNames[variant.name])
                  : variant,
              ]),
            ),
          }
        : {}),
      ...(node.choices
        ? {
            choices: node.choices.map((choice) =>
              withGerman(
                choice,
                choice.ownNode
                  ? nodeNames.get(choice.id)
                  : choice.name === node.name
                    ? nodeName
                    : curatedNames[choice.name],
              ),
            ),
          }
        : {}),
    },
    nodeName,
  );
}

/**
 * Adds German names to renamed class variants of a notable. RePoE only knows
 * the base node; variants keeping its name inherit the base translation.
 */
export function localizeNotableVariants(
  node: PassiveNode,
  germanNames: Readonly<Record<string, string>>,
): PassiveNode {
  if (node.kind !== "notable" || !node.classVariants) return node;

  const classVariants = Object.fromEntries(
    Object.entries(node.classVariants).map(([className, variant]) => {
      const { name } = variant;
      const de = name && name !== node.name ? germanNames[name] : undefined;
      return [
        className,
        name && de ? { ...variant, localizedName: { en: name, de } } : variant,
      ];
    }),
  );
  return { ...node, classVariants };
}
