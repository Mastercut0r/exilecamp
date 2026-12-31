import { describe, expect, it } from "vitest";
import { parseBuildPlanJson, validateBuildPlan } from "./index.js";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Uses every field of the schema. */
const FULL_PLAN: Json = {
  schemaVersion: 1,
  id: "build-1",
  meta: {
    name: "Wolf",
    className: "Druid",
    ascendancyName: "Shaman",
    level: 90,
    importedNodeIds: [1, 2],
  },
  focusTags: ["Wolf", "Physical"],
  profilePriorities: { primaryIdentity: "Wolf", primaryDamage: "Physical" },
  skillSlots: [
    {
      id: "slot-1",
      role: "payoff",
      skillId: "WolfShred",
      grantedByAscendancy: true,
      socketLimit: 4,
      activeVariantId: "variant-1",
      variants: [
        {
          id: "variant-1",
          name: "Main",
          supportIds: ["SupportA"],
          socketedSkillIds: ["SkillA"],
        },
      ],
    },
  ],
  passivePlan: { marks: [{ nodeId: 1, priority: "must" }], pointLimit: 20 },
  ascendancyPlan: { picks: [{ nodeId: 3, choiceId: 4 }] },
};

const REPLACEMENTS: readonly Json[] = [
  null,
  true,
  0,
  -1.5,
  "",
  "text",
  [],
  [null],
  [[1, "a"]],
  {},
  // `String()` throws for these.
  { toString: null, valueOf: null },
  [{ toString: null, valueOf: null }],
];

function kindOf(value: Json): string {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

/** One copy of `value` per nested position, with `replacement` at that position. */
function* replaceEverywhere(
  value: Json,
  replacement: Json,
  path = "$",
): Generator<{ path: string; original: Json; plan: Json }> {
  yield { path, original: value, plan: replacement };
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      for (const next of replaceEverywhere(entry, replacement, `${path}[${index}]`)) {
        yield { ...next, plan: value.map((other, i) => (i === index ? next.plan : other)) };
      }
    }
  } else if (typeof value === "object" && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      for (const next of replaceEverywhere(entry, replacement, `${path}.${key}`)) {
        yield { ...next, plan: { ...value, [key]: next.plan } };
      }
    }
  }
}

describe("validateBuildPlan with arbitrary JSON", () => {
  it("accepts the full plan that the other cases start from", () => {
    expect(validateBuildPlan(FULL_PLAN)).toEqual({ ok: true, buildPlan: FULL_PLAN });
  });

  it.each(REPLACEMENTS.map((value) => [JSON.stringify(value), value] as const))(
    "reports %s at every nested position instead of throwing",
    (_label, replacement) => {
      for (const { path, original, plan } of replaceEverywhere(FULL_PLAN, replacement)) {
        const parse = () => parseBuildPlanJson(JSON.stringify(plan));
        expect(parse, path).not.toThrow();
        const result = parse();
        // A value of the same kind may be valid, e.g. another name.
        if (kindOf(original) !== kindOf(replacement)) {
          expect(result.ok, path).toBe(false);
        }
        if (!result.ok) {
          expect(result.issues[0]?.message, path).toEqual({
            en: expect.any(String),
            de: expect.any(String),
          });
        }
      }
    },
  );

  it("names the broken variant", () => {
    const result = validateBuildPlan({
      ...FULL_PLAN,
      skillSlots: [{ id: "slot-1", role: "payoff", variants: [null] }],
    });
    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: "INVALID_SKILL_SLOTS", path: "skillSlots[0].variants[0]" }],
    });
  });

  it("survives extremely deep nesting", () => {
    const depth = 100_000;
    const deep = JSON.parse("[".repeat(depth) + "]".repeat(depth)) as Json;
    const result = validateBuildPlan({ ...FULL_PLAN, schemaVersion: deep });
    expect(result).toMatchObject({ ok: false, issues: [{ path: "schemaVersion" }] });
  });
});
