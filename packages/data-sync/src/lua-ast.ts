import luaparse from "luaparse";
import type { StatValue } from "@poe2-planner/domain";

type LuaNode = luaparse.Node;
type LuaExpression = luaparse.Expression;
type LuaTableConstructor = luaparse.TableConstructorExpression;

export interface RawGemEntry {
  readonly gemId: string;
  readonly name: string;
  readonly variantId: string;
  readonly grantedEffectId: string;
  readonly additionalGrantedEffectIds: readonly string[];
  readonly gemType: string;
  readonly gemFamily?: string;
  readonly tagString: string;
  readonly tags: readonly string[];
  readonly isSupport: boolean;
  readonly isActive: boolean;
  readonly weaponRequirements: readonly string[];
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly tier: number;
}

export interface RawQualityStat {
  readonly id: string;
  readonly perQuality: number;
  readonly statSetIndices: readonly number[];
}

/** One row of a skill effect's `levels` table. */
export interface RawSkillLevel {
  readonly level: number;
  readonly baseMultiplier?: number;
  readonly cooldown?: number;
  readonly storedUses?: number;
  readonly manaCost?: number;
  readonly attackSpeedMultiplier?: number;
}

/** One row of a statSet's `levels` table. */
export interface RawStatSetLevel {
  readonly level: number;
  /** Overrides the skill effect's multiplier on this level. */
  readonly baseMultiplier?: number;
  /** Values aligned with `stats` (undefined for flag-only stats). */
  readonly values: readonly (number | undefined)[];
}

export interface RawSkillStatSet {
  readonly label?: string;
  readonly statDescriptionScope?: string;
  /** Explicit `baseFlags.hit` boolean when declared on the PoB2 statSet (e.g. `hit = false` on Buff parts). */
  readonly baseFlagsHit?: boolean;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
  /** Values at Gem Level 1 aligned with `stats` (undefined for flag-only stats). */
  readonly level1Values: readonly (number | undefined)[];
  /** Values at Gem Level 20 (or highest level <= 20) aligned with `stats`. */
  readonly level20Values: readonly (number | undefined)[];
  /** Every declared gem level, sorted ascending. */
  readonly levels?: readonly RawStatSetLevel[];
}

export interface RawSkillEffect {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly support: boolean;
  readonly isLineage: boolean;
  readonly hidden: boolean;
  readonly gemFamily?: string;
  readonly castTime?: number;
  readonly baseManaCost?: number;
  readonly spiritReservation?: number;
  readonly manaMultiplier: number;
  readonly skillTypes: readonly string[];
  readonly requireSkillTypes: readonly string[];
  readonly excludeSkillTypes: readonly string[];
  readonly addSkillTypes: readonly string[];
  readonly ignoreMinionTypes: boolean;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
  readonly qualityStats: readonly RawQualityStat[];
  readonly statSets: readonly RawSkillStatSet[];
  /** Every declared gem level, sorted ascending. */
  readonly levels: readonly RawSkillLevel[];
}

function decodeLuaString(node: luaparse.StringLiteral): string {
  if (typeof node.value === "string") {
    return node.value;
  }
  const raw = node.raw;
  if (raw.startsWith("[[") && raw.endsWith("]]")) {
    return raw.slice(2, -2);
  }
  const inner = raw.slice(1, -1);
  return inner.replace(/\\([\\'"nrt])/g, (_match, esc: string) => {
    switch (esc) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      default:
        return esc;
    }
  });
}

export function evalScalar(node: LuaExpression): string | number | boolean | null | undefined {
  switch (node.type) {
    case "StringLiteral":
      return decodeLuaString(node);
    case "NumericLiteral":
      return node.value;
    case "BooleanLiteral":
      return node.value;
    case "NilLiteral":
      return null;
    case "UnaryExpression": {
      const arg = evalScalar(node.argument);
      if (typeof arg === "number" && node.operator === "-") {
        return -arg;
      }
      return undefined;
    }
    case "MemberExpression": {
      if (
        node.base.type === "Identifier" &&
        node.base.name === "SkillType" &&
        node.identifier.type === "Identifier"
      ) {
        return node.identifier.name;
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

function getTableField(
  table: LuaTableConstructor,
  keyName: string,
): LuaExpression | undefined {
  for (const field of table.fields) {
    if (field.type === "TableKeyString" && field.key.name === keyName) {
      return field.value;
    }
    if (field.type === "TableKey") {
      const k = evalScalar(field.key);
      if (k === keyName) {
        return field.value;
      }
    }
  }
  return undefined;
}

function getNumericTableEntry(
  table: LuaTableConstructor,
  index: number,
): LuaExpression | undefined {
  let positional = 1;
  for (const field of table.fields) {
    if (field.type === "TableKey") {
      const k = evalScalar(field.key);
      if (k === index) {
        return field.value;
      }
    } else if (field.type === "TableValue") {
      if (positional === index) {
        return field.value;
      }
      positional += 1;
    }
  }
  return undefined;
}

function readStringField(table: LuaTableConstructor, key: string): string | undefined {
  const expr = getTableField(table, key);
  if (!expr) return undefined;
  const val = evalScalar(expr);
  return typeof val === "string" ? val : undefined;
}

function readNumberField(table: LuaTableConstructor, key: string): number | undefined {
  const expr = getTableField(table, key);
  if (!expr) return undefined;
  const val = evalScalar(expr);
  return typeof val === "number" ? val : undefined;
}

function readBooleanField(table: LuaTableConstructor, key: string): boolean {
  const expr = getTableField(table, key);
  if (!expr) return false;
  return evalScalar(expr) === true;
}

function readStringArray(expr: LuaExpression | undefined): string[] {
  if (!expr || expr.type !== "TableConstructorExpression") return [];
  const result: string[] = [];
  for (const field of expr.fields) {
    if (field.type === "TableValue") {
      const val = evalScalar(field.value);
      if (typeof val === "string") {
        result.push(val);
      }
    }
  }
  return result;
}

function readBooleanKeySet(expr: LuaExpression | undefined): string[] {
  if (!expr || expr.type !== "TableConstructorExpression") return [];
  const result = new Set<string>();
  for (const field of expr.fields) {
    if (field.type === "TableKeyString") {
      if (evalScalar(field.value) === true) {
        result.add(field.key.name);
      }
    } else if (field.type === "TableKey") {
      if (evalScalar(field.value) === true) {
        const keyVal = evalScalar(field.key);
        if (typeof keyVal === "string") {
          result.add(keyVal);
        }
      }
    }
  }
  return [...result];
}

function readNumberArray(expr: LuaExpression | undefined): number[] {
  if (!expr || expr.type !== "TableConstructorExpression") return [];
  const result: number[] = [];
  for (const field of expr.fields) {
    if (field.type === "TableValue") {
      const val = evalScalar(field.value);
      if (typeof val === "number") {
        result.push(val);
      }
    }
  }
  return result;
}

function readQualityStats(expr: LuaExpression | undefined): RawQualityStat[] {
  if (!expr || expr.type !== "TableConstructorExpression") return [];
  const result: RawQualityStat[] = [];
  for (const field of expr.fields) {
    if (
      field.type === "TableValue" &&
      field.value.type === "TableConstructorExpression"
    ) {
      const idExpr = getNumericTableEntry(field.value, 1);
      const valExpr = getNumericTableEntry(field.value, 2);
      const setsExpr = getNumericTableEntry(field.value, 3);
      const id = idExpr ? evalScalar(idExpr) : undefined;
      const perQuality = valExpr ? evalScalar(valExpr) : undefined;
      if (
        typeof id === "string" &&
        id !== "dummy_stat_display_nothing" &&
        typeof perQuality === "number"
      ) {
        result.push({
          id,
          perQuality,
          statSetIndices: readNumberArray(setsExpr),
        });
      }
    }
  }
  return result;
}

function getSortedNumericTableEntries(
  table: LuaTableConstructor,
): Array<{ readonly index: number; readonly value: LuaExpression }> {
  const entries: Array<{ readonly index: number; readonly value: LuaExpression }> = [];
  let positional = 1;
  for (const field of table.fields) {
    if (field.type === "TableKey") {
      const k = evalScalar(field.key);
      if (typeof k === "number" && Number.isInteger(k)) {
        entries.push({ index: k, value: field.value });
      }
    } else if (field.type === "TableValue") {
      entries.push({ index: positional, value: field.value });
      positional += 1;
    }
  }
  entries.sort((a, b) => a.index - b.index);
  return entries;
}

const POB2_SKILL_DAMAGE_BASE_EFFECTIVENESS = 6;

function readStatSetLevelValues(
  levelTable: LuaTableConstructor | undefined,
  statCount: number,
  effectiveness: {
    readonly baseEffectiveness?: number;
    readonly incrementalEffectiveness?: number;
    readonly damageIncrementalEffectiveness?: number;
  },
): (number | undefined)[] {
  if (!levelTable) {
    return Array.from({ length: statCount }, () => undefined);
  }
  const interp = readNumberArray(getTableField(levelTable, "statInterpolation"));
  const actorLevel = readNumberField(levelTable, "actorLevel") ?? 1;
  const positionalValues = new Map<number, number>();
  let positional = 1;
  for (const field of levelTable.fields) {
    if (field.type === "TableValue") {
      const val = evalScalar(field.value);
      if (typeof val === "number") {
        positionalValues.set(positional, val);
      }
      positional += 1;
    } else if (field.type === "TableKey") {
      const k = evalScalar(field.key);
      if (typeof k === "number" && Number.isInteger(k)) {
        const val = evalScalar(field.value);
        if (typeof val === "number") {
          positionalValues.set(k, val);
        }
      }
    }
  }

  let cachedEffectiveness: number | undefined;
  const out: (number | undefined)[] = [];
  for (let i = 0; i < statCount; i += 1) {
    const raw = positionalValues.get(i + 1);
    if (raw === undefined) {
      out.push(undefined);
      continue;
    }
    const mode = interp[i] ?? 1;
    if (mode === 3) {
      if (cachedEffectiveness === undefined) {
        const baseEff = effectiveness.baseEffectiveness ?? 1;
        const incEff = effectiveness.incrementalEffectiveness ?? 0;
        const dmgIncEff = effectiveness.damageIncrementalEffectiveness ?? 0;
        cachedEffectiveness =
          POB2_SKILL_DAMAGE_BASE_EFFECTIVENESS *
          baseEff *
          (1 + incEff * (actorLevel - 1)) *
          Math.pow(1 + dmgIncEff, actorLevel - 1);
      }
      out.push(Math.round(cachedEffectiveness * raw));
    } else {
      out.push(raw);
    }
  }
  return out;
}

function readSkillStatSet(setTable: LuaTableConstructor): RawSkillStatSet {
  const label = readStringField(setTable, "label");
  const statDescriptionScope = readStringField(
    setTable,
    "statDescriptionScope",
  );
  let baseFlagsHit: boolean | undefined;
  const baseFlagsExpr = getTableField(setTable, "baseFlags");
  if (baseFlagsExpr?.type === "TableConstructorExpression") {
    const hitExpr = getTableField(baseFlagsExpr, "hit");
    if (hitExpr) {
      const hitVal = evalScalar(hitExpr);
      if (typeof hitVal === "boolean") {
        baseFlagsHit = hitVal;
      }
    }
  }
  const constantStats = readConstantStats(
    getTableField(setTable, "constantStats"),
  );
  const stats = readStringArray(getTableField(setTable, "stats"));
  const effectiveness = {
    baseEffectiveness: readNumberField(setTable, "baseEffectiveness"),
    incrementalEffectiveness: readNumberField(
      setTable,
      "incrementalEffectiveness",
    ),
    damageIncrementalEffectiveness: readNumberField(
      setTable,
      "damageIncrementalEffectiveness",
    ),
  };

  let level1Table: LuaTableConstructor | undefined;
  let level20Table: LuaTableConstructor | undefined;
  let levels: RawStatSetLevel[] = [];

  const levelsExpr = getTableField(setTable, "levels");
  if (levelsExpr?.type === "TableConstructorExpression") {
    const levelEntries = getLevelRows(levelsExpr);
    levels = levelEntries.map(({ index, value }) => {
      const baseMultiplier = readNumberField(value, "baseMultiplier");
      return {
        level: index,
        ...(baseMultiplier !== undefined ? { baseMultiplier } : {}),
        values: readStatSetLevelValues(value, stats.length, effectiveness),
      };
    });
    level1Table =
      levelEntries.find((e) => e.index === 1)?.value ?? levelEntries[0]?.value;
    const upTo20 = levelEntries.filter((e) => e.index <= 20);
    level20Table =
      upTo20[upTo20.length - 1]?.value ??
      levelEntries[levelEntries.length - 1]?.value;
  }

  return {
    ...(label ? { label } : {}),
    ...(statDescriptionScope ? { statDescriptionScope } : {}),
    ...(baseFlagsHit !== undefined ? { baseFlagsHit } : {}),
    constantStats,
    stats,
    level1Values: readStatSetLevelValues(
      level1Table,
      stats.length,
      effectiveness,
    ),
    level20Values: readStatSetLevelValues(
      level20Table,
      stats.length,
      effectiveness,
    ),
    levels,
  };
}

function getLevelRows(
  table: LuaTableConstructor,
): { readonly index: number; readonly value: LuaTableConstructor }[] {
  return getSortedNumericTableEntries(table).filter(
    (entry): entry is { readonly index: number; readonly value: LuaTableConstructor } =>
      entry.value.type === "TableConstructorExpression",
  );
}

function readSkillLevel(level: number, row: LuaTableConstructor): RawSkillLevel {
  const costExpr = getTableField(row, "cost");
  const optional = {
    baseMultiplier: readNumberField(row, "baseMultiplier"),
    cooldown: readNumberField(row, "cooldown"),
    storedUses: readNumberField(row, "storedUses"),
    manaCost:
      costExpr?.type === "TableConstructorExpression"
        ? readNumberField(costExpr, "Mana")
        : undefined,
    attackSpeedMultiplier: readNumberField(row, "attackSpeedMultiplier"),
  };
  return {
    level,
    ...Object.fromEntries(
      Object.entries(optional).filter(([, value]) => value !== undefined),
    ),
  };
}

function readConstantStats(expr: LuaExpression | undefined): StatValue[] {
  if (!expr || expr.type !== "TableConstructorExpression") return [];
  const result: StatValue[] = [];
  for (const field of expr.fields) {
    if (
      field.type === "TableValue" &&
      field.value.type === "TableConstructorExpression"
    ) {
      const idExpr = getNumericTableEntry(field.value, 1);
      const valExpr = getNumericTableEntry(field.value, 2);
      const id = idExpr ? evalScalar(idExpr) : undefined;
      const value = valExpr ? evalScalar(valExpr) : undefined;
      if (typeof id === "string" && typeof value === "number") {
        result.push({ id, value });
      }
    }
  }
  return result;
}

export function parseGlobalSkillTypes(luaSource: string): string[] {
  const ast = luaparse.parse(luaSource, { luaVersion: "5.1" });
  const names = new Set<string>();

  for (const stmt of ast.body) {
    if (stmt.type !== "AssignmentStatement") continue;
    const varNode = stmt.variables[0];
    const initNode = stmt.init[0];
    if (
      varNode?.type === "Identifier" &&
      varNode.name === "SkillType" &&
      initNode?.type === "TableConstructorExpression"
    ) {
      for (const field of initNode.fields) {
        if (field.type === "TableKeyString") {
          names.add(field.key.name);
        }
      }
    }
  }

  return [...names].sort();
}

export function parseGemsLua(luaSource: string): RawGemEntry[] {
  const ast = luaparse.parse(luaSource, { luaVersion: "5.1" });
  const ret = ast.body.find(
    (stmt): stmt is luaparse.ReturnStatement => stmt.type === "ReturnStatement",
  );
  const rootTable = ret?.arguments[0];
  if (!rootTable || rootTable.type !== "TableConstructorExpression") {
    throw new Error("Gems.lua did not return a top-level table.");
  }

  // Lua tables overwrite earlier entries with the same key (e.g. duplicate Metadata keys in Gems.lua).
  const entriesByGemId = new Map<string, RawGemEntry>();
  for (const field of rootTable.fields) {
    if (
      field.type !== "TableKey" ||
      field.value.type !== "TableConstructorExpression"
    ) {
      continue;
    }
    const gemId = evalScalar(field.key);
    if (typeof gemId !== "string") continue;

    const tbl = field.value;
    const name = readStringField(tbl, "name");
    const grantedEffectId = readStringField(tbl, "grantedEffectId");
    if (!name || !grantedEffectId) continue;

    const rawTags = readBooleanKeySet(getTableField(tbl, "tags"));
    const tagSet = new Set(rawTags);
    const isSupport = tagSet.has("support");
    const isActive = tagSet.has("grants_active_skill");

    const weaponReqRaw = readStringField(tbl, "weaponRequirements") ?? "";
    const weaponRequirements = weaponReqRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const gemFamily = readStringField(tbl, "gemFamily");

    const additionalGrantedEffectIds: string[] = [];
    for (let idx = 1; idx <= 8; idx += 1) {
      const additionalId = readStringField(
        tbl,
        `additionalGrantedEffectId${idx}`,
      );
      if (additionalId) {
        additionalGrantedEffectIds.push(additionalId);
      }
    }

    entriesByGemId.set(gemId, {
      gemId,
      name,
      variantId: readStringField(tbl, "variantId") ?? grantedEffectId,
      grantedEffectId,
      additionalGrantedEffectIds,
      gemType: readStringField(tbl, "gemType") ?? (isSupport ? "Support" : "Skill"),
      ...(gemFamily ? { gemFamily } : {}),
      tagString: readStringField(tbl, "tagString") ?? "",
      tags: rawTags
        .filter((t) => t !== "grants_active_skill" && t !== "support")
        .sort(),
      isSupport,
      isActive,
      weaponRequirements,
      reqStr: readNumberField(tbl, "reqStr") ?? 0,
      reqDex: readNumberField(tbl, "reqDex") ?? 0,
      reqInt: readNumberField(tbl, "reqInt") ?? 0,
      tier: readNumberField(tbl, "Tier") ?? 0,
    });
  }

  return [...entriesByGemId.values()];
}

function collectSkillAssignments(
  body: readonly LuaNode[],
  out: Map<string, LuaTableConstructor>,
): void {
  for (const stmt of body) {
    if (stmt.type === "ReturnStatement") {
      const fn = stmt.arguments[0];
      if (fn && fn.type === "FunctionDeclaration") {
        collectSkillAssignments(fn.body, out);
      }
      continue;
    }

    if (stmt.type !== "AssignmentStatement") continue;
    const target = stmt.variables[0];
    const value = stmt.init[0];
    if (
      target?.type === "IndexExpression" &&
      target.base.type === "Identifier" &&
      target.base.name === "skills" &&
      value?.type === "TableConstructorExpression"
    ) {
      const key = evalScalar(target.index);
      if (typeof key === "string") {
        out.set(key, value);
      }
    }
  }
}

export function parseSkillsLua(luaSource: string): Map<string, RawSkillEffect> {
  const ast = luaparse.parse(luaSource, { luaVersion: "5.1" });
  const rawTables = new Map<string, LuaTableConstructor>();
  collectSkillAssignments(ast.body, rawTables);

  const effects = new Map<string, RawSkillEffect>();

  for (const [id, tbl] of rawTables) {
    const name = readStringField(tbl, "name") ?? id;
    const description = readStringField(tbl, "description") ?? "";
    const support = readBooleanField(tbl, "support");
    const isLineage = readBooleanField(tbl, "isLineage");
    const hidden = readBooleanField(tbl, "hidden");
    const castTime = readNumberField(tbl, "castTime");
    const ignoreMinionTypes = readBooleanField(tbl, "ignoreMinionTypes");

    const gemFamilyExpr = getTableField(tbl, "gemFamily");
    const gemFamilyList = readStringArray(gemFamilyExpr);
    const gemFamily =
      gemFamilyList[0] ?? readStringField(tbl, "gemFamily");

    const skillTypes = readBooleanKeySet(getTableField(tbl, "skillTypes")).sort();
    // Order is significant for RPN evaluation (AND / OR / NOT)!
    const requireSkillTypes = readStringArray(getTableField(tbl, "requireSkillTypes"));
    const excludeSkillTypes = readStringArray(getTableField(tbl, "excludeSkillTypes"));
    const addSkillTypes = readStringArray(getTableField(tbl, "addSkillTypes"));

    let baseManaCost: number | undefined;
    let spiritReservation: number | undefined;
    let manaMultiplier = 0;
    let levels: RawSkillLevel[] = [];

    const levelsExpr = getTableField(tbl, "levels");
    if (levelsExpr?.type === "TableConstructorExpression") {
      levels = getLevelRows(levelsExpr).map(({ index, value }) =>
        readSkillLevel(index, value),
      );
      const level1 = getNumericTableEntry(levelsExpr, 1);
      if (level1?.type === "TableConstructorExpression") {
        const mult = readNumberField(level1, "manaMultiplier");
        if (mult !== undefined) {
          manaMultiplier = mult;
        }
        const spirit = readNumberField(level1, "spiritReservationFlat");
        if (spirit !== undefined) {
          spiritReservation = spirit;
        }
        const costExpr = getTableField(level1, "cost");
        if (costExpr?.type === "TableConstructorExpression") {
          baseManaCost = readNumberField(costExpr, "Mana");
        }
      }
    }

    let constantStats: StatValue[] = [];
    let stats: string[] = [];
    const statSets: RawSkillStatSet[] = [];
    const qualityStats = readQualityStats(getTableField(tbl, "qualityStats"));

    const statSetsExpr = getTableField(tbl, "statSets");
    if (statSetsExpr?.type === "TableConstructorExpression") {
      const entries = getSortedNumericTableEntries(statSetsExpr);
      for (const entry of entries) {
        if (entry.value.type === "TableConstructorExpression") {
          statSets.push(readSkillStatSet(entry.value));
        }
      }
      const firstSet = statSets[0];
      if (firstSet) {
        constantStats = [...firstSet.constantStats];
        stats = [...firstSet.stats];
      }
    }

    effects.set(id, {
      id,
      name,
      description,
      support,
      isLineage,
      hidden,
      ...(gemFamily ? { gemFamily } : {}),
      ...(castTime !== undefined ? { castTime } : {}),
      ...(baseManaCost !== undefined ? { baseManaCost } : {}),
      ...(spiritReservation !== undefined ? { spiritReservation } : {}),
      manaMultiplier,
      skillTypes,
      requireSkillTypes,
      excludeSkillTypes,
      addSkillTypes,
      ignoreMinionTypes,
      constantStats,
      stats,
      qualityStats,
      statSets,
      levels,
    });
  }

  return effects;
}
