import { describe, expect, it } from "vitest";
import { classifySkillMechanics, classifySupport } from "./auto-tagger.js";

describe("classifySkillMechanics", () => {
  it("extracts native SkillType consumes and produces flags", () => {
    const res = classifySkillMechanics({
      skillTypes: [
        "Attack",
        "Bear",
        "ConsumesRage",
        "Detonator",
        "EmpowersOtherSkill",
      ],
      description: "A fierce attack.",
      constantStats: [],
      stats: [],
    });

    expect(res.consumes).toContain("Rage");
    expect(res.produces).toEqual(
      expect.arrayContaining(["Detonate", "Empower"]),
    );
  });

  it("extracts Rage and Power Charge generation from description when SkillType omits them", () => {
    const maul = classifySkillMechanics({
      skillTypes: ["Bear", "Shapeshift"],
      description:
        "Shapeshift into a Bear and rake enemies with your claws, generating Rage on Hit.",
      constantStats: [],
      stats: [],
    });
    expect(maul.produces).toContain("Rage");

    const devour = classifySkillMechanics({
      skillTypes: ["GeneratesCharges", "Wyvern", "Shapeshift"],
      description:
        "Devour a Corpse to heal and grant a Power Charge for your Wyvern attacks.",
      constantStats: [],
      stats: [],
    });
    expect(devour.produces).toContain("PowerCharge");
  });
});

describe("classifySupport", () => {
  it("classifies positive damage/speed/AoE/utility effects and explicit drawbacks", () => {
    const heavySwing = classifySupport({
      manaMultiplier: 20,
      addSkillTypes: [],
      tags: ["melee"],
      description: "Supports Melee Attacks, increasing physical damage but slowing attacks.",
      constantStats: [
        { id: "support_melee_physical_damage_+%_final", value: 35 },
        { id: "support_melee_physical_damage_attack_speed_+%_final", value: -10 },
      ],
      stats: [],
    });

    expect(heavySwing.intents).toContain("damage");
    expect(heavySwing.effects.some((e) => e.kind === "moreDamage" && e.value === 35)).toBe(true);
    expect(heavySwing.drawbacks.some((d) => d.kind === "manaMultiplier" && d.value === 20)).toBe(true);
    expect(heavySwing.drawbacks.some((d) => d.kind === "lessSpeed" && d.value === -10)).toBe(true);
  });

  it("detects Clear/AoE, usage conditions, ailment restrictions, and resource consumption", () => {
    const bitingFrost = classifySupport({
      manaMultiplier: 20,
      addSkillTypes: ["HasUsageCondition"],
      tags: ["cold"],
      description: "Consumes Freeze on hit for more damage, cannot Freeze.",
      constantStats: [
        {
          id: "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
          value: 40,
        },
      ],
      stats: ["never_freeze"],
    });

    expect(bitingFrost.intents).toContain("damage");
    expect(bitingFrost.addsConsumes).toContain("Freeze");
    expect(bitingFrost.addsProduces).not.toContain("Freeze");
    expect(
      bitingFrost.drawbacks.some((d) => d.kind === "cannotInflictAilment"),
    ).toBe(true);
    expect(
      bitingFrost.drawbacks.some((d) => d.kind === "usageCondition"),
    ).toBe(true);
    expect(
      bitingFrost.drawbacks.some((d) => d.kind === "consumesResource"),
    ).toBe(true);
  });

  it("classifies clearAoe and utilityDefense supports accurately", () => {
    const aoe = classifySupport({
      manaMultiplier: 30,
      addSkillTypes: [],
      tags: ["area"],
      description: "Increases area of effect.",
      constantStats: [{ id: "base_skill_area_of_effect_+%", value: 35 }],
      stats: [],
    });
    expect(aoe.intents).toEqual(["clearAoe"]);
    expect(aoe.effects.some((e) => e.kind === "areaOfEffect" && e.value === 35)).toBe(true);

    const utility = classifySupport({
      manaMultiplier: -15,
      addSkillTypes: [],
      tags: [],
      description: "Reduces mana cost and improves cooldown recovery.",
      constantStats: [
        { id: "support_cooldown_reduction_cooldown_recovery_+%", value: 25 },
      ],
      stats: [],
    });
    expect(utility.intents).toEqual(["utilityDefense"]);
    expect(utility.effects.some((e) => e.kind === "manaEfficiency")).toBe(true);
    expect(utility.effects.some((e) => e.kind === "cooldownRecovery")).toBe(true);
  });

  it("falls back to description when a support has zero constantStats and stats", () => {
    const daze = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: [],
      description:
        "Supports Attacks that Hit, causing them to build up Daze based on a portion of Physical damage.",
      constantStats: [],
      stats: [],
    });

    expect(daze.intents).toContain("controlSynergy");
  });

  it("does not misclassify 'aftershock' as lightning Shock ailment", () => {
    const aftershock = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["slam"],
      description: "Supports Slams, giving a chance to create an Aftershock.",
      constantStats: [{ id: "slam_aftershock_chance_%", value: 25 }],
      stats: [],
    });

    expect(aftershock.intents).toEqual(["clearAoe"]);
    expect(aftershock.addsProduces).toEqual([]);
    expect(aftershock.effects.some((e) => e.kind === "ailmentBuildup")).toBe(
      false,
    );
  });

  it("classifies +X to Skill Gem Level as distinct gemLevel effect instead of moreDamage", () => {
    const mastery = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["fire"],
      description: "+1 to Level of Supported Fire Skills.",
      constantStats: [{ id: "supported_fire_skill_gem_level_+", value: 1 }],
      stats: [],
    });

    expect(mastery.intents).toContain("damage");
    expect(mastery.effects).toEqual([
      {
        kind: "gemLevel",
        value: 1,
        statId: "supported_fire_skill_gem_level_+",
        label: "+1 to Skill Gem Level",
      },
    ]);
    expect(mastery.effects.some((e) => e.kind === "moreDamage")).toBe(false);
  });

  it("formats scope-aware labels for elemental Attunement and conditional lessDamage drawbacks", () => {
    const coldAttunement = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["cold"],
      description:
        "Supports any Skill that Hits, causing it to Gain Cold damage but deal less Fire and Lightning damage.",
      constantStats: [
        { id: "non_skill_base_all_damage_%_to_gain_as_cold", value: 25 },
        { id: "support_fire_and_lightning_damage_+%_final", value: -50 },
      ],
      stats: [],
    });

    expect(coldAttunement.effects).toEqual([
      {
        kind: "addedDamage",
        value: 25,
        statId: "non_skill_base_all_damage_%_to_gain_as_cold",
        label: "+25% Gain as Cold Damage",
      },
    ]);
    expect(coldAttunement.drawbacks).toEqual([
      {
        kind: "lessDamage",
        value: -50,
        statId: "support_fire_and_lightning_damage_+%_final",
        label: "-50% less Fire & Lightning Damage",
      },
    ]);

    const searingFlame = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["fire"],
      description: "Stronger ignites, less hit damage.",
      constantStats: [
        { id: "support_stronger_ignites_hit_damage_+%_final", value: -20 },
      ],
      stats: [],
    });
    expect(searingFlame.drawbacks[0]?.label).toBe("-20% less Hit Damage");

    const chain = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["chaining"],
      description: "Chains, less hit damage after chaining.",
      constantStats: [
        { id: "support_chain_hit_damage_+%_final_after_chaining", value: -30 },
      ],
      stats: [],
    });
    expect(chain.drawbacks[0]?.label).toBe(
      "-30% less Hit Damage after Chaining",
    );
  });

  it("does not misclassify damage taken, crit chance, or stun multiplier penalties as lessDamage", () => {
    const meatShield = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["minion"],
      description: "Minions take less damage and deal less damage.",
      constantStats: [
        {
          id: "support_minion_defensive_stance_minion_damage_taken_+%_final",
          value: -35,
        },
        { id: "support_meat_shield_minion_damage_+%_final", value: -35 },
      ],
      stats: [],
    });

    expect(meatShield.intents).toContain("utilityDefense");
    expect(meatShield.effects).toContainEqual({
      kind: "defense",
      value: 35,
      statId: "support_minion_defensive_stance_minion_damage_taken_+%_final",
      label: "Minions take 35% less Damage",
    });
    expect(meatShield.drawbacks).toEqual([
      {
        kind: "lessDamage",
        value: -35,
        statId: "support_meat_shield_minion_damage_+%_final",
        label: "-35% less Minion Damage",
      },
    ]);

    const supercritical = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["critical"],
      description: "More crit damage bonus, less crit chance.",
      constantStats: [
        {
          id: "support_critical_damage_critical_strike_chance_+%_final",
          value: -20,
        },
      ],
      stats: [],
    });
    expect(supercritical.drawbacks).toEqual([
      {
        kind: "other",
        value: -20,
        statId: "support_critical_damage_critical_strike_chance_+%_final",
        label: "-20% less Critical Hit Chance",
      },
    ]);

    const overpoweringFury = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: [],
      description: "Added physical damage, less stun buildup.",
      constantStats: [
        { id: "support_fury_buff_grant_%_added_physical_damage", value: 25 },
        { id: "support_fury_hit_damage_stun_multiplier_+%_final", value: -50 },
      ],
      stats: [],
    });
    expect(overpoweringFury.effects).toEqual([
      {
        kind: "addedDamage",
        value: 25,
        statId: "support_fury_buff_grant_%_added_physical_damage",
        label: "+25% added Physical Damage",
      },
    ]);
    expect(overpoweringFury.drawbacks).toEqual([
      {
        kind: "other",
        value: -50,
        statId: "support_fury_hit_damage_stun_multiplier_+%_final",
        label: "-50% less Stun Buildup",
      },
    ]);
  });
});
