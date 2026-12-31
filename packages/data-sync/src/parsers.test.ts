import { describe, expect, it } from "vitest";
import {
  parseGemsLua,
  parseGlobalSkillTypes,
  parseSkillsLua,
} from "./lua-ast.js";
import { parseRepoeGemIcons, resolveGemIconPath } from "./parse-repoe-icons.js";
import {
  collectRequiredPassiveIconPaths,
  parsePob2TreeJson,
  type RawPob2TreeJson,
} from "./parse-tree.js";
import { buildSkillsAndSupportsDatasets } from "./sync.js";

const SAMPLE_META = {
  schemaVersion: 1 as const,
  sourceRepo: "test/repo",
  sourceRef: "dev",
  treeVersion: "1_0",
};

describe("PoB2 Lua parsers", () => {
  it("extracts sorted SkillType names including 1.0 aliases from Global.lua", () => {
    const src = `
SkillType = {
  Attack = 1,
  Slam = 93,
  Shapeshift = 157,
  ConsumesRage = 224,
  Hit = 7,
  NOT = 75,
  AND = 74,
}
`;
    expect(parseGlobalSkillTypes(src)).toEqual([
      "AND",
      "Attack",
      "ConsumesRage",
      "Hit",
      "NOT",
      "Shapeshift",
      "Slam",
    ]);
  });

  it("parses Gems.lua and applies Lua last-key-wins semantics on duplicate Metadata keys", () => {
    const src = `
return {
  ["Metadata/Items/Gems/SkillGemMoltenCrash"] = {
    name = "Molten Crash",
    variantId = "MoltenCrash",
    grantedEffectId = "MoltenCrashPlayer",
    tags = {
      grants_active_skill = true,
      attack = true,
      shapeshift = true,
      bear = true,
      slam = true,
      fire = true,
    },
    gemType = "Attack",
    tagString = "Shapeshift, Bear, Slam, Fire",
    weaponRequirements = "Talisman",
    reqStr = 0,
    reqDex = 0,
    reqInt = 0,
    Tier = 0,
  },
  ["Metadata/Items/Gems/SkillGemDuplicate"] = {
    name = "Old Entry",
    variantId = "DupSupport",
    grantedEffectId = "SupportDup",
    tags = { support = true },
    Tier = 1,
  },
  ["Metadata/Items/Gems/SkillGemDuplicate"] = {
    name = "New Entry",
    variantId = "DupSupport",
    grantedEffectId = "SupportDup",
    tags = { support = true, fire = true },
    gemFamily = "Dup Family",
    Tier = 2,
  },
}
`;
    const gems = parseGemsLua(src);
    expect(gems).toHaveLength(2);

    const molten = gems.find((g) => g.variantId === "MoltenCrash");
    expect(molten).toBeDefined();
    expect(molten?.isActive).toBe(true);
    expect(molten?.weaponRequirements).toEqual(["Talisman"]);
    expect(molten?.tags).toEqual(["attack", "bear", "fire", "shapeshift", "slam"]);

    const dup = gems.find((g) => g.variantId === "DupSupport");
    expect(dup?.name).toBe("New Entry");
    expect(dup?.tier).toBe(2);
    expect(dup?.gemFamily).toBe("Dup Family");
  });

  it("preserves exact RPN order for requireSkillTypes and excludeSkillTypes in Skills Lua", () => {
    const src = `
return function(skills, mod, flag, skill)
skills["SupportAncestralCallPlayer"] = {
  name = "Ancestral Call I",
  description = "Supports Strikes.",
  support = true,
  isLineage = false,
  requireSkillTypes = { SkillType.Strike, SkillType.SpecialAncestralBoost, },
  addSkillTypes = { SkillType.HasUsageCondition, },
  excludeSkillTypes = { SkillType.UsedByProxy, SkillType.HasUsageCondition, SkillType.IsTempestBell, SkillType.NOT, SkillType.AND, },
  gemFamily = { "BoostedStrike", },
  ignoreMinionTypes = true,
  levels = {
    [1] = { levelRequirement = 0, manaMultiplier = 20, },
  },
  statSets = {
    [1] = {
      constantStats = {
        { "support_attack_speed_+%_final", -15 },
      },
      stats = {
        "support_ancestral_call_strike_is_ancestral_boosted",
      },
      baseMods = {
        mod("Speed", "MORE", -15),
      },
    },
  },
}
end
`;
    const parsed = parseSkillsLua(src);
    const effect = parsed.get("SupportAncestralCallPlayer");
    expect(effect).toBeDefined();
    expect(effect?.requireSkillTypes).toEqual(["Strike", "SpecialAncestralBoost"]);
    expect(effect?.excludeSkillTypes).toEqual([
      "UsedByProxy",
      "HasUsageCondition",
      "IsTempestBell",
      "NOT",
      "AND",
    ]);
    expect(effect?.addSkillTypes).toEqual(["HasUsageCondition"]);
    expect(effect?.manaMultiplier).toBe(20);
    expect(effect?.constantStats).toEqual([
      { id: "support_attack_speed_+%_final", value: -15 },
    ]);
    expect(effect?.stats).toEqual([
      "support_ancestral_call_strike_is_ancestral_boosted",
    ]);
  });

  it("produces byte-for-byte deterministic skills and supports datasets", () => {
    const gems = parseGemsLua(`
return {
  ["Metadata/Items/Gems/B"] = {
    name = "B Skill",
    variantId = "BSkill",
    grantedEffectId = "BSkillPlayer",
    tags = { grants_active_skill = true },
    Tier = 1,
  },
  ["Metadata/Items/Gems/A"] = {
    name = "A Skill",
    variantId = "ASkill",
    grantedEffectId = "ASkillPlayer",
    tags = { grants_active_skill = true },
    Tier = 1,
  },
}
`);
    const effects = parseSkillsLua(`
return function(skills)
  skills["ASkillPlayer"] = { name = "A Skill", skillTypes = { [SkillType.Cold] = true, [SkillType.Area] = true } }
  skills["BSkillPlayer"] = { name = "B Skill", skillTypes = { [SkillType.Fire] = true } }
end
`);

    const run1 = buildSkillsAndSupportsDatasets({
      meta: SAMPLE_META,
      skillTypes: ["Area", "Cold", "Fire"],
      gems,
      effectsById: effects,
    });
    const run2 = buildSkillsAndSupportsDatasets({
      meta: SAMPLE_META,
      skillTypes: ["Area", "Cold", "Fire"],
      gems: [...gems].reverse(),
      effectsById: effects,
    });

    expect(JSON.stringify(run1)).toBe(JSON.stringify(run2));
    expect(run1.skillsDataset.skills.map((s) => s.id)).toEqual(["ASkill", "BSkill"]);
  });
});

describe("parsePob2TreeJson", () => {
  it("uses 1-based group indexing, strips decorative edges, parses unlock/classVariants, and cleans newline artifacts", () => {
    const rawTree = JSON.stringify({
      classes: [{ name: "Druid", ascendancies: [{ name: "Shaman" }, { name: "Oracle" }] }],
      groups: [
        { x: 100, y: 200 },
        { x: 999, y: 999 },
      ],
      constants: {
        orbitRadii: [0, 82],
        skillsPerOrbit: [1, 12],
        orbitAnglesByOrbit: [[0], [0, Math.PI / 2]],
      },
      min_x: -100,
      max_x: 100,
      min_y: -200,
      max_y: 200,
      nodes: {
        "61525": {
          skill: 61525,
          name: "TEMPLAR",
          classesStart: ["Templar", "Druid"],
          group: 1,
          orbit: 0,
          orbitIndex: 0,
          connections: [
            { id: 1001, orbit: 0 },
            { id: 1003, orbit: 0 },
          ],
          stats: [],
        },
        "1001": {
          skill: 1001,
          name: "Connected Notable",
          isNotable: true,
          isSwitchable: true,
          group: 1,
          orbit: 1,
          orbitIndex: 1,
          connections: [{ id: 1004, orbit: 0 }],
          stats: [
            "20% increased Shapeshift Damage",
            "nSkills used by Overgrown Totems have:",
            "nearby enemies take increased damage",
            "never deal Critical Hits",
          ],
          options: {
            Druid: {
              name: "Natural Essence",
              stats: ["16% increased Armour", "nSkills gain bonus"],
            },
          },
        },
        "1002": {
          skill: 1002,
          name: "Anoint Only Notable",
          isNotable: true,
          group: 1,
          orbit: 0,
          orbitIndex: 0,
          connections: [],
          recipe: ["Paranoia", "Greed", "Isolation"],
          stats: ["12% faster Ailments"],
        },
        "1003": {
          skill: 1003,
          name: "Lightning Mastery",
          isOnlyImage: true,
          group: 1,
          orbit: 0,
          orbitIndex: 0,
          connections: [{ id: 1004, orbit: 0 }],
          stats: [],
        },
        "1004": {
          skill: 1004,
          name: "Hidden Forms",
          isNotable: true,
          group: 1,
          orbit: 0,
          orbitIndex: 0,
          connections: [],
          unlockConstraint: {
            ascendancy: "Oracle",
            nodes: [5571, 1001],
          },
          stats: ["30% increased Shapeshift Damage"],
        },
        "1005": {
          skill: 1005,
          name: "Quest Choice",
          isSwitchable: false,
          group: 1,
          orbit: 0,
          orbitIndex: 0,
          connections: [],
          options: [{ name: "Option A", stats: ["+5 to Dexterity"] }],
          stats: [],
        },
      },
    });

    const parsed = parsePob2TreeJson(rawTree, SAMPLE_META);
    expect(parsed.classes).toEqual([
      { name: "Druid", startNodeId: 61525, ascendancies: ["Oracle", "Shaman"] },
    ]);

    const startNode = parsed.nodes.find((n) => n.id === 61525);
    const connected = parsed.nodes.find((n) => n.id === 1001);
    const anointOnly = parsed.nodes.find((n) => n.id === 1002);
    const decorative = parsed.nodes.find((n) => n.id === 1003);
    const unlocked = parsed.nodes.find((n) => n.id === 1004);
    const questChoice = parsed.nodes.find((n) => n.id === 1005);

    // Decorative node 1003 must have no neighbors and must not appear in 61525 or 1004
    expect(startNode?.neighbors).toEqual([1001]);
    expect(decorative?.decorative).toBe(true);
    expect(decorative?.neighbors).toEqual([]);
    expect(unlocked?.neighbors).toEqual([1001]);

    // 1-based group index: group 1 -> groups[0] (100, 200), NOT groups[1] (999, 999)
    expect(startNode?.x).toBe(100);
    expect(startNode?.y).toBe(200);
    expect(connected?.x).toBe(182);
    expect(connected?.y).toBe(200);
    expect(connected?.neighbors).toEqual([1004, 61525]);
    expect(connected?.anointOnly).toBeUndefined();

    // Stray newline prefix `nSkills` cleaned, while regular `n`-words stay intact
    expect(connected?.stats).toEqual([
      "20% increased Shapeshift Damage",
      "Skills used by Overgrown Totems have:",
      "nearby enemies take increased damage",
      "never deal Critical Hits",
    ]);

    // Class variants parsed and cleaned; array options ignored
    expect(connected?.classVariants).toEqual({
      Druid: {
        name: "Natural Essence",
        stats: ["16% increased Armour", "Skills gain bonus"],
      },
    });
    expect(questChoice?.classVariants).toBeUndefined();

    // Unlock constraint parsed with sorted nodeIds
    expect(unlocked?.unlock).toEqual({
      ascendancyName: "Oracle",
      nodeIds: [1001, 5571],
    });

    expect(anointOnly?.neighbors).toEqual([]);
    expect(anointOnly?.anointOnly).toBe(true);
    expect(anointOnly?.recipe).toEqual(["Paranoia", "Greed", "Isolation"]);
    expect(questChoice?.choices).toBeUndefined();
  });

  describe("ascendancy nodes (#318)", () => {
    const parseAscendancy = (nodes: readonly Record<string, unknown>[]) => {
      const raw = {
        classes: [],
        groups: [],
        constants: { orbitRadii: [0], skillsPerOrbit: [1] },
        min_x: 0,
        max_x: 0,
        min_y: 0,
        max_y: 0,
        nodes: Object.fromEntries(
          nodes.map((node) => [String(node.skill), { ascendancyName: "Lich", ...node }]),
        ),
      };
      const icons = new Map(
        [...collectRequiredPassiveIconPaths(raw as unknown as RawPob2TreeJson)].map(
          (icon) => [icon, `${icon}.png`],
        ),
      );
      const parsed = parsePob2TreeJson(JSON.stringify(raw), SAMPLE_META, icons);
      return new Map(parsed.nodes.map((node) => [node.id, node]));
    };

    it("marks notables and keeps their kind", () => {
      const nodes = parseAscendancy([
        { skill: 1, name: "Notable", isNotable: true, icon: "a" },
        { skill: 2, name: "Small", icon: "b" },
      ]);
      expect(nodes.get(1)).toMatchObject({
        kind: "ascendancy",
        ascendancyNotable: true,
        iconFile: "a.png",
      });
      expect(nodes.get(2)?.kind).toBe("ascendancy");
      expect(nodes.get(2)?.ascendancyNotable).toBeUndefined();
      expect(nodes.get(2)?.iconFile).toBeUndefined();
    });

    it("reads options from the array and from connected nodes, apart from class variants", () => {
      const nodes = parseAscendancy([
        {
          skill: 1,
          name: "Array",
          isNotable: true,
          options: [
            { effectId: 90, name: "First", stats: ["x\\ny"], icon: "a" },
            { effectId: 80, name: "Second" },
          ],
        },
        { skill: 2, name: "Nodes", isNotable: true, isMultipleChoice: true, connections: [{ id: 3 }] },
        { skill: 3, name: "Own", isMultipleChoiceOption: true, stats: ["z"], icon: "b", connections: [{ id: 4 }] },
        { skill: 4, name: "Behind" },
        {
          skill: 5,
          name: "Variant",
          isSwitchable: true,
          options: { "Abyssal Lich": { name: "Other", stats: ["v"] } },
        },
      ]);
      expect(nodes.get(1)?.choices).toEqual([
        { id: 90, name: "First", stats: ["x", "y"], iconFile: "a.png" },
        { id: 80, name: "Second", stats: [] },
      ]);
      expect(nodes.get(1)?.classVariants).toBeUndefined();
      expect(nodes.get(2)?.choices).toEqual([
        { id: 3, ownNode: true, name: "Own", stats: ["z"], iconFile: "b.png" },
      ]);
      expect(nodes.get(3)?.choices).toBeUndefined();
      expect(nodes.get(3)?.iconFile).toBe("b.png");
      expect(nodes.get(5)?.choices).toBeUndefined();
      expect(nodes.get(5)?.classVariants).toEqual({
        "Abyssal Lich": { name: "Other", stats: ["v"] },
      });
    });

    it("keeps what decides about costs and access (#320)", () => {
      const nodes = parseAscendancy([
        { skill: 1, isFreeAllocate: true, isOnlyWeaponSet: true },
        { skill: 2, variantRequirement: { nodeId: 1, effectId: 90 } },
        { skill: 3, variantRequirement: { nodeId: 1 } },
        { skill: 4, ascendancyName: undefined, isFreeAllocate: true },
      ]);
      expect(nodes.get(1)).toMatchObject({ freeAllocate: true, onePerWeaponSet: true });
      expect(nodes.get(2)?.freeAllocate).toBeUndefined();
      expect(nodes.get(2)?.onePerWeaponSet).toBeUndefined();
      expect(nodes.get(2)?.choiceRequirement).toEqual({ nodeId: 1, choiceId: 90 });
      expect(nodes.get(3)?.choiceRequirement).toEqual({ nodeId: 1 });
      expect(nodes.get(4)?.freeAllocate).toBeUndefined();
    });

    it("fails if an option has no ID", () => {
      expect(() =>
        parseAscendancy([{ skill: 1, options: [{ name: "First" }] }]),
      ).toThrow(/effectId/);
    });
  });
});

describe("parseRepoeGemIcons", () => {
  it("normalizes .dds to .webp, falls back to base_items for placeholder '4k/', and prefers exact gemId / primary grants_skills", () => {
    const skillGemsRaw = JSON.stringify({
      "Metadata/Items/Gem/SkillGemWolfShred": {
        base_item: {
          id: "Metadata/Items/Gem/SkillGemWolfShred",
          release_state: "released",
        },
        grants_skills: ["WolfShredPlayer", "IceFragmentsPlayer"],
        icon_dds_file: "Art/2DArt/SkillIcons/4k/DruidFrozenClaws.dds",
      },
      "Metadata/Items/Gem/SkillGemIceFragments": {
        base_item: {
          id: "Metadata/Items/Gem/SkillGemIceFragments",
          release_state: "released",
        },
        grants_skills: ["IceFragmentsPlayer"],
        icon_dds_file: "Art/2DArt/SkillIcons/4k/IceFragmentsSkillIcon.dds",
      },
      "Metadata/Items/Gem/SupportGemArbitersReach": {
        base_item: {
          id: "Metadata/Items/Gem/SupportGemArbitersReach",
          release_state: "released",
        },
        grants_skills: ["ArbitersReachWardPlayer"],
        icon_dds_file: "4k/",
      },
    });

    const baseItemsRaw = JSON.stringify({
      "Metadata/Items/Gem/SupportGemArbitersReach": {
        visual_identity: {
          dds_file: "Art/2DItems/Gems/New/NewSupport/Lineage/MothersWard.dds",
        },
      },
    });

    const lookup = parseRepoeGemIcons(skillGemsRaw, baseItemsRaw);

    // Exact gemId match for WolfShred
    expect(
      resolveGemIconPath(lookup, {
        gemId: "Metadata/Items/Gem/SkillGemWolfShred",
        grantedEffectId: "WolfShredPlayer",
      }),
    ).toBe("Art/2DArt/SkillIcons/4k/DruidFrozenClaws.webp");

    // Primary grants_skills[0] match wins over secondary grants_skills[1] even when gemId differs
    expect(
      resolveGemIconPath(lookup, {
        gemId: "Metadata/Items/Gems/OtherId",
        grantedEffectId: "IceFragmentsPlayer",
      }),
    ).toBe("Art/2DArt/SkillIcons/4k/IceFragmentsSkillIcon.webp");

    // Placeholder "4k/" falls back to base_items visual_identity.dds_file
    expect(
      resolveGemIconPath(lookup, {
        gemId: "Metadata/Items/Gems/PoB2Id",
        grantedEffectId: "ArbitersReachWardPlayer",
      }),
    ).toBe("Art/2DItems/Gems/New/NewSupport/Lineage/MothersWard.webp");

    expect(
      resolveGemIconPath(lookup, {
        gemId: "Metadata/Items/Gems/Unknown",
        grantedEffectId: "UnknownEffect",
      }),
    ).toBeUndefined();
  });
});
