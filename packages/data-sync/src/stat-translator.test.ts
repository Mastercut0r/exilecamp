import { describe, expect, it } from "vitest";
import { parseSkillsLua } from "./lua-ast.js";
import {
  buildStatTranslationCatalog,
  expandStatLines,
  mapScopeToRepoePaths,
  stripPoeStatMarkup,
  translateSkillCoreEffects,
} from "./stat-translator.js";

const SAMPLE_HANDLERS = JSON.stringify({
  negate: { type: "int", multiplier: -1, divisor: null, addend: null, precision: null, fixed: null },
  divide_by_ten_1dp_if_required: { type: "int", multiplier: null, divisor: 10, addend: null, precision: 1, fixed: null },
  milliseconds_to_seconds: { type: "int", multiplier: null, divisor: 1000, addend: null, precision: null, fixed: null },
});

describe("stat-translator", () => {
  it("maps generic and nested statset scopes to RePoE EN/DE paths", () => {
    expect(mapScopeToRepoePaths("skill_stat_descriptions")).toEqual({
      en: "data/stat_translations/skill_stat_descriptions.json",
      de: "data/German/stat_translations/skill_stat_descriptions.json",
      isGeneric: true,
    });
    expect(mapScopeToRepoePaths("frost_bomb")).toEqual({
      en: "data/stat_translations/specific_skill_stat_descriptions/frost_bomb.json",
      de: "data/German/stat_translations/specific_skill_stat_descriptions/frost_bomb.json",
      isGeneric: false,
    });
    expect(mapScopeToRepoePaths("spark_statset_0")).toEqual({
      en: "data/stat_translations/specific_skill_stat_descriptions/spark/statset_0.json",
      de: "data/German/stat_translations/specific_skill_stat_descriptions/spark/statset_0.json",
      isGeneric: false,
    });
  });

  it("strips PoE 2 markup and zips multi-line @ stat tables cleanly", () => {
    expect(
      stripPoeStatMarkup(
        "<white>{[Conversion|Converts] 80% of [Physical|Physical] damage to [Cold]}",
      ),
    ).toBe("Converts 80% of Physical damage to Cold");

    expect(
      expandStatLines(
        "Initial Pulse [Exposure]\n[Exposure] per pulse@30%\n2%",
      ),
    ).toEqual(["Initial Pulse Exposure: 30%", "Exposure per pulse: 2%"]);

    expect(
      expandStatLines("While Dual Wielding, hits deal 30%\nless damage"),
    ).toEqual(["While Dual Wielding, hits deal 30% less damage"]);
  });

  it("translates Lunar Assault constant stats, Lv. 1-20 ranges, and 20% quality in EN and DE while hiding internal stats", () => {
    const skillLua = `
return function(skills, mod, flag, skill)
skills["LunarAssaultPlayer"] = {
  name = "Lunar Assault",
  description = "Shapeshift into a Werewolf.",
  qualityStats = {
    { "active_skill_base_physical_damage_%_to_gain_as_cold", 1, { } },
  },
  statSets = {
    [1] = {
      label = "Base",
      statDescriptionScope = "skill_stat_descriptions",
      constantStats = {
        { "active_skill_base_physical_damage_%_to_convert_to_cold", 80 },
        { "melee_conditional_step_distance", 12 },
      },
      stats = {
        "active_skill_hit_damage_freeze_multiplier_+%_final",
        "active_skill_chill_effect_+%_final",
        "is_area_damage",
      },
      levels = {
        [1] = { 240, 240, statInterpolation = { 1, 1 }, },
        [20] = { 506, 506, statInterpolation = { 1, 1 }, },
      },
    },
  },
}
end
`;
    const effects = parseSkillsLua(skillLua);
    const lunar = effects.get("LunarAssaultPlayer")!;
    expect(lunar.statSets).toHaveLength(1);
    expect(lunar.qualityStats).toEqual([
      {
        id: "active_skill_base_physical_damage_%_to_gain_as_cold",
        perQuality: 1,
        statSetIndices: [],
      },
    ]);

    const enSkillDesc = JSON.stringify([
      {
        ids: [
          "active_skill_base_physical_damage_%_to_convert_to_cold",
          "active_skill_display_suppress_physical_to_cold_damage_conversion",
        ],
        English: [
          {
            condition: [
              { min: 1, max: null, negated: null },
              { min: 0, max: 0, negated: null },
            ],
            format: ["#", "ignore"],
            index_handlers: [[], []],
            string: "[Conversion|Converts] {0}% of [Physical|Physical] damage to [Cold|Cold] damage",
          },
        ],
      },
      {
        ids: ["active_skill_hit_damage_freeze_multiplier_+%_final"],
        English: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "{0}% more [Freeze|Freeze] Buildup",
          },
        ],
      },
      {
        ids: ["active_skill_chill_effect_+%_final"],
        English: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "{0}% more [BuffMagnitude|Magnitude] of [Chill|Chill] inflicted",
          },
        ],
      },
      {
        ids: ["active_skill_base_physical_damage_%_to_gain_as_cold"],
        English: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "Gains {0}% of [Physical|Physical] damage as [Cold|Cold] damage",
          },
        ],
      },
    ]);

    const deSkillDesc = JSON.stringify([
      {
        ids: [
          "active_skill_base_physical_damage_%_to_convert_to_cold",
          "active_skill_display_suppress_physical_to_cold_damage_conversion",
        ],
        German: [
          {
            condition: [
              { min: 1, max: null, negated: null },
              { min: 0, max: 0, negated: null },
            ],
            format: ["#", "ignore"],
            index_handlers: [[], []],
            string: "Wandelt {0}% des physischen Schadens in Kälteschaden um",
          },
        ],
      },
      {
        ids: ["active_skill_hit_damage_freeze_multiplier_+%_final"],
        German: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "{0}% mehr Einfrierungsaufbau",
          },
        ],
      },
      {
        ids: ["active_skill_chill_effect_+%_final"],
        German: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "{0}% mehr Magnitude von verursachtem Unterkühlen",
          },
        ],
      },
      {
        ids: ["active_skill_base_physical_damage_%_to_gain_as_cold"],
        German: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "Verursacht {0}% des physischen Schadens als Kälteschaden",
          },
        ],
      },
    ]);

    const catalog = buildStatTranslationCatalog({
      handlersJson: SAMPLE_HANDLERS,
      scopeRawFiles: new Map([
        ["skill_stat_descriptions", { en: enSkillDesc, de: deSkillDesc }],
      ]),
    });

    const result = translateSkillCoreEffects({
      statSets: lunar.statSets,
      qualityStats: lunar.qualityStats,
      catalog,
    });

    expect(result.coreEffects).toEqual([
      {
        label: "Base",
        lines: [
          {
            en: "Converts 80% of Physical damage to Cold damage",
            de: "Wandelt 80% des physischen Schadens in Kälteschaden um",
          },
          {
            en: "240–506% more Freeze Buildup",
            de: "240–506% mehr Einfrierungsaufbau",
          },
          {
            en: "240–506% more Magnitude of Chill inflicted",
            de: "240–506% mehr Magnitude von verursachtem Unterkühlen",
          },
        ],
      },
    ]);
    expect(result.qualityEffects).toEqual([
      {
        en: "Gains 20% of Physical damage as Cold damage",
        de: "Verursacht 20% des physischen Schadens als Kälteschaden",
      },
    ]);
  });

  it("prefers quality-only ignore variants when translating a single quality stat of a multi-stat rule and deduplicates shared lines across phases", () => {
    const enScope = JSON.stringify([
      {
        ids: ["stat_a", "stat_b"],
        English: [
          {
            condition: [
              { min: null, max: null, negated: null },
              { min: null, max: null, negated: null },
            ],
            format: ["#", "#"],
            index_handlers: [[], []],
            string: "Base@{0}%\nCap@{1}%",
          },
          {
            condition: [
              { min: null, max: null, negated: null },
              { min: null, max: null, negated: null },
            ],
            format: ["ignore", "+#"],
            index_handlers: [[], []],
            string: "{1}% maximum cap",
          },
        ],
      },
      {
        ids: ["shared_flag"],
        English: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["ignore"],
            index_handlers: [[]],
            string: "Cannot Freeze",
          },
        ],
      },
      {
        ids: ["phase_bonus"],
        English: [
          {
            condition: [{ min: 1, max: null, negated: null }],
            format: ["#"],
            index_handlers: [[]],
            string: "{0}% more Attack Speed",
          },
        ],
      },
    ]);

    const catalog = buildStatTranslationCatalog({
      handlersJson: SAMPLE_HANDLERS,
      scopeRawFiles: new Map([["custom_skill", { en: enScope }]]),
    });

    const result = translateSkillCoreEffects({
      statSets: [
        {
          label: "First Hit",
          statDescriptionScope: "custom_skill",
          constantStats: [{ id: "shared_flag", value: 1 }],
          stats: [],
          level1Values: [],
          level20Values: [],
        },
        {
          label: "Second Hit",
          statDescriptionScope: "custom_skill",
          constantStats: [
            { id: "shared_flag", value: 1 },
            { id: "phase_bonus", value: 35 },
          ],
          stats: [],
          level1Values: [],
          level20Values: [],
        },
      ],
      qualityStats: [{ id: "stat_b", perQuality: 0.5, statSetIndices: [] }],
      catalog,
    });

    expect(result.coreEffects).toEqual([
      {
        label: "First Hit",
        lines: [{ en: "Cannot Freeze" }],
      },
      {
        label: "Second Hit",
        lines: [{ en: "35% more Attack Speed" }],
      },
    ]);
    expect(result.qualityEffects).toEqual([{ en: "+10% maximum cap" }]);
  });
});
