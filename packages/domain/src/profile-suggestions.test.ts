import { describe, expect, it } from "vitest";
import skills from "../../../data/generated/skills.json";
import supports from "../../../data/generated/supports.json";
import rules from "../../../data/generated/profile-rules.json";
import {
  FOCUS_TAG_CATALOG,
  applyBuildProfileSuggestion,
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  assessBuildProfile,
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
      focus: assessBuildProfile({ ...input, buildPlan }).focus,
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
    expect(assessBuildProfile({ ...input, buildPlan: next }).focus.status).toBe(
      "focused",
    );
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
        focus: assessBuildProfile({ ...input, buildPlan }).focus,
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

describe("coach rating boundaries", () => {
  it("counts independent conflicts once and keeps the two axes independent", () => {
    const two = original.filter((tag) => tag !== "Shock");
    const four = [...original, "Freeze"];
    for (const [tags, status, count] of [
      [two, "low", 2],
      [original, "low", 3],
      [four, "contradictory", 4],
    ] as const) {
      const result = assessBuildProfile(setup(tags)).plausibility;
      expect(result.summary.mismatchCount + result.summary.gapCount).toBe(count);
      expect(result.status).toBe(status);
    }
  });

  it("keeps extreme ratings without defense, regardless of order or priorities", () => {
    const all = FOCUS_TAG_CATALOG.map((t) => t.id);
    const offensive = FOCUS_TAG_CATALOG.filter(
      (t) => t.profileGroup !== "defense",
    ).map((t) => t.id);
    for (const tags of [all, [...all].reverse(), [...offensive, "Custom"]]) {
      const input = setup(tags, { primaryIdentity: "Wolf", primaryDamage: "Cold" });
      const result = assessBuildProfile(input);
      expect(result.focus.status).toBe("extreme");
      expect(result.plausibility.status).toBe("contradictory");
      expect(result.plausibility.issues).toContainEqual(
        expect.objectContaining({ tagIds: ["Wolf", "Ranged"] }),
      );
      expect(evaluateBuildProfileTagHints(input).get("Wolf")?.preview).toEqual(result);
    }
  });

  it("crosses the extreme boundary at ten excess goals", () => {
    const tags = ["Bear", "Wolf", "Wyvern", "Minion", "Totem", "Warcry",
      "Companion", "Melee", "Spell", "Ranged", "Freeze", "Stun"];
    expect(assessBuildProfile(setup(tags)).focus).toMatchObject({
      totalExcess: 9, status: "overloaded",
    });
    expect(assessBuildProfile(setup([...tags, "Rage", "Charges"])).focus)
      .toMatchObject({ totalExcess: 10, status: "extreme" });
  });
});

describe("coherent goals and resource planning", () => {
  it.each([
    ["Wolf", "Melee", "Cold", "Freeze", "LunarAssault"],
    ["Bear", "Melee", "Fire", "Ignite", "BearFuryOfTheMountain"],
    ["Ranged", "Ranged", "Lightning", "Shock", "ElectrocutingArrow"],
  ])(
    "links partial conversion for %s without dropping a complementary resource",
    (identity, style, damage, effect, skillId) => {
      const tags = [
        identity,
        ...(identity === "Ranged" ? [] : ["Shapeshift"]),
        style,
        "Physical",
        damage,
        effect,
        "Rage",
        "Armour",
      ];
      const input = setup(tags, undefined, [
        { id: "s", role: "clear", skillId, variants: [] },
      ]);
      const result = assessBuildProfile(input);
      expect(result.focus.conversion?.skillId).toBe(skillId);
      expect(result.focus.status).toBe("focused");
      expect(result.plausibility.status).toBe("supported");
      expect(suggestBuildProfile(input).some((x) => x.kind === "change")).toBe(
        false,
      );
      expect(
        assessBuildProfile(
          setup(tags.reverse(), undefined, input.buildPlan.skillSlots),
        ).focus,
      ).toEqual(result.focus);
    },
  );
  it("does not combine unrelated skills, competing goals or multiple effects of the same role", () => {
    expect(
      assessBuildProfile(setup(["Wolf", "Melee", "Physical", "Fire"])).focus
        .status,
    ).toBe("balanced");
    expect(
      assessBuildProfile(setup(["Melee", "Physical", "Cold", "Lightning"]))
        .focus.status,
    ).toBe("balanced");
    const input = setup([
      "Bear",
      "Melee",
      "Physical",
      "Stun",
      "Freeze",
      "Rage",
    ]);
    const focus = assessBuildProfile(input).focus;
    expect(focus.reasons[0]?.tagIds).toEqual(["Freeze", "Stun"]);
    expect(evaluateBuildProfileTagHints(input).get("Rage")?.focus.role).toBe(
      "withinAllowance",
    );
  });
  const passives = [
    { id: 1, name: "Maximum", stats: ["+3 to Maximum Rage"] },
    { id: 2, name: "Melee", stats: ["Gain 1 Rage on Melee Hit"] },
    {
      id: 3,
      name: "Endurance",
      stats: [
        "Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy",
      ],
    },
    {
      id: 4,
      name: "Power",
      stats: ["Gain a Power Charge when you consume an Elemental Infusion"],
    },
  ];
  function resource(tags: string[], ids: number[], skillId?: string) {
    const input = setup(
      tags,
      undefined,
      skillId ? [{ id: "s", role: "clear", skillId, variants: [] }] : [],
    );
    return assessBuildProfile({
      ...input,
      catalog: { ...raw, passives },
      buildPlan: { ...input.buildPlan, meta: { importedNodeIds: ids } },
    }).plausibility;
  }
  it("keeps potential passive sources distinct from active ones and checks consumers after import", () => {
    const tags = ["Melee", "Physical", "Rage"];
    expect(resource(tags, []).resourcePlans[0]).toMatchObject({
      stage: "profile",
      passive: { id: 2, allocated: false },
    });
    expect(resource(tags, [], "FuriousSlam").resourcePlans[0]?.stage).toBe(
      "skills",
    );
    expect(
      resource(tags, [1], "FuriousSlam").issues.some((f) =>
        f.tagIds.includes("Rage"),
      ),
    ).toBe(true);
    const active = resource(tags, [2], "FuriousSlam");
    expect(active.supportedConnections).toContainEqual(
      expect.objectContaining({ source: "allocatedPassive", tagIds: ["Rage"] }),
    );
    expect(resource(tags, [], "LunarAssault").status).toBe("supported");
    expect(resource(tags, [2], "LunarAssault").status).toBe("strong");
    expect(active.resourcePlans[0]).toMatchObject({
      stage: "tree",
      passive: { id: 2, allocated: true },
    });
    expect(active.issues.some((f) => f.tagIds.includes("Rage"))).toBe(false);
    expect(
      resource(["Spell", "Fire", "Rage"], [2]).resourcePlans[0]?.passive,
    ).toBeUndefined();
    // Rampage explicitly cannot gain Rage during use. Maul generates it.
    expect(resource(tags, [], "BearRampage").resourcePlans[0]?.tag).toBe("Rage");
    expect(resource(tags, [], "BearMaul").resourcePlans).toEqual([]);
  });
  it("does not treat an Endurance passive as a Power Charge producer", () => {
    const tags = ["Spell", "Physical", "Stun", "Charges"];
    const missing = resource(tags, [3], "Bonestorm");
    expect(missing.resourcePlans[0]?.passive).toMatchObject({
      id: 4,
      allocated: false,
    });
    expect(missing.issues.some((f) => f.tagIds.includes("Charges"))).toBe(true);
    expect(
      resource(tags, [4], "Bonestorm").issues.some((f) =>
        f.tagIds.includes("Charges"),
      ),
    ).toBe(false);
  });
});
