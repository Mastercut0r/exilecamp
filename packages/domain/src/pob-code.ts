import { SaxesParser } from "saxes";

/** Real exports have up to about 60,000 characters and 200 KB of XML. */
export const MAX_POB_CODE_LENGTH = 1024 * 1024;
/** Has to be enforced while inflating, because a small code can contain gigabytes. */
export const MAX_POB_XML_BYTES = 4 * 1024 * 1024;
const MAX_XML_DEPTH = 64;
const MAX_GROUPS_PER_SET = 300;
const MAX_GEMS_PER_GROUP = 64;

export type PobImportErrorCode =
  | "empty"
  /** A link to a build site instead of the code. */
  | "link"
  | "notACode"
  /** Cut off or changed on the way. */
  | "damaged"
  | "tooLarge"
  /** From Path of Building for PoE 1. */
  | "pob1"
  /** Readable, but not from Path of Building. */
  | "notPob"
  | "unknownClass";

export class PobImportError extends Error {
  constructor(
    readonly code: PobImportErrorCode,
    /** For "unknownClass" the class name in the code. */
    readonly value?: string,
  ) {
    super(value === undefined ? code : `${code}: ${value}`);
    this.name = "PobImportError";
  }
}

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_VALUES: ReadonlyMap<string, number> = new Map([
  ...[...BASE64_ALPHABET].map((char, value) => [char, value] as const),
  // PoB2 exports the URL-safe variant.
  ["-", 62],
  ["_", 63],
]);

/** Turns an export code into its zlib data. Throws `PobImportError`. */
export function decodePobCode(text: string): Uint8Array<ArrayBuffer> {
  // Chats and forums wrap long codes.
  const code = text.replace(/\s+/g, "");
  if (code === "") throw new PobImportError("empty");
  if (code.length > MAX_POB_CODE_LENGTH) throw new PobImportError("tooLarge");
  if (/^(?:https?:\/\/|pob2?:|(?:www\.)?(?:pobb\.in|poe\.ninja)\/)/i.test(code)) {
    throw new PobImportError("link");
  }
  if (!/^[\w+/-]+={0,2}$/.test(code)) throw new PobImportError("notACode");

  const digits = code.replace(/=+$/, "");
  const bytes = new Uint8Array(Math.floor((digits.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let length = 0;
  for (const digit of digits) {
    buffer = ((buffer << 6) | BASE64_VALUES.get(digit)!) & 0xffff;
    bits += 6;
    if (bits < 8) continue;
    bits -= 8;
    bytes[length] = (buffer >> bits) & 0xff;
    length += 1;
  }

  // The header of zlib: method 8 and a checksum over both bytes.
  const [first = 0, second = 0] = bytes;
  if ((first & 0x0f) !== 8 || (first * 256 + second) % 31 !== 0) {
    throw new PobImportError("notACode");
  }
  return bytes;
}

export interface PobGem {
  readonly name: string;
  readonly enabled: boolean;
  /** PoB2's IDs. Missing for gems that PoB2 itself did not know. */
  readonly skillId?: string;
  readonly gemId?: string;
  readonly variantId?: string;
}

export interface PobSkillGroup {
  readonly enabled: boolean;
  /** Set if PoB2 added the group itself, e.g. "Tree:8415", "Item:7:…" or "Default Attack". */
  readonly source?: string;
  readonly gems: readonly PobGem[];
}

export interface PobTree {
  readonly title?: string;
  /** PoB2 name of the tree version, e.g. "1_0". */
  readonly version?: string;
  /** Allocated nodes, including the starts of class and ascendancy and both weapon sets. */
  readonly nodeIds: readonly number[];
  /** How many of the nodes only count with one weapon set, by the number of the set. */
  readonly weaponSetCounts: ReadonlyMap<number, number>;
  /** Chosen options of nodes with a choice. */
  readonly choices: readonly { readonly nodeId: number; readonly choiceId: number }[];
}

/** The parts of an export the planner can use, from the active tree and the active skill set. */
export interface PobBuild {
  readonly className: string;
  readonly ascendancyName?: string;
  readonly level?: number;
  readonly tree?: PobTree;
  readonly treeCount: number;
  readonly skillGroups: readonly PobSkillGroup[];
  readonly skillSetTitle?: string;
  readonly skillSetCount: number;
}

interface SkillSet {
  readonly id: string | undefined;
  readonly title: string | undefined;
  readonly groups: PobSkillGroup[];
}

interface MutableTree {
  title?: string;
  version?: string;
  nodeIds?: number[];
  weaponSetCounts: Map<number, number>;
  choices: { nodeId: number; choiceId: number }[];
}

/** Lua's `tostring(nil)` ends up as "nil" in the export. */
function readText(value: string | undefined): string | undefined {
  // "^7" and "^xFFAA00" are PoB2's color codes.
  const text = value?.replace(/\^(?:x[\da-f]{6}|\d)/gi, "").trim().slice(0, 120);
  return text && text !== "nil" ? text : undefined;
}

function readNodeIds(value: string): number[] {
  const ids = (value.match(/\d+/g) ?? []).map(Number);
  return [...new Set(ids)].filter(Number.isSafeInteger);
}

/**
 * Reads the XML of an export the way PoB2 loads it (`Build.lua`, `TreeTab.lua`, `PassiveSpec.lua`,
 * `SkillsTab.lua`). Throws `PobImportError`.
 */
export function parsePobXml(xml: string): PobBuild {
  const parser = new SaxesParser();
  const path: string[] = [];
  let build: Partial<Record<string, string>> | undefined;
  let activeTree: string | undefined;
  let activeSkillSet: string | undefined;
  const trees: MutableTree[] = [];
  const skillSets: SkillSet[] = [];
  let gems: PobGem[] | undefined;

  const openGroup = (a: Partial<Record<string, string>>) => {
    gems = undefined;
    // The user has deleted this group. PoB2 only keeps it so that it does not add it again.
    if (a.removed === "true") return;
    const { groups } = skillSets.at(-1)!;
    if (groups.length >= MAX_GROUPS_PER_SET) throw new PobImportError("tooLarge");
    gems = [];
    const source = readText(a.source);
    groups.push({
      enabled: a.enabled === "true" || a.active === "true",
      ...(source ? { source } : {}),
      gems,
    });
  };

  const handlers: Readonly<
    Record<string, (a: Partial<Record<string, string>>) => void>
  > = {
    Build: (a) => {
      build ??= a;
    },
    Tree: (a) => {
      activeTree = a.activeSpec;
    },
    "Tree/Spec": (a) => {
      trees.push({
        title: readText(a.title),
        version: readText(a.treeVersion),
        ...(a.nodes !== undefined ? { nodeIds: readNodeIds(a.nodes) } : {}),
        weaponSetCounts: new Map(),
        choices: [],
      });
    },
    "Tree/Spec/Overrides/VariantOverride": (a) => {
      const nodeId = Number(a.nodeId);
      const choiceId = Number(a.effectId);
      if (Number.isSafeInteger(nodeId) && Number.isSafeInteger(choiceId)) {
        trees.at(-1)!.choices.push({ nodeId, choiceId });
      }
    },
    Skills: (a) => {
      activeSkillSet = a.activeSkillSet;
    },
    "Skills/SkillSet": (a) => {
      skillSets.push({ id: a.id, title: readText(a.title), groups: [] });
    },
    "Skills/SkillSet/Skill": openGroup,
    // Exports from before there were skill sets.
    "Skills/Skill": (a) => {
      if (skillSets.length === 0) {
        skillSets.push({ id: "1", title: undefined, groups: [] });
      }
      openGroup(a);
    },
  };
  const readGem = (a: Partial<Record<string, string>>) => {
    if (!gems) return;
    if (gems.length >= MAX_GEMS_PER_GROUP) throw new PobImportError("tooLarge");
    const skillId = readText(a.skillId);
    gems.push({
      name: readText(a.nameSpec) ?? skillId ?? "?",
      enabled: a.enabled === undefined || a.enabled === "true",
      skillId,
      gemId: readText(a.gemId),
      variantId: readText(a.variantId),
    });
  };

  parser.on("doctype", () => {
    throw new PobImportError("notPob");
  });
  parser.on("opentag", ({ name, attributes }) => {
    path.push(name);
    if (path.length === 1 && name !== "PathOfBuilding2") {
      throw new PobImportError(name === "PathOfBuilding" ? "pob1" : "notPob");
    }
    if (path.length > MAX_XML_DEPTH) throw new PobImportError("tooLarge");
    const place = path.slice(1).join("/");
    const weaponSet = /^Tree\/Spec\/WeaponSet(\d)$/.exec(place)?.[1];
    if (weaponSet) {
      const { length } = readNodeIds(attributes.nodes ?? "");
      if (length > 0) trees.at(-1)!.weaponSetCounts.set(Number(weaponSet), length);
    } else if (place === "Skills/SkillSet/Skill/Gem" || place === "Skills/Skill/Gem") {
      readGem(attributes);
    } else if (Object.hasOwn(handlers, place)) {
      handlers[place]!(attributes);
    }
  });
  parser.on("closetag", () => {
    path.pop();
  });
  try {
    parser.write(xml).close();
  } catch (error) {
    // Everything else is a syntax error.
    throw error instanceof PobImportError ? error : new PobImportError("damaged");
  }

  const className = readText(build?.className);
  if (!className) throw new PobImportError("notPob");
  const ascendancyName = readText(build?.ascendClassName);
  const level = Number(build?.level);
  const treeNumber = Math.max(1, Math.trunc(Number(activeTree)) || 1);
  const tree = trees[Math.min(treeNumber, trees.length) - 1];
  const skillSet = skillSets.find(({ id }) => id === activeSkillSet) ?? skillSets[0];
  return {
    className,
    ...(ascendancyName && ascendancyName !== "None" ? { ascendancyName } : {}),
    ...(Number.isInteger(level) && level >= 1 ? { level: Math.min(100, level) } : {}),
    ...(tree?.nodeIds ? { tree: { ...tree, nodeIds: tree.nodeIds } } : {}),
    treeCount: trees.length,
    skillGroups: skillSet?.groups.filter((group) => group.gems.length > 0) ?? [],
    ...(skillSet?.title ? { skillSetTitle: skillSet.title } : {}),
    skillSetCount: skillSets.length,
  };
}
