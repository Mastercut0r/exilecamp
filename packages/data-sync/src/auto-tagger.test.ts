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

  it("tags what causes Electrocution, not what merely supports it (#278)", () => {
    const tag = (description: string, stats: string[] = []) =>
      classifySkillMechanics({ skillTypes: [], description, constantStats: [], stats })
        .produces;
    for (const produces of [
      tag("", ["base_lightning_damage_can_electrocute"]),
      tag("Hitting an enemy will attach an Electrocuting Rod to them."),
      tag("exploding to deal Attack damage and apply Electrocution buildup."),
    ]) {
      expect(produces).toContain("Electrocute");
    }
    for (const description of [
      "Mark a target, making them more susceptible to being Electrocuted.",
      "While in the Storm you and Allies cause more Electrocute buildup.",
      "Consumes Shock from enemies it Hits, but not Electrocution.",
      "Hitting enemies that are Primed for Stun, Electrocution, or Freeze",
    ]) {
      expect(tag(description), description).not.toContain("Electrocute");
    }
  });

  it("does not take a skill for the source of an effect that it only asks for (#372)", () => {
    const tag = (description: string) =>
      classifySkillMechanics({ skillTypes: [], description, constantStats: [], stats: [] });
    expect(tag("Gain a Frenzy Charge when you Freeze, Electrocute or Pin an enemy.")).toEqual({
      produces: ["FrenzyCharge"],
      consumes: ["Electrocute", "Freeze", "Pin"],
    });
    expect(tag("Hitting enemies that are Primed for Stun, Electrocution, or Freeze")).toEqual({
      produces: [],
      consumes: ["Electrocute", "Freeze", "Stun"],
    });
    expect(tag("Build Glory by applying Shock.")).toEqual({ produces: [], consumes: ["Shock"] });
    for (const description of [
      "moving towards it, removing Freeze and Pin from that Minion if affected",
      "Trigger Halt the Flow, freezing time for enemies around you.",
      "Parrying causes you to accumulate Heavy Stun buildup.",
      "Blocking too much damage may Heavy Stun you.",
    ]) {
      expect(tag(description), description).toEqual({ produces: [], consumes: [] });
    }
  });

  it("keeps the source of an effect that the text asks for as well (#372)", () => {
    const tag = (description: string) =>
      classifySkillMechanics({ skillTypes: [], description, constantStats: [], stats: [] });
    expect(tag("immediately Freezing enemies which are Primed for Freeze.")).toEqual({
      produces: ["Freeze"],
      consumes: [],
    });
    expect(tag("ice latches onto enemies you Ignite, rapidly Freezing them")).toEqual({
      produces: ["Freeze"],
      consumes: ["Ignite"],
    });
    expect(
      tag("damaging and Stunning enemies. Blocking too much damage may Heavy Stun you.").produces,
    ).toEqual(["Stun"]);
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

  it("extracts Mark activation, Frozen-enemy reactions, and Warcry cooldown-bypass Endurance Charge signals", () => {
    const crossSlash = classifySkillMechanics({
      skillTypes: ["Attack", "Hit", "Melee", "Shapeshift", "Wolf"],
      description:
        "Shapeshift into a Werewolf and leap backwards. Hitting a Marked enemy with both gouges will Activate the Mark and cause an additional shockwave.",
      constantStats: [],
      stats: ["is_area_damage"],
    });
    expect(crossSlash.consumes).toContain("Mark");
    expect(crossSlash.produces).not.toContain("Mark");

    // Actual Mark skills produce Mark and must NOT falsely consume Mark
    const freezingMark = classifySkillMechanics({
      skillTypes: ["Mark", "Cold", "Duration"],
      description:
        "Mark a target, making them more susceptible to being Frozen. When the Marked target is Frozen, the Mark Activates and Consumes the Mark.",
      constantStats: [],
      stats: [],
    });
    expect(freezingMark.produces).toContain("Mark");
    expect(freezingMark.consumes).not.toContain("Mark");

    const shred = classifySkillMechanics({
      skillTypes: ["Attack", "Hit", "Melee", "Shapeshift", "Wolf"],
      description:
        "Shapeshift into a Werewolf and lash out with a flurry of claw swipes. Attacking a Frozen enemy will Trigger Ice Fragments.",
      constantStats: [],
      stats: [
        "frozen_claws_hits_trigger_ballistic_ice_chunks_vs_frozen_enemies",
        "never_freeze",
      ],
    });
    expect(shred.consumes).toContain("Freeze");
    expect(shred.produces).not.toContain("Freeze");

    const ferociousRoar = classifySkillMechanics({
      skillTypes: ["Area", "Bear", "Cooldown", "EmpowersOtherSkill", "Warcry"],
      description:
        "Shapeshift into a Bear and roar in defiance, immediately gaining Rage. This Skill's cooldown can be bypassed by expending an Endurance Charge.",
      constantStats: [],
      stats: [],
    });
    expect(ferociousRoar.consumes).toContain("EnduranceCharge");

    // Must NOT false-positive when "expend" refers to a different resource before "grant ... Endurance Charge"
    const magmaBarrier = classifySkillMechanics({
      skillTypes: ["Buff"],
      description:
        "When fully imbued, your next Block will expend the lava to Trigger Magma Spray and grant you an Endurance Charge.",
      constantStats: [],
      stats: [],
    });
    expect(magmaBarrier.produces).toContain("EnduranceCharge");
    expect(magmaBarrier.consumes).not.toContain("EnduranceCharge");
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

  it("names the maximum in the label if only the maximum damage rises", () => {
    const heft = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["physical"],
      description: "",
      constantStats: [{ id: "support_heft_maximum_physical_damage_+%_final", value: 30 }],
      stats: [],
    });
    expect(heft.effects).toMatchObject([
      { kind: "moreDamage", value: 30, label: "+30% more Maximum Physical Damage" },
    ]);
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

  it("does not misclassify trigger conditions or pure duration/scaling stats as addsProduces (#71)", () => {
    const coldExposure = classifySupport({
      manaMultiplier: 20,
      addSkillTypes: [],
      tags: ["cold", "duration"],
      description:
        "Supports any Skill that Hits, causing it to inflict Exposure when it inflicts Freeze.",
      constantStats: [
        { id: "support_apply_exposure_for_X_ms_on_freeze", value: 8000 },
      ],
      stats: [],
    });
    expect(coldExposure.addsProduces).toEqual(["Exposure"]);
    expect(coldExposure.triggerMechanics).toEqual(["Freeze"]);

    const enduringImpact = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: ["GeneratesCharges"],
      tags: [],
      description:
        "Supports any Skill that Hits, giving it a chance to grant an Endurance Charge when causing a Heavy Stun.",
      constantStats: [
        {
          id: "surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun",
          value: 10,
        },
      ],
      stats: [],
    });
    expect(enduringImpact.addsProduces).toEqual(["EnduranceCharge"]);
    expect(enduringImpact.triggerMechanics).toEqual(["Stun"]);
    expect(enduringImpact.effects.some((e) => e.kind === "stunBuildup")).toBe(
      false,
    );

    const armourBreakTier0 = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: ["GeneratesCharges"],
      tags: ["physical"],
      description:
        "Supports Skills that Hit, causing the Skill to have a chance based on the target's Power to grant an Endurance Charge when Fully Breaking target Armour.",
      constantStats: [
        {
          id: "surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break",
          value: 10,
        },
      ],
      stats: [],
    });
    expect(armourBreakTier0.addsProduces).toEqual(["EnduranceCharge"]);
    expect(armourBreakTier0.triggerMechanics).toEqual(["ArmourBreak"]);

    const armourBreakTier2 = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: ["GeneratesCharges"],
      tags: ["physical"],
      description:
        "Supports Skills that Hit, causing those Hits to Break Armour based on a portion of Physical damage dealt. On Fully Breaking Armour with Supported Skills, you have a chance to gain an Endurance Charge.",
      constantStats: [
        {
          id: "surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break",
          value: 10,
        },
      ],
      stats: [],
    });
    expect(armourBreakTier2.addsProduces).toEqual([
      "ArmourBreak",
      "EnduranceCharge",
    ]);
    expect(armourBreakTier2.triggerMechanics).toEqual(["ArmourBreak"]);

    const deepFreeze = classifySupport({
      manaMultiplier: 20,
      addSkillTypes: [],
      tags: ["cold"],
      description:
        "Supports any Skill that Hits, causing Freeze it inflicts to last longer.",
      constantStats: [{ id: "freeze_duration_+%", value: 50 }],
      stats: [],
    });
    expect(deepFreeze.addsProduces).toEqual([]);
    expect(deepFreeze.intents).toEqual(["controlSynergy", "utilityDefense"]);

    const abidingHex = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["curse"],
      description:
        "Supported Skills will consume a Power Charge on use, gaining significant Curse duration.",
      constantStats: [
        {
          id: "support_consume_power_charge_to_gain_curse_duration_+%_final",
          value: 80,
        },
      ],
      stats: [],
    });
    expect(abidingHex.addsProduces).toEqual([]);
    expect(abidingHex.addsConsumes).toEqual(["PowerCharge"]);

    const enragedWarcry = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: ["warcry"],
      description:
        "Supports Warcries, causing them to spend Rage to bypass their Cooldown.",
      constantStats: [
        {
          id: "warcry_bypass_cooldown_spending_X_rage_instead_of_endurance_charge",
          value: 20,
        },
      ],
      stats: [],
    });
    expect(enragedWarcry.addsProduces).toEqual([]);
    expect(enragedWarcry.addsConsumes).toEqual(["Rage"]);

    const steadfast = classifySupport({
      manaMultiplier: 0,
      addSkillTypes: [],
      tags: [],
      description:
        "Supports Channelling Skills, granting you higher Stun Threshold while Channelling.",
      constantStats: [
        {
          id: "support_steadfast_stun_threshold_+%_final_while_channelling",
          value: 50,
        },
      ],
      stats: [],
    });
    expect(steadfast.addsProduces).toEqual([]);
    expect(steadfast.intents).toEqual(["utilityDefense"]);
    expect(steadfast.effects.some((e) => e.kind === "defense")).toBe(true);
  });
});

describe("stat operands and units", () => {
  function tag(id: string, value: number) {
    return classifySupport({
      manaMultiplier: 0, addSkillTypes: [], tags: [], description: "",
      constantStats: [{ id, value }], stats: [],
    });
  }

  it.each([
    ["support_hypothermia_hit_damage_freeze_multiplier_+%_final", "ailmentBuildup", "+50% more Freeze Buildup"],
    ["support_overpower_hit_damage_stun_multiplier_+%_final", "stunBuildup", "+50% more Stun Buildup"],
    ["support_ruthless_big_hit_stun_damage_+%_final", "stunBuildup", "+50% more Stun Buildup"],
    ["support_lockdown_distance_based_pin_damage_+%_final", "ailmentBuildup", "+50% more Pin Buildup"],
  ])("separates %s from damage and production", (id, kind, label) => {
    expect(tag(id, 50)).toMatchObject({
      intents: ["controlSynergy"], effects: [{ kind, value: 50, label }],
      addsProduces: [], drawbacks: [],
    });
  });

  it.each([
    ["support_unseen_critical_damage_multiplier_+%_final_vs_blinded_enemies", "crit"],
    ["support_acrimony_damage_over_time_+%_final", "damageOverTime"],
    ["jagged_ground_enemy_damage_taken_+%", "enemyDamageTaken"],
    ["base_penetrate_elemental_resistances_%", "penetration"],
    ["support_cooldown_reduction_cooldown_recovery_+%", "cooldownRecovery"],
    ["support_additional_accurary_rating_+%_final", "accuracy"],
    ["freeze_duration_+%", "duration"],
    ["freezefork_minimum_added_cold_damage_if_forked_from_frozen_enemy", "addedDamage"],
    ["spell_skill_%_chance_to_fire_8_additional_projectiles_in_nova", "projectileModifier"],
    ["base_chance_to_pierce_%", "projectileModifier"],
    ["projectile_chance_to_chain_1_extra_time_from_terrain_%", "projectileModifier"],
    ["support_executioner_damage_vs_enemies_on_low_life_+%_final", "moreDamage"],
  ])("assigns one effect to %s", (id, kind) => {
    expect(tag(id, 20).effects.map((e) => e.kind)).toEqual([kind]);
  });

  it.each([
    ["remnant_effect_+%", "remnantEffect"],
    ["chance_%_to_create_additional_remnant", "additionalRemnants"],
    ["remnant_pickup_range_+%", "remnantPickupRange"],
  ])("reads %s as an effect on Remnants, not as control", (id, kind) => {
    expect(tag(id, 25)).toMatchObject({
      intents: ["utilityDefense"], effects: [{ kind, value: 25 }], drawbacks: [],
    });
  });

  it("reads the buff of Khatal's Rejuvenation as no control and without a value (#309)", () => {
    const statId = "support_lineage_remnants_grant_cdr_buff_on_collection";
    const result = classifySupport({
      manaMultiplier: 20,
      addSkillTypes: [],
      description:
        "Supports Skills that generate Remnants. Picking up Remnants from Supported Skills grants Khatal's Rejuvenation.",
      tags: ["lineage", "remnant"],
      constantStats: [],
      stats: [statId],
    });
    expect(result.intents).toEqual(["utilityDefense"]);
    expect(result.effects).toEqual([
      { kind: "remnantBuff", statId, label: "Cooldown Recovery buff when collecting Remnants" },
    ]);
  });

  it("reads delayed Remnants as a drawback", () => {
    expect(tag("remnant_delay_X_ms", 3000)).toMatchObject({
      effects: [], drawbacks: [{ kind: "other", label: "Remnant effect delayed by 3s" }],
    });
  });

  it("keeps costs, timers and caps out of positive percentage bonuses", () => {
    expect(tag("daze_self_on_critical_hit_for_X_ms", 5000)).toMatchObject({
      effects: [], drawbacks: [{ label: "Dazed for 5s on Critical Hit" }],
    });
    expect(tag("sacrifice_%_life_on_skill_use", 10).effects).toEqual([]);
    expect(tag("support_debilitate_hit_damage_+%_final_max", 40).effects).toEqual([]);
    expect(tag("base_life_leech_from_physical_attack_damage_permyriad", 1200).effects[0]?.value).toBe(12);
    expect(tag("support_pin_pin_buildup_+%_final", -60).drawbacks[0]?.kind).toBe("other");
    expect(tag("support_unknown_damage_new_stat_+%_final", 50).effects).toEqual([]);
  });

  it("separates resources, conditions and forbidden ailments on skills", () => {
    const result = classifySkillMechanics({
      skillTypes: [], constantStats: [],
      stats: ["gain_stage", "base_skill_show_average_damage_instead_of_dps", "cannot_cause_bleeding"],
      description: "Consume all your current Rage to gain Frenzy Charges. Hit Bleeding targets.",
    });
    expect(result).toEqual({ produces: ["FrenzyCharge"], consumes: ["Rage"] });
  });
});
