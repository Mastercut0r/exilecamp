import luaparse from "luaparse";
import {
  splitStatSentences,
  type PassiveNode,
  type PassiveStatEffect,
  type PassiveStatEffectActor,
} from "@poe2-planner/domain";
import { evalScalar } from "./lua-ast.js";

type LuaValue = string | number | boolean | null | undefined | LuaTable;
interface LuaTable {
  readonly [key: string]: LuaValue;
}

const isTable = (value: LuaValue): value is LuaTable =>
  typeof value === "object" && value !== null;

function evalLua(node: luaparse.Expression): LuaValue {
  if (node.type !== "TableConstructorExpression") return evalScalar(node);
  const table: Record<string, LuaValue> = {};
  let nextIndex = 1;
  for (const field of node.fields) {
    if (field.type === "TableValue") {
      table[nextIndex++] = evalLua(field.value);
    } else if (field.type === "TableKeyString") {
      table[field.key.name] = evalLua(field.value);
    } else {
      table[String(evalLua(field.key))] = evalLua(field.value);
    }
  }
  return table;
}

function parseLuaExpression(source: string): luaparse.Expression {
  const [statement] = luaparse.parse(`return ${source}`, {
    luaVersion: "5.1",
  }).body;
  const expression =
    statement?.type === "ReturnStatement" ? statement.arguments[0] : undefined;
  if (!expression) throw new Error(`Not a Lua expression: ${source}`);
  return expression;
}

/** Array part of a Lua table, in order. */
function listItems(value: LuaValue): LuaValue[] {
  if (!isTable(value)) return [];
  const items: LuaValue[] = [];
  for (let i = 1; value[i] !== undefined; i += 1) items.push(value[i]);
  return items;
}

// ---------------------------------------------------------------------------
// Global.lua
// ---------------------------------------------------------------------------

export interface ModNames {
  /** Bits of `flags`. Combined masks are left out. */
  readonly flags: ReadonlyMap<number, string>;
  /** Bits of `keywordFlags`. */
  readonly keywordFlags: ReadonlyMap<number, string>;
  readonly skillTypes: ReadonlyMap<number, string>;
}

export function parseModNames(globalLua: string): ModNames {
  const readBits = (table: string) => {
    const bits = new Map<number, string>();
    const re = new RegExp(`^${table}\\.(\\w+)\\s*=\\s*(0x[0-9A-Fa-f]+)`, "gm");
    for (const [, name, hex] of globalLua.matchAll(re)) {
      const bit = Number(hex);
      if (Number.isInteger(Math.log2(bit))) bits.set(bit, name!);
    }
    return bits;
  };
  const skillTypes = new Map<number, string>();
  const table = globalLua.match(/^SkillType\s*=\s*\{([\s\S]*?)^\}/m)?.[1] ?? "";
  for (const [, name, id] of table.matchAll(/^\s*(\w+)\s*=\s*(\d+)/gm)) {
    skillTypes.set(Number(id), name!);
  }
  const names = {
    flags: readBits("ModFlag"),
    keywordFlags: readBits("KeywordFlag"),
    skillTypes,
  };
  for (const [key, map] of Object.entries(names)) {
    if (map.size === 0) throw new Error(`Global.lua has no ${key}`);
  }
  return names;
}

// ---------------------------------------------------------------------------
// ModCache.lua
// ---------------------------------------------------------------------------

/** `undefined` if a bit has no name. The masks need more than 32 bits. */
function namesOfBits(
  value: LuaValue,
  names: ReadonlyMap<number, string>,
): string[] | undefined {
  let rest = typeof value === "number" ? value : 0;
  const found: string[] = [];
  for (const [bit, name] of [...names].sort(([a], [b]) => b - a)) {
    if (rest >= bit) {
      rest -= bit;
      found.push(name);
    }
  }
  return rest === 0 ? found.reverse() : undefined;
}

/** Modifiers that PoB2 passes on to someone else. */
const WRAPPER_ACTORS: Readonly<Record<string, PassiveStatEffectActor>> = {
  MinionModifier: "minion",
  EnemyModifier: "enemy",
  ExtraAura: "allies",
};

/**
 * `undefined` if the modifier holds something that the result cannot express. The line then counts
 * as not interpreted.
 */
function toStatEffect(
  mod: LuaValue,
  names: ModNames,
  actor?: PassiveStatEffectActor,
): PassiveStatEffect | undefined {
  if (!isTable(mod) || typeof mod.name !== "string") return undefined;
  if (typeof mod.type !== "string") return undefined;

  const wrapperActor = WRAPPER_ACTORS[mod.name];
  if (wrapperActor && mod.type === "LIST") {
    if (actor || !isTable(mod.value)) return undefined;
    return toStatEffect(mod.value.mod, names, wrapperActor);
  }

  const flags = namesOfBits(mod.flags, names.flags);
  const keywordFlags = namesOfBits(mod.keywordFlags, names.keywordFlags);
  if (!flags || !keywordFlags) return undefined;

  const skillTypes: string[] = [];
  const excludedSkillTypes: string[] = [];
  let skillName: string | undefined;
  for (const tag of listItems(mod)) {
    if (!isTable(tag)) return undefined;
    if (tag.type === "SkillType") {
      const skillType = names.skillTypes.get(Number(tag.skillType));
      if (!skillType) return undefined;
      (tag.neg ? excludedSkillTypes : skillTypes).push(skillType);
    } else if (tag.type === "SkillName") {
      skillName = String(tag.skillName ?? "");
    } else if (tag.type === "Condition" && tag.var === "BallistaSkill") {
      skillTypes.push("TotemsAreBallistae");
    }
  }

  let value: number | boolean | undefined;
  let keyword: string | undefined;
  let lifePercent: number | undefined;
  if (isTable(mod.value) && mod.name === "ExplodeMod") {
    // { type = "Fire", amount = 10, value = 5 }: 5% chance, 10% of the enemy's Life
    if (typeof mod.value.type !== "string" || typeof mod.value.amount !== "number") {
      return undefined;
    }
    keyword = `explode:${mod.value.type.toLowerCase()}`;
    lifePercent = mod.value.amount;
    value = Number(mod.value.value);
  } else if (isTable(mod.value)) {
    // Gem levels and quality: { key = "level", keyword = "cold", value = 1 }
    if (typeof mod.value.key !== "string") return undefined;
    keyword = `${mod.value.key}:${String(mod.value.keyword ?? "")}`;
    value = Number(mod.value.value);
  } else if (typeof mod.value === "boolean") {
    value = mod.value;
  } else {
    value = Number(mod.value);
  }
  if (Number.isNaN(value)) return undefined;

  const allFlags = [...new Set([...flags, ...keywordFlags])].sort();
  return {
    name: mod.name,
    type: mod.type,
    value,
    ...(actor ? { actor } : {}),
    ...(keyword !== undefined ? { keyword } : {}),
    ...(lifePercent !== undefined ? { lifePercent } : {}),
    ...(allFlags.length > 0 ? { flags: allFlags } : {}),
    ...(skillTypes.length > 0 ? { skillTypes: skillTypes.sort() } : {}),
    ...(excludedSkillTypes.length > 0
      ? { excludedSkillTypes: excludedSkillTypes.sort() }
      : {}),
    ...(skillName !== undefined ? { skillName } : {}),
  };
}

/** `c["<line>"]={<modifiers or nil>,<text PoB2 could not interpret, or nil>}` */
const ENTRY_RE = /^c\["((?:[^"\\]|\\.)*)"\]=(\{.*\})$/;

/**
 * What PoB2 reads from the given stat lines. Only lines that it interprets completely: a remainder
 * may hold a condition or turn the meaning around.
 */
export function parseModCache(
  modCacheLua: string,
  statLines: Iterable<string>,
  names: ModNames,
): Readonly<Record<string, readonly PassiveStatEffect[]>> {
  // Parsing 12,000 keys is slow, so the lines are compared in their escaped form.
  const wanted = new Map(
    [...statLines].map((line) => [line.replace(/["\\]/g, "\\$&"), line]),
  );
  const found = new Map<string, readonly PassiveStatEffect[]>();
  let entryCount = 0;
  for (const row of modCacheLua.split(/\r?\n/)) {
    const match = row.match(ENTRY_RE);
    if (!match) continue;
    entryCount += 1;
    const line = wanted.get(match[1]!);
    if (line === undefined) continue;

    const entry = evalLua(parseLuaExpression(match[2]!));
    if (!isTable(entry)) continue;
    const rest = typeof entry[2] === "string" ? entry[2].trim() : "";
    const effects = listItems(entry[1]).map((mod) => toStatEffect(mod, names));
    // Lua keeps the last entry of a key.
    found.delete(line);
    if (rest === "" && effects.length > 0 && !effects.includes(undefined)) {
      found.set(line, effects as PassiveStatEffect[]);
    }
  }
  if (entryCount === 0) throw new Error("ModCache.lua has no entries");
  return Object.fromEntries(
    [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/**
 * Lines of all notables and keystones of the main tree and of all ascendancy nodes, with class
 * variants and options. A sentence over several lines also counts as a whole, because PoB2 may only
 * interpret it that way.
 */
export function collectPlannerStatLines(
  nodes: readonly PassiveNode[],
): Set<string> {
  const lines = new Set<string>();
  for (const node of nodes) {
    const isPlanned =
      node.kind === "notable" ||
      node.kind === "keystone" ||
      node.kind === "ascendancy";
    if (!isPlanned) continue;
    const variants = Object.values(node.classVariants ?? {});
    for (const { stats } of [node, ...variants, ...(node.choices ?? [])]) {
      for (const line of stats ?? []) lines.add(line);
      for (const { text } of splitStatSentences(stats ?? [])) lines.add(text);
    }
  }
  return lines;
}
