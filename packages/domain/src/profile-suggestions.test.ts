import { describe, expect, it } from "vitest";
import skills from "../../../data/generated/skills.json";
import supports from "../../../data/generated/supports.json";
import rules from "../../../data/generated/profile-rules.json";
import {
  FOCUS_TAG_CATALOG,
  applyBuildProfileSuggestion,
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfileFocus,
  evaluateBuildProfilePlausibility,
  evaluateBuildProfileTagHints,
  suggestBuildProfile,
  updateBuildProfile,
  type BuildPlan,
  type GeneratedProfileRulesDataset,
  type ProfilePlausibilityCatalog,
  type ProfileChange,
  type BuildProfilePriorities,
} from "./index.js";

const raw = {
  skills: skills.skills,
  supports: supports.supports,
} as unknown as ProfilePlausibilityCatalog;
const catalog = createProfilePlausibilityCatalogIndex(raw);
const profileRules = rules as unknown as GeneratedProfileRulesDataset;
const original = ["Wolf", "Ranged", "Shapeshift", "Fire", "Shock"];

function setup(
  focusTags: readonly string[],
  profilePriorities?: BuildProfilePriorities,
  skillSlots?: BuildPlan["skillSlots"],
) {
  const buildPlan = createEmptyBuildPlan({
    id: "one",
    name: "Test",
    className: "Druid",
    focusTags,
    profilePriorities,
    skillSlots,
  });
  return { buildPlan, catalog, profileRules };
}

function first(input: ReturnType<typeof setup>): ProfileChange {
  const change = suggestBuildProfile(input)[0];
  if (change?.kind !== "change") throw new Error("Expected a verified change");
  return change;
}

describe("suggestBuildProfile", () => {
  it("keeps the form, proves the full path and applies exactly the preview", () => {
    const input = setup(original, { primaryIdentity: "Wolf" });
    const copy = structuredClone(input.buildPlan);
    const change = first(input);
    const alternative = suggestBuildProfile(input).find(
      (s) => s.reason === "SWITCH_IDENTITY",
    );
    expect(alternative).toMatchObject({
      update: { priorities: { primaryIdentity: "Ranged" } },
      after: { plausibility: { status: "supported" } },
    });
    expect(input.buildPlan).toEqual(copy);
    expect(change.update).toEqual({
      removeTags: ["Fire", "Ranged", "Shock"],
      addTags: ["Cold", "Melee", "Freeze"],
      priorities: { primaryDamage: "Cold" },
    });
    expect(change.before.focus.status).toBe("focused");
    expect(change.before.plausibility.status).toBe("low");
    expect(change.after.focus.status).toBe("focused");
    expect(change.after.plausibility.status).toBe("supported");
    expect(change.after.plausibility.findings).toContainEqual(
      expect.objectContaining({
        code: "COMBINED_PRIMARY_SKILL_SUPPORTED",
        source: "catalogOption",
        evidence: expect.objectContaining({
          catalogSkillIds: expect.arrayContaining(["LunarAssault"]),
        }),
      }),
    );
    const buildPlan = applyBuildProfileSuggestion(input, change);
    expect(buildPlan.focusTags).toEqual([
      "Wolf",
      "Shapeshift",
      "Cold",
      "Melee",
      "Freeze",
    ]);
    expect(change.after).toEqual({
      focus: evaluateBuildProfileFocus(buildPlan),
      plausibility: evaluateBuildProfilePlausibility({ ...input, buildPlan }),
    });
    expect(input.buildPlan).toEqual(copy);
  });

  it("respects Ranged and proves a real ranged skill", () => {
    const change = first(setup(original, { primaryIdentity: "Ranged" }));
    expect(change.after.focus.priorities.primaryIdentity.value).toBe("Ranged");
    expect(change.after.plausibility.findings).toContainEqual(
      expect.objectContaining({
        code: "COMBAT_STYLE_DAMAGE_SUPPORTED",
        evidence: expect.objectContaining({
          catalogSkillIds: expect.arrayContaining([expect.any(String)]),
        }),
      }),
    );
    expect(change.update.removeTags).toContain("Wolf");
  });

  it.each(["Fire", "Cold", "Lightning"])(
    "reduces three damage types around %s",
    (primaryDamage) => {
      const input = setup(["Spell", "Fire", "Cold", "Lightning"], {
        primaryDamage,
      });
      expect(first(input).goalTagIds).toEqual([primaryDamage, "Spell"]);
      expect(first(input).reason).toBe("REDUCE_SPREAD");
    },
  );

  it("limits the full catalog, keeps other build data and ignores input order", () => {
    const tags = [...FOCUS_TAG_CATALOG.map((t) => t.id), "Custom"];
    const input = setup(tags, {
      primaryIdentity: "Wolf",
      primaryDamage: "Cold",
    });
    const options = suggestBuildProfile(input);
    expect(options.length).toBeLessThanOrEqual(3);
    expect(
      suggestBuildProfile({
        ...setup([...tags].reverse(), input.buildPlan.profilePriorities),
        catalog: {
          skills: [...raw.skills].reverse(),
          supports: [...raw.supports].reverse(),
        },
        profileRules: [...profileRules.rules].reverse(),
      }),
    ).toEqual(options);
    const next = applyBuildProfileSuggestion(input, first(input));
    expect(next.focusTags).toEqual(
      expect.arrayContaining([
        "Custom",
        "Wolf",
        "Cold",
        ...FOCUS_TAG_CATALOG.filter((t) => t.profileGroup === "defense").map(
          (t) => t.id,
        ),
      ]),
    );
    expect(next.meta).toBe(input.buildPlan.meta);
    expect(next.skillSlots).toBe(input.buildPlan.skillSlots);
    expect(evaluateBuildProfileFocus(next).status).toBe("focused");
  });

  it("guides incomplete plans and gives evidence without changing coherent plans", () => {
    expect(suggestBuildProfile(setup([]))[0]?.reason).toBe("CHOOSE_IDENTITY");
    expect(first(setup(["Wolf"])).goalTagIds).toEqual(["Wolf", "Cold"]);
    const input = setup(["Wolf", "Cold"]);
    const hint = suggestBuildProfile(input)[0]!;
    expect(hint.reason).toBe("MATCHING_SKILLS");
    expect(hint.findings[0]?.evidence.catalogSkillIds).toContain(
      "LunarAssault",
    );
    expect(applyBuildProfileSuggestion(input, hint)).toBe(input.buildPlan);
    expect(
      suggestBuildProfile({ ...input, catalog: { skills: [], supports: [] } }),
    ).toMatchObject([{ kind: "advice", reason: "INSUFFICIENT_EVIDENCE" }]);
  });

  it("does not erase a goal to hide a missing rule or an explicit source requirement", () => {
    const missing = { ...setup(["Wolf", "Cold", "Freeze"]), profileRules: [] };
    expect(suggestBuildProfile(missing)).toMatchObject([
      {
        kind: "advice",
        reason: "INSUFFICIENT_EVIDENCE",
        findings: [{ code: "MISSING_PROFILE_RULE" }],
      },
    ]);
    expect(
      suggestBuildProfile(setup(["Melee", "Physical", "Bleed"])),
    ).toMatchObject([
      {
        kind: "advice",
        reason: "CHECK_SOURCE",
        findings: [{ code: "MECHANIC_EXPLICIT_SOURCE_REQUIRED" }],
      },
    ]);
  });

  it("distinguishes consumers, inactive variants and active alternative sources", () => {
    const slot = {
      id: "slot",
      role: "payoff" as const,
      skillId: "ShockchainArrow",
      variants: [
        { id: "a", name: "A", supportIds: [] },
        { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
      ],
    };
    const input = setup(original, { primaryIdentity: "Wolf" }, [slot]);
    const hint = suggestBuildProfile(input).find(
      (s) => s.reason === "CHECK_SOURCE",
    )!;
    expect(hint.findings[0]?.evidence).toMatchObject({
      consumerSlotIds: ["slot"],
      activeSupportIds: [],
    });
    expect(applyBuildProfileSuggestion(input, hint)).toBe(input.buildPlan);
    const active = setup(original, { primaryIdentity: "Wolf" }, [
      { ...slot, activeVariantId: "b" },
    ]);
    const coherent = setup(
      ["Wolf", "Cold", "Shock"],
      undefined,
      active.buildPlan.skillSlots,
    );
    expect(suggestBuildProfile(coherent)[0]?.findings).toContainEqual(
      expect.objectContaining({
        code: "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE",
        source: "activeBuild",
      }),
    );
    const change = first(active);
    expect(change.goalTagIds).toContain("Shock");
    expect(change.after.plausibility.findings).toContainEqual(
      expect.objectContaining({
        source: "activeBuild",
        evidence: expect.objectContaining({
          activeSupportIds: ["ShockConductionSupportTwo"],
        }),
      }),
    );
    const stale = first(input);
    for (const buildPlan of [
      active.buildPlan,
      { ...input.buildPlan, id: "two" },
      updateBuildProfile(input.buildPlan, { addTags: ["Armour"] }),
      updateBuildProfile(input.buildPlan, {
        priorities: { primaryIdentity: "Ranged" },
      }),
    ]) {
      expect(applyBuildProfileSuggestion({ ...input, buildPlan }, stale)).toBe(
        buildPlan,
      );
    }
    expect(applyBuildProfileSuggestion(active, change).skillSlots).toBe(
      active.buildPlan.skillSlots,
    );
  });
});

describe("evaluateBuildProfileTagHints", () => {
  it("uses the actual profile operation and both analyses for every catalog tag", () => {
    const input = setup(["Wolf", "Cold", "Shapeshift"]);
    const hints = evaluateBuildProfileTagHints({ ...input, catalog: raw });
    expect(hints.size).toBe(FOCUS_TAG_CATALOG.length);
    for (const { id } of FOCUS_TAG_CATALOG) {
      const buildPlan = updateBuildProfile(input.buildPlan, { addTags: [id] });
      expect(hints.get(id)?.preview).toEqual({
        focus: evaluateBuildProfileFocus(buildPlan),
        plausibility: evaluateBuildProfilePlausibility({ ...input, buildPlan }),
      });
    }
    expect(hints.get("Wolf")).toMatchObject({
      active: true,
      focus: { role: "withinAllowance" },
    });
    expect(hints.get("Shapeshift")?.focus.role).toBe("subsumed");
    expect(
      hints.get("Freeze")?.mechanics[0]?.evidence.catalogSkillIds,
    ).toContain("LunarAssault");
    expect(hints.get("Ranged")?.mechanics[0]?.code).toBe(
      "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
    );
    expect(hints.get("Armour")?.preview).toEqual(hints.get("Wolf")?.preview);
    expect(hints.get("Armour")?.focus.role).toBe("neutral");
    expect(hints.get("Fire")?.focus.excessDelta).toBe(1);
  });
});
