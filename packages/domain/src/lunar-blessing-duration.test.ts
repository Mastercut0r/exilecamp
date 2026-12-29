import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { SkillDefinition, SupportDefinition } from "./data-types.js";
import {
  buildLunarBlessingDurationModel,
  LUNAR_BLESSING_BASE_DURATION_STAT_ID,
  LUNAR_BLESSING_RAGE_DURATION_STAT_ID,
  PROLONGED_DURATION_STAGE_ONE_ID,
  PROLONGED_DURATION_STAGE_TWO_ID,
  PROLONGED_DURATION_STAT_ID,
} from "./lunar-blessing-duration.js";
import { exploreCompatibleSupports } from "./support-explorer.js";

const REPO_ROOT = resolve(import.meta.dirname, "..", "..", "..");
const SKILLS: readonly SkillDefinition[] = (
  JSON.parse(
    readFileSync(resolve(REPO_ROOT, "data/generated/skills.json"), "utf8"),
  ) as { skills: SkillDefinition[] }
).skills;
const SUPPORTS: readonly SupportDefinition[] = (
  JSON.parse(
    readFileSync(resolve(REPO_ROOT, "data/generated/supports.json"), "utf8"),
  ) as { supports: SupportDefinition[] }
).supports;

const SUPPORTS_BY_ID = new Map(SUPPORTS.map((support) => [support.id, support]));
const LUNAR_BLESSING = SKILLS.find((skill) => skill.id === "WolfLunarBlessing")!;
const FROST_BOMB = SKILLS.find((skill) => skill.id === "FrostBomb")!;
const PROLONGED_I = SUPPORTS_BY_ID.get(PROLONGED_DURATION_STAGE_ONE_ID)!;
const PROLONGED_II = SUPPORTS_BY_ID.get(PROLONGED_DURATION_STAGE_TWO_ID)!;

describe("buildLunarBlessingDurationModel (#200, #202)", () => {
  it("matches the exact reference table for Prolonged Duration I (+30%) and II (+35%) across 0, 15, 30, and 48 Rage", () => {
    const modelI = buildLunarBlessingDurationModel(
      LUNAR_BLESSING,
      PROLONGED_I,
      SUPPORTS_BY_ID,
    );
    expect(modelI).toBeDefined();
    expect(modelI!.baseDurationSeconds).toBe(5);
    expect(modelI!.bonusSecondsPerRage).toBeCloseTo(0.2, 10);
    expect(modelI!.gemBonusPercent).toBe(30);
    expect(modelI!.addedBaseSeconds).toBeCloseTo(1.5, 10);
    expect(modelI!.rows).toHaveLength(4);

    const expectedStageI = [
      { rage: 0, withoutGem: 5.0, withGem: 6.5, gainText: "30.0" },
      { rage: 15, withoutGem: 8.0, withGem: 9.5, gainText: "18.8" },
      { rage: 30, withoutGem: 11.0, withGem: 12.5, gainText: "13.6" },
      { rage: 48, withoutGem: 14.6, withGem: 16.1, gainText: "10.3" },
    ] as const;

    for (const [index, expected] of expectedStageI.entries()) {
      const row = modelI!.rows[index]!;
      expect(row.rage).toBe(expected.rage);
      expect(row.withoutGemSeconds).toBeCloseTo(expected.withoutGem, 10);
      expect(row.withGemSeconds).toBeCloseTo(expected.withGem, 10);
      expect(row.addedSeconds).toBeCloseTo(1.5, 10);
      expect(row.relativeGainPercent).toBeCloseTo(
        (1.5 / expected.withoutGem) * 100,
        10,
      );
      expect(row.relativeGainPercent.toFixed(1)).toBe(expected.gainText);
    }

    // Alternative full-scaling model at 48 Rage (kept in domain/docs, not shown in player UI)
    expect(modelI!.rows[3]!.ifRageAlsoScaledSeconds).toBeCloseTo(18.98, 10);
    expect(modelI!.stageComparison?.deltaSecondsVsOtherStage).toBeCloseTo(
      -0.25,
      10,
    );

    const modelII = buildLunarBlessingDurationModel(
      LUNAR_BLESSING,
      PROLONGED_II,
      SUPPORTS_BY_ID,
    );
    expect(modelII).toBeDefined();
    expect(modelII!.gemBonusPercent).toBe(35);
    expect(modelII!.addedBaseSeconds).toBeCloseTo(1.75, 10);
    expect(modelII!.rows).toHaveLength(4);

    const expectedStageII = [
      { rage: 0, withoutGem: 5.0, withGem: 6.75, gainText: "35.0" },
      { rage: 15, withoutGem: 8.0, withGem: 9.75, gainText: "21.9" },
      { rage: 30, withoutGem: 11.0, withGem: 12.75, gainText: "15.9" },
      { rage: 48, withoutGem: 14.6, withGem: 16.35, gainText: "12.0" },
    ] as const;

    for (const [index, expected] of expectedStageII.entries()) {
      const row = modelII!.rows[index]!;
      expect(row.rage).toBe(expected.rage);
      expect(row.withoutGemSeconds).toBeCloseTo(expected.withoutGem, 10);
      expect(row.withGemSeconds).toBeCloseTo(expected.withGem, 10);
      expect(row.addedSeconds).toBeCloseTo(1.75, 10);
      expect(row.relativeGainPercent).toBeCloseTo(
        (1.75 / expected.withoutGem) * 100,
        10,
      );
      expect(row.relativeGainPercent.toFixed(1)).toBe(expected.gainText);
    }

    // Explicitly separates gain vs free socket (+1.75 s) from gain vs Stage I (+0.25 s)
    expect(modelII!.addedBaseSeconds).toBeCloseTo(1.75, 10);
    expect(modelII!.stageComparison?.otherSupportId).toBe(
      PROLONGED_DURATION_STAGE_ONE_ID,
    );
    expect(modelII!.stageComparison?.otherGemBonusPercent).toBe(30);
    expect(modelII!.stageComparison?.deltaSecondsVsOtherStage).toBeCloseTo(
      0.25,
      10,
    );
  });

  it("does not rely on translated or English display names", () => {
    const renamedSkill: SkillDefinition = {
      ...LUNAR_BLESSING,
      name: "Renamed Skill",
      localizedName: { en: "Renamed Skill", de: "Umbenannt" },
    };
    const renamedSupport: SupportDefinition = {
      ...PROLONGED_II,
      name: "Renamed Support",
      localizedName: { en: "Renamed Support", de: "Umbenannter Support" },
    };

    const model = buildLunarBlessingDurationModel(
      renamedSkill,
      renamedSupport,
    );
    expect(model?.addedBaseSeconds).toBeCloseTo(1.75, 10);
  });

  it("returns undefined for other Duration skills like Frost Bomb", () => {
    expect(FROST_BOMB.skillTypes).toContain("Duration");
    expect(
      buildLunarBlessingDurationModel(FROST_BOMB, PROLONGED_I, SUPPORTS_BY_ID),
    ).toBeUndefined();
    expect(
      buildLunarBlessingDurationModel(FROST_BOMB, PROLONGED_II, SUPPORTS_BY_ID),
    ).toBeUndefined();
  });

  it("returns undefined when required stats are missing, invalid, or ambiguous", () => {
    const missingRageStat: SkillDefinition = {
      ...LUNAR_BLESSING,
      constantStats: LUNAR_BLESSING.constantStats.filter(
        (stat) => stat.id !== LUNAR_BLESSING_RAGE_DURATION_STAT_ID,
      ),
    };
    expect(
      buildLunarBlessingDurationModel(missingRageStat, PROLONGED_II),
    ).toBeUndefined();

    const missingBaseStat: SkillDefinition = {
      ...LUNAR_BLESSING,
      constantStats: LUNAR_BLESSING.constantStats.filter(
        (stat) => stat.id !== LUNAR_BLESSING_BASE_DURATION_STAT_ID,
      ),
    };
    expect(
      buildLunarBlessingDurationModel(missingBaseStat, PROLONGED_II),
    ).toBeUndefined();

    const duplicateBaseStat: SkillDefinition = {
      ...LUNAR_BLESSING,
      constantStats: [
        ...LUNAR_BLESSING.constantStats,
        { id: LUNAR_BLESSING_BASE_DURATION_STAT_ID, value: 6000 },
      ],
    };
    expect(
      buildLunarBlessingDurationModel(duplicateBaseStat, PROLONGED_II),
    ).toBeUndefined();

    const mismatchedEffectSupport: SupportDefinition = {
      ...PROLONGED_II,
      effects: [
        {
          kind: "duration",
          value: 40,
          statId: PROLONGED_DURATION_STAT_ID,
          label: "+40% Duration",
        },
      ],
    };
    expect(
      buildLunarBlessingDurationModel(LUNAR_BLESSING, mismatchedEffectSupport),
    ).toBeUndefined();

    const unknownSupportId: SupportDefinition = {
      ...PROLONGED_II,
      id: "OtherDurationSupport",
    };
    expect(
      buildLunarBlessingDurationModel(LUNAR_BLESSING, unknownSupportId),
    ).toBeUndefined();
  });

  it("attaches the model in exploreCompatibleSupports only for Lunar Blessing + Prolonged Duration I/II", () => {
    const lunarResult = exploreCompatibleSupports(
      LUNAR_BLESSING,
      "utility",
      SUPPORTS,
    );
    const prolongedGroup = lunarResult.groups.find(
      (group) => group.gemFamily === "Prolonged Duration",
    );
    expect(prolongedGroup).toBeDefined();

    const variantI = prolongedGroup!.variants.find(
      (variant) => variant.support.id === PROLONGED_DURATION_STAGE_ONE_ID,
    );
    const variantII = prolongedGroup!.variants.find(
      (variant) => variant.support.id === PROLONGED_DURATION_STAGE_TWO_ID,
    );
    expect(variantI?.lunarDurationModel?.gemBonusPercent).toBe(30);
    expect(variantII?.lunarDurationModel?.gemBonusPercent).toBe(35);

    const frostResult = exploreCompatibleSupports(FROST_BOMB, "setup", SUPPORTS);
    const frostProlongedGroup = frostResult.groups.find(
      (group) => group.gemFamily === "Prolonged Duration",
    );
    expect(frostProlongedGroup).toBeDefined();
    for (const variant of frostProlongedGroup!.variants) {
      expect(variant.lunarDurationModel).toBeUndefined();
    }
  });
});
