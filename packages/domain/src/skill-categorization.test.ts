import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import {
  ROLE_SUPPORT_FOCUS,
  SKILL_BOARD_CATEGORIES,
  SKILL_BOARD_CATEGORY_META,
  SKILL_FOCUSES,
  SKILL_FOCUS_META,
  addSkillSlot,
  assignSkillToSlot,
  calculateBuildSpiritSummary,
  createEmptyBuildPlan,
  exploreCompatibleSupports,
  filterAndRankSkills,
  getBuildSlotBoardCategory,
  getSkillArchetypeOptions,
  getSkillBoardCategory,
  getSkillBoardCategoryLabel,
  getSkillBoardCategoryMeta,
  getSkillFocusLabel,
  getSkillFocusMeta,
  getSkillFocusShortLabel,
  getSkillRoleSupportFocus,
  inferDefaultSkillFocus,
  isSkillFocus,
  isSpiritBoardSkill,
  normalizeLegacyBuildPlanFocuses,
  parseBuildPlanJson,
  resolveSkillFocus,
  serializeBuildPlanJson,
  updateSkillSlotRole,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type SkillDefinition,
  type SkillFocus,
} from "./index.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const supportsDataset = rawSupportsData as unknown as GeneratedSupportsDataset;
const allSkills = skillsDataset.skills;
const allSupports = supportsDataset.supports;
const skillsById = new Map(allSkills.map((skill) => [skill.id, skill]));

function requireSkillByName(name: string): SkillDefinition {
  const found = allSkills.find((skill) => skill.name === name);
  if (!found) {
    throw new Error(`Expected skill "${name}" in generated skills.json`);
  }
  return found;
}

describe("Skill board categorization & localized metadata (#59)", () => {
  it("provides full EN/DE localized metadata for board categories and primary focuses", () => {
    expect(SKILL_BOARD_CATEGORIES).toEqual(["active", "spirit"]);
    expect(SKILL_BOARD_CATEGORY_META).toHaveLength(2);
    for (const category of SKILL_BOARD_CATEGORIES) {
      const meta = getSkillBoardCategoryMeta(category);
      expect(meta.label.en).toBeTruthy();
      expect(meta.label.de).toBeTruthy();
      expect(meta.description.en).toBeTruthy();
      expect(meta.description.de).toBeTruthy();
    }
    expect(getSkillBoardCategoryLabel("active", "en")).toBe("Active Skills");
    expect(getSkillBoardCategoryLabel("active", "de")).toBe("Aktive Skills");
    expect(getSkillBoardCategoryLabel("spirit", "en")).toBe(
      "Spirit & Persistent Buffs",
    );
    expect(getSkillBoardCategoryLabel("spirit", "de")).toBe(
      "Spirit & Dauerhafte Buffs",
    );

    expect(SKILL_FOCUSES).toEqual(["clear", "setup", "payoff", "utility"]);
    expect(SKILL_FOCUS_META).toHaveLength(4);
    for (const focus of SKILL_FOCUSES) {
      expect(isSkillFocus(focus)).toBe(true);
      const meta = getSkillFocusMeta(focus);
      expect(meta.label.en).toBeTruthy();
      expect(meta.label.de).toBeTruthy();
      expect(meta.shortLabel.en).toBeTruthy();
      expect(meta.shortLabel.de).toBeTruthy();
      expect(meta.description.en).toBeTruthy();
      expect(meta.description.de).toBeTruthy();
      expect(getSkillFocusLabel(focus, "en")).toBe(meta.label.en);
      expect(getSkillFocusShortLabel(focus, "de")).toBe(meta.shortLabel.de);
    }
    expect(isSkillFocus("spirit")).toBe(false);
    expect(isSkillFocus("unknown")).toBe(false);
  });

  it("categorizes the 8 reference Werewolf build skills cleanly into 6 active and 2 spirit skills", () => {
    const activeRefNames = [
      "Shred",
      "Lunar Assault",
      "Cross Slash",
      "Arctic Howl",
      "Pounce",
      "Frost Bomb",
    ];
    const spiritRefNames = ["Herald of Ice", "Overwhelming Presence"];

    for (const name of activeRefNames) {
      const skill = requireSkillByName(name);
      expect(isSpiritBoardSkill(skill)).toBe(false);
      expect(getSkillBoardCategory(skill)).toBe("active");
    }

    for (const name of spiritRefNames) {
      const skill = requireSkillByName(name);
      expect(isSpiritBoardSkill(skill)).toBe(true);
      expect(getSkillBoardCategory(skill)).toBe("spirit");
    }
  });

  it("classifies every skill with spiritReservation > 0 as spirit and avoids misclassifying active Meta-socket or cooldown-buff skills", () => {
    const reservingSkills = allSkills.filter(
      (skill) =>
        skill.spiritReservation !== undefined && skill.spiritReservation > 0,
    );
    expect(reservingSkills.length).toBeGreaterThan(50);

    for (const skill of reservingSkills) {
      expect(isSpiritBoardSkill(skill)).toBe(true);
      expect(getSkillBoardCategory(skill)).toBe("spirit");
    }

    // Persistent / Aura / Herald skills with 0 or variable spirit reservation stay in "spirit"
    for (const name of [
      "Blasphemy",
      "Discipline",
      "Purity of Ice",
      "Cast on Critical",
      "Cast on Elemental Ailment",
      "Herald of Ash",
      "Herald of Thunder",
      "Wolf Pack",
      "Skeletal Arsonist",
    ]) {
      const skill = requireSkillByName(name);
      expect(getSkillBoardCategory(skill)).toBe("spirit");
    }

    // Active skills that merely accept a Meta socket or have a non-persistent Buff tag stay "active"
    for (const name of [
      "Pounce",
      "Arctic Howl",
      "Ferocious Roar",
      "Hand of Chayula",
      "Spell Totem",
      "Ancestral Warrior Totem",
      "Emergency Reload",
      "Blood Rage",
    ]) {
      const skill = requireSkillByName(name);
      expect(getSkillBoardCategory(skill)).toBe("active");
    }
  });

  it("calculates Spirit budget totals and per-slot breakdowns across active, fixed-spirit, variable-spirit, and empty slots", () => {
    const referenceSkills = [
      requireSkillByName("Shred"),
      requireSkillByName("Lunar Assault"),
      requireSkillByName("Cross Slash"),
      requireSkillByName("Arctic Howl"),
      requireSkillByName("Pounce"),
      requireSkillByName("Frost Bomb"),
      requireSkillByName("Herald of Ice"),
      requireSkillByName("Overwhelming Presence"),
    ];

    let plan = createEmptyBuildPlan({
      id: "werewolf-ref",
      name: "Frost Werewolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Wolf", "Physical", "Cold", "Freeze"],
    });

    for (const [index, skill] of referenceSkills.entries()) {
      plan = addSkillSlot(plan, {
        id: `slot-${index + 1}`,
        skill,
      });
    }

    // Add an empty legacy slot and a variable/0-spirit persistent aura (Blasphemy)
    const blasphemy = requireSkillByName("Blasphemy");
    plan = addSkillSlot(plan, { id: "slot-blasphemy", skill: blasphemy });
    plan = addSkillSlot(plan, { id: "slot-empty-legacy", role: "spirit" });
    plan = addSkillSlot(plan, {
      id: "slot-unknown",
      role: "clear",
      skillId: "NonExistentSkillId",
    });

    const summaryFromMap = calculateBuildSpiritSummary(plan, skillsById);
    const summaryFromArray = calculateBuildSpiritSummary(plan, allSkills);
    expect(summaryFromArray).toEqual(summaryFromMap);

    // Herald of Ice (30) + Overwhelming Presence (30) = 60 Spirit; Blasphemy has 0/variable base reservation
    expect(summaryFromMap.totalReservedSpirit).toBe(60);
    expect(summaryFromMap.spiritSkillCount).toBe(3);
    expect(summaryFromMap.reservingSkillCount).toBe(2);
    expect(summaryFromMap.slots.map((entry) => entry.skillName)).toEqual([
      "Herald of Ice",
      "Overwhelming Presence",
      "Blasphemy",
    ]);
    expect(summaryFromMap.slots[0]).toMatchObject({
      skillId: "HeraldOfIce",
      boardCategory: "spirit",
      focus: "payoff",
      spiritReservation: 30,
      hasVariableOrZeroReservation: false,
    });
    expect(summaryFromMap.slots[1]).toMatchObject({
      skillId: "OverwhelmingPresence",
      boardCategory: "spirit",
      focus: "utility",
      spiritReservation: 30,
      hasVariableOrZeroReservation: false,
    });
    expect(summaryFromMap.slots[2]).toMatchObject({
      skillId: blasphemy.id,
      boardCategory: "spirit",
      focus: "utility",
      spiritReservation: 0,
      hasVariableOrZeroReservation: true,
    });

    // Empty legacy spirit slot resolves to "spirit" board category; filled slots use game data
    expect(
      getBuildSlotBoardCategory(
        plan.skillSlots.find((s) => s.id === "slot-empty-legacy")!,
        skillsById,
      ),
    ).toBe("spirit");
    expect(
      getBuildSlotBoardCategory(
        plan.skillSlots.find((s) => s.skillId === "HeraldOfIce")!,
        skillsById,
      ),
    ).toBe("spirit");
    expect(
      getBuildSlotBoardCategory(
        plan.skillSlots.find((s) => s.skillId === "WolfPounce")!,
        skillsById,
      ),
    ).toBe("active");
  });
});

describe("Deterministic focus recommendation (inferDefaultSkillFocus) (#59)", () => {
  it("recommends sensible focuses for all 8 reference Werewolf skills (active + spirit)", () => {
    const expected: Record<string, SkillFocus> = {
      Shred: "payoff",
      "Lunar Assault": "clear",
      "Cross Slash": "payoff",
      "Arctic Howl": "setup",
      Pounce: "utility",
      "Frost Bomb": "setup",
      "Herald of Ice": "payoff",
      "Overwhelming Presence": "utility",
    };

    for (const [name, expectedFocus] of Object.entries(expected)) {
      const skill = requireSkillByName(name);
      expect(inferDefaultSkillFocus(skill)).toBe(expectedFocus);
    }
  });

  it("infers sensible primary focuses across diverse PoE 2 archetypes and always returns a valid SkillFocus", () => {
    // Spot-check diverse archetypes across all 4 focuses
    expect(inferDefaultSkillFocus(requireSkillByName("Spark"))).toBe("clear");
    expect(inferDefaultSkillFocus(requireSkillByName("Lightning Arrow"))).toBe(
      "clear",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Herald of Ash"))).toBe(
      "clear",
    );
    expect(
      inferDefaultSkillFocus(requireSkillByName("Skeletal Arsonist")),
    ).toBe("clear");

    expect(inferDefaultSkillFocus(requireSkillByName("Maul"))).toBe("setup");
    expect(inferDefaultSkillFocus(requireSkillByName("Orb of Storms"))).toBe(
      "setup",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Ferocious Roar"))).toBe(
      "setup",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Combat Frenzy"))).toBe(
      "setup",
    );

    expect(inferDefaultSkillFocus(requireSkillByName("Sunder"))).toBe("payoff");
    expect(inferDefaultSkillFocus(requireSkillByName("Furious Slam"))).toBe(
      "payoff",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Snipe"))).toBe("payoff");
    expect(
      inferDefaultSkillFocus(requireSkillByName("Herald of Thunder")),
    ).toBe("payoff");

    expect(inferDefaultSkillFocus(requireSkillByName("Voltaic Mark"))).toBe(
      "utility",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Blink"))).toBe("utility");
    expect(inferDefaultSkillFocus(requireSkillByName("Cast on Critical"))).toBe(
      "utility",
    );
    expect(inferDefaultSkillFocus(requireSkillByName("Ghost Dance"))).toBe(
      "utility",
    );

    // Total coverage check: every single skill in skills.json produces one of the 4 focuses deterministically
    for (const skill of allSkills) {
      const focus = inferDefaultSkillFocus(skill);
      expect(isSkillFocus(focus)).toBe(true);
      expect(inferDefaultSkillFocus(skill)).toBe(focus);
    }
  });
});

describe("BuildPlan slot helpers & Schema v1 legacy role:'spirit' compatibility (#59)", () => {
  const heraldOfIce = requireSkillByName("Herald of Ice");
  const overwhelmingPresence = requireSkillByName("Overwhelming Presence");
  const lunarAssault = requireSkillByName("Lunar Assault");
  const frostBomb = requireSkillByName("Frost Bomb");

  it("auto-infers default focus in addSkillSlot and assignSkillToSlot while respecting manual overrides", () => {
    const empty = createEmptyBuildPlan({
      id: "auto-focus-plan",
      name: "Auto Focus",
      className: "Druid",
    });

    // 1. addSkillSlot with `skill` and no explicit `role` auto-infers focus & derives skillId
    const withHerald = addSkillSlot(empty, {
      id: "slot-herald",
      skill: heraldOfIce,
    });
    expect(withHerald.skillSlots[0]).toMatchObject({
      id: "slot-herald",
      skillId: heraldOfIce.id,
      role: "payoff",
    });

    // 2. addSkillSlot with explicit `role` keeps the manual override
    const withManualHerald = addSkillSlot(withHerald, {
      id: "slot-herald-clear",
      skill: heraldOfIce,
      role: "clear",
    });
    expect(withManualHerald.skillSlots[1]).toMatchObject({
      id: "slot-herald-clear",
      skillId: heraldOfIce.id,
      role: "clear",
    });

    // 3. assignSkillToSlot with `{ skill }` auto-infers focus when no explicit role is passed
    const withEmptySlot = addSkillSlot(withManualHerald, {
      id: "slot-dynamic",
      role: "clear",
    });
    const assignedFrostBomb = assignSkillToSlot(
      withEmptySlot,
      "slot-dynamic",
      frostBomb.id,
      { skill: frostBomb },
    );
    expect(
      assignedFrostBomb.skillSlots.find((s) => s.id === "slot-dynamic"),
    ).toMatchObject({
      skillId: frostBomb.id,
      role: "setup",
    });

    // 4. assignSkillToSlot with explicit `{ skill, role }` preserves manual override
    const assignedOverride = assignSkillToSlot(
      assignedFrostBomb,
      "slot-dynamic",
      lunarAssault.id,
      { skill: lunarAssault, role: "setup" },
    );
    expect(
      assignedOverride.skillSlots.find((s) => s.id === "slot-dynamic"),
    ).toMatchObject({
      skillId: lunarAssault.id,
      role: "setup",
    });

    // 5. assignSkillToSlot with `autoInferFocus: false` keeps existing slot role
    const preservedRole = assignSkillToSlot(
      assignedOverride,
      "slot-dynamic",
      heraldOfIce.id,
      { skill: heraldOfIce, autoInferFocus: false },
    );
    expect(
      preservedRole.skillSlots.find((s) => s.id === "slot-dynamic"),
    ).toMatchObject({
      skillId: heraldOfIce.id,
      role: "setup",
    });

    // 6. Legacy 3-argument assignSkillToSlot call preserves existing role
    const legacyAssigned = assignSkillToSlot(
      preservedRole,
      "slot-dynamic",
      overwhelmingPresence.id,
    );
    expect(
      legacyAssigned.skillSlots.find((s) => s.id === "slot-dynamic"),
    ).toMatchObject({
      skillId: overwhelmingPresence.id,
      role: "setup",
    });

    // 7. Manual role change via updateSkillSlotRole persists cleanly
    const manuallyChanged = updateSkillSlotRole(
      legacyAssigned,
      "slot-dynamic",
      "utility",
    );
    expect(
      manuallyChanged.skillSlots.find((s) => s.id === "slot-dynamic")?.role,
    ).toBe("utility");
  });

  it("loads, round-trips, resolves, and normalizes legacy Schema v1 BuildPlans with role:'spirit'", () => {
    const legacyPlan = createEmptyBuildPlan({
      id: "legacy-v1-plan",
      name: "Legacy Werewolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Cold", "Freeze"],
      skillSlots: [
        {
          id: "slot-clear",
          role: "clear",
          skillId: lunarAssault.id,
          variants: [],
        },
        {
          id: "slot-spirit-herald",
          role: "spirit",
          skillId: heraldOfIce.id,
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["SupportColdPenetration"] },
          ],
        },
        {
          id: "slot-spirit-aura",
          role: "spirit",
          skillId: overwhelmingPresence.id,
          variants: [],
        },
        {
          id: "slot-spirit-empty",
          role: "spirit",
          variants: [],
        },
      ],
    });

    const json = serializeBuildPlanJson(legacyPlan);
    const parsed = parseBuildPlanJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Lossless validation & round-trip
    expect(parsed.buildPlan).toEqual(legacyPlan);

    // resolveSkillFocus maps legacy "spirit" cleanly using SkillDefinition (or "utility" fallback)
    expect(resolveSkillFocus("spirit", heraldOfIce)).toBe("payoff");
    expect(resolveSkillFocus("spirit", overwhelmingPresence)).toBe("utility");
    expect(resolveSkillFocus("spirit")).toBe("utility");
    expect(resolveSkillFocus("clear", heraldOfIce)).toBe("clear");

    // normalizeLegacyBuildPlanFocuses upgrades only legacy "spirit" slots while preserving variants
    const normalized = normalizeLegacyBuildPlanFocuses(
      parsed.buildPlan,
      skillsById,
    );
    expect(normalized.skillSlots.map((slot) => slot.role)).toEqual([
      "clear",
      "payoff",
      "utility",
      "utility",
    ]);
    expect(normalized.skillSlots[1]?.variants).toEqual(
      legacyPlan.skillSlots[1]?.variants,
    );
    expect(normalized.skillSlots[1]?.activeVariantId).toBe("v1");

    // Idempotent when already normalized
    expect(normalizeLegacyBuildPlanFocuses(normalized, skillsById)).toBe(
      normalized,
    );
  });
});

describe("Support Explorer & Skill Discovery integration (#59)", () => {
  const heraldOfIce = requireSkillByName("Herald of Ice");
  const overwhelmingPresence = requireSkillByName("Overwhelming Presence");
  const wolfFocusTags = ["Shapeshift", "Wolf", "Physical", "Cold", "Freeze"];

  it("ranks damage/Freeze-payoff supports at the top for Herald of Ice with payoff focus and utility supports for Overwhelming Presence", () => {
    for (const focus of SKILL_FOCUSES) {
      expect(ROLE_SUPPORT_FOCUS[focus]).toEqual(getSkillRoleSupportFocus(focus));
      expect(ROLE_SUPPORT_FOCUS[focus].summary.en).toBeTruthy();
      expect(ROLE_SUPPORT_FOCUS[focus].summary.de).toBeTruthy();
    }

    const heraldPayoff = exploreCompatibleSupports(
      heraldOfIce,
      inferDefaultSkillFocus(heraldOfIce),
      allSupports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );
    const heraldClear = exploreCompatibleSupports(
      heraldOfIce,
      "clear",
      allSupports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );
    const heraldLegacySpirit = exploreCompatibleSupports(
      heraldOfIce,
      "spirit",
      allSupports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );

    const topPayoffFamilies = heraldPayoff.groupsByCategory.recommended
      .slice(0, 8)
      .map((group) => group.gemFamily);
    expect(topPayoffFamilies).toContain("Biting Frost");
    expect(topPayoffFamilies).toContain("Elemental Penetration");
    expect(topPayoffFamilies).toContain("Elemental Armament");

    // Payoff focus ranks Biting Frost & Elemental Penetration strictly higher than legacy "spirit"
    const payoffBitingFrost = heraldPayoff.groups.find(
      (g) => g.gemFamily === "Biting Frost",
    );
    const spiritBitingFrost = heraldLegacySpirit.groups.find(
      (g) => g.gemFamily === "Biting Frost",
    );
    expect(payoffBitingFrost).toBeDefined();
    expect(spiritBitingFrost).toBeDefined();
    expect(payoffBitingFrost!.recommendationScore).toBeGreaterThan(
      spiritBitingFrost!.recommendationScore,
    );

    // Clear focus also provides meaningful recommended AoE/Cold/Freeze supports for Herald of Ice
    expect(heraldClear.categoryCounts.recommended).toBeGreaterThan(10);

    // Overwhelming Presence with inferred "utility" focus ranks utility/aura supports at top
    const presenceUtility = exploreCompatibleSupports(
      overwhelmingPresence,
      inferDefaultSkillFocus(overwhelmingPresence),
      allSupports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );
    expect(presenceUtility.categoryCounts.recommended).toBeGreaterThan(0);
    const topPresenceFamilies = presenceUtility.groupsByCategory.recommended
      .slice(0, 6)
      .map((group) => group.gemFamily);
    expect(
      topPresenceFamilies.some(
        (family) =>
          family === "Cannibalism" ||
          family === "Clarity" ||
          family === "Warm Blooded",
      ),
    ).toBe(true);
  });

  it("supports role-free skill discovery and optional boardCategory pre-filtering", () => {
    // Works with no role and no boardCategory (free picker)
    const freeArchetypes = getSkillArchetypeOptions(allSkills, {
      focusTags: wolfFocusTags,
    });
    expect(freeArchetypes[0]?.definition.id).toBe("shapeshift");
    expect(
      freeArchetypes.find((opt) => opt.definition.id === "all")?.skillCount,
    ).toBe(allSkills.length);

    // Optional boardCategory: "spirit" highlights spiritBuffs and scopes counts to spirit skills
    const spiritArchetypes = getSkillArchetypeOptions(allSkills, {
      boardCategory: "spirit",
    });
    expect(spiritArchetypes[0]?.definition.id).toBe("spiritBuffs");
    expect(spiritArchetypes[0]?.isHighlighted).toBe(true);
    const spiritAllCount = spiritArchetypes.find(
      (opt) => opt.definition.id === "all",
    )?.skillCount;
    expect(spiritAllCount).toBe(
      allSkills.filter((skill) => isSpiritBoardSkill(skill)).length,
    );

    // filterAndRankSkills with boardCategory: "spirit" and no role returns exclusively spirit skills
    const spiritResults = filterAndRankSkills(allSkills, {
      boardCategory: "spirit",
      focusTags: wolfFocusTags,
    });
    expect(spiritResults.length).toBe(spiritAllCount);
    expect(
      spiritResults.every((entry) => getSkillBoardCategory(entry.skill) === "spirit"),
    ).toBe(true);
    expect(
      spiritResults.some((entry) => entry.skill.name === "Herald of Ice"),
    ).toBe(true);
    expect(
      spiritResults.some((entry) => entry.skill.name === "Overwhelming Presence"),
    ).toBe(true);
    expect(spiritResults.some((entry) => entry.skill.name === "Pounce")).toBe(
      false,
    );

    // filterAndRankSkills with boardCategory: "active" and no role returns exclusively active skills
    const activeResults = filterAndRankSkills(allSkills, {
      boardCategory: "active",
      searchQuery: "pounce",
    });
    expect(activeResults.some((entry) => entry.skill.name === "Pounce")).toBe(
      true,
    );
    expect(
      activeResults.every((entry) => getSkillBoardCategory(entry.skill) === "active"),
    ).toBe(true);
  });
});
