import { describe, expect, it } from "vitest";
import skills from "../../../data/generated/skills.json";
import supports from "../../../data/generated/supports.json";
import rules from "../../../data/generated/profile-rules.json";
import {
  analyzeMacroCombos,
  createProfilePlausibilityCatalogIndex,
  evaluateBoardMechanics,
  evaluateBuildProfilePlausibility,
  NO_CHARGE_CHANGES,
  type BuildSkillSlot,
  type GeneratedProfileRulesDataset,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
} from "./index.js";

const catalog = createProfilePlausibilityCatalogIndex({
  skills: (skills as unknown as GeneratedSkillsDataset).skills,
  supports: (supports as unknown as GeneratedSupportsDataset).supports,
  passives: [
    { id: 1, name: "Rage", stats: ["Gain 1 Rage on Melee Hit"] },
    { id: 2, name: "Limit", stats: ["+10 to Maximum Rage"] },
    { id: 3, name: "Infusion", stats: ["Gain a Power Charge when you consume an Elemental Infusion"] },
    { id: 4, name: "Ignite", stats: ["Gain 1 Rage when your Hit Ignites a target"] },
    { id: 5, name: "Flask", stats: ["Gain 8 Rage when you use a Life Flask"] },
    { id: 6, name: "Axe", stats: ["Gain 1 Rage on Melee Axe Hit"] },
    { id: 7, name: "Regeneration", stats: ["Regenerate 6% of your maximum Rage per second"] },
  ],
});
function slot(
  skillId?: string,
  role: BuildSkillSlot["role"] = "clear",
): BuildSkillSlot {
  return { id: "slot-" + skillId, skillId, role, variants: [] };
}
function input(
  skillSlots: BuildSkillSlot[],
  focusTags = ["Wolf"],
  importedNodeIds: number[] = [],
) {
  return {
    buildPlan: { skillSlots, focusTags, meta: { importedNodeIds } },
    catalog,
    profileRules: rules as unknown as GeneratedProfileRulesDataset,
  };
}

describe("board mechanics", () => {
  it("keeps M3 catalog mismatches off empty and unrelated boards", () => {
    const plan = input([slot()], ["Wolf", "Ranged", "Fire", "Shock"]);
    expect(
      evaluateBuildProfilePlausibility(plan).issues.length,
    ).toBeGreaterThan(0);
    expect(evaluateBoardMechanics(plan)).toEqual({
      assessedSlotIds: [],
      findings: [],
      links: [],
      chargeGains: NO_CHARGE_CHANGES,
      explanations: [],
    });
    expect(
      evaluateBoardMechanics(
        input([slot("FrostBomb", "setup")], plan.buildPlan.focusTags),
      ).findings,
    ).toEqual([]);
  });

  it("keeps unresolved active IDs neutral and ignores empty slots", () => {
    const result = evaluateBoardMechanics(
      input([
        slot(),
        slot("unknown"),
        {
          ...slot("LunarAssault"),
          variants: [{ id: "v", name: "", supportIds: ["missing"] }],
        },
      ]),
    );
    expect(result.findings).toMatchObject([
      { kind: "unassessable", source: "skill", gemId: "unknown" },
      { kind: "unassessable", source: "support", gemId: "missing" },
    ]);
  });

  it("explains conditional manual setup even without Spell and Melee goals", () => {
    const slots = [slot("LunarAssault"), slot("FrostBomb", "setup")];
    expect(evaluateBoardMechanics(input(slots, [])).findings).toMatchObject([
      {
        kind: "conditional",
        code: "manualFormSwitch",
        exposureElements: ["Cold"],
        attack: { slotId: "slot-LunarAssault" },
        setup: { slotId: "slot-FrostBomb" },
      },
    ]);
    expect(
      evaluateBoardMechanics(input(slots, ["Wolf", "Melee", "Cold", "Spell"]))
        .explanations,
    ).toContainEqual(expect.objectContaining({ code: "INDIRECT_EXPOSURE" }));
  });

  it("does not mistake socketed spells for manual casts or Herald hits for main attacks", () => {
    const result = evaluateBoardMechanics(
      input([
        slot("LunarAssault"),
        slot("HeraldOfIce"),
        {
          ...slot("CastOnElementalAilment", "setup"),
          variants: [
            {
              id: "v",
              name: "",
              supportIds: [],
              socketedSkillIds: ["FrostBomb"],
            },
          ],
        },
      ]),
    );
    expect(result.findings).toMatchObject([
      {
        kind: "conditional",
        code: "socketedTrigger",
        socketedSkillIds: ["FrostBomb"],
      },
    ]);
  });

  it("can establish Lightning while the only main attack requires a bow", () => {
    const arrow = slot("LightningArrow");
    const plan = input([arrow], ["Wolf", "Lightning"]);
    expect(catalog.skillIdsByFocusTag.get("Lightning")).toContain(
      arrow.skillId,
    );
    expect(evaluateBoardMechanics(plan).findings).toMatchObject([
      {
        kind: "conflict",
        code: "incompatibleMainAttack",
        form: "Wolf",
        attack: { slotId: arrow.id },
        weaponRequirements: ["Bow"],
      },
    ]);
    for (const slots of [
      [slot("LightningArrow", "setup")],
      [arrow, slot("LunarAssault")],
    ]) {
      expect(evaluateBoardMechanics(input(slots)).findings).toEqual([]);
    }
  });

  it("preserves producer and payoff evidence without requiring profile tags", () => {
    const payoff = slot("WolfShred", "payoff");
    expect(evaluateBoardMechanics(input([payoff], [])).findings).toMatchObject([
      { kind: "open", mechanics: ["Freeze"], consumers: [{ slotId: payoff.id }] },
    ]);
    const result = evaluateBoardMechanics(
      input([payoff, slot("LunarAssault", "setup")], ["Freeze"]),
    );
    expect(result.findings).toEqual([]);
    expect(result.links).toMatchObject([
      {
        mechanic: "Freeze",
        producerSlotId: "slot-LunarAssault",
        consumerSlotId: payoff.id,
      },
    ]);
    expect(
      result.explanations.some(
        (f) => f.code === "MULTI_SLOT_SYNERGY_SUPPORTED",
      ),
    ).toBe(true);
  });

  it("keeps Rage open without a tree or matching trigger and cites only allocated generation", () => {
    const buff = slot("WolfLunarBlessing", "utility");
    for (const ids of [[], [2], [999], [1]]) {
      expect(
        evaluateBoardMechanics(input([buff], ["Wolf", "Melee", "Rage"], ids))
          .findings,
      ).toMatchObject([
        { kind: "open", mechanics: ["Rage"], code: "missingSource" },
      ]);
    }
    const result = evaluateBoardMechanics(
      input([buff, slot("LunarAssault")], [], [1]),
    );
    expect(result.findings).toMatchObject([
      {
        kind: "conditional",
        code: "passiveTrigger",
        passive: { id: 1, allocated: true, trigger: "melee" },
        consumers: [{ slotId: buff.id }],
      },
    ]);
  });

  it("counts as many open gaps as the combo loop (#374)", () => {
    for (const skillIds of [
      ["CombatFrenzy"],
      ["CombatFrenzy", "HeraldOfIce"],
      ["HeraldOfIce", "WolfShred"],
      ["SiphonElements", "ElementalInvocation", "WolfArcticHowl", "AncestralWarriorTotem"],
    ]) {
      const { buildPlan, ...rest } = input(skillIds.map((id) => slot(id)));
      const open = evaluateBoardMechanics({ buildPlan, ...rest }).findings.filter(
        ({ kind }) => kind === "open",
      );
      const { coreGaps } = analyzeMacroCombos(buildPlan, {
        skills: [...catalog.skillsById.values()],
        supports: [...catalog.supportsById.values()],
      });
      expect(coreGaps.length).toBeGreaterThan(0);
      expect(open).toHaveLength(coreGaps.length);
    }
  });

  it("covers a need with an allocated passive exactly where the combo loop does (#406)", () => {
    const blessing = slot("WolfLunarBlessing", "utility");
    const assault = slot("LunarAssault");
    const charged = slot("TriggeredMoonbeamFromPowerCharge");
    for (const { slots, ids, passiveId } of [
      { slots: [blessing, assault], ids: [1], passiveId: 1 },
      { slots: [blessing, assault], ids: [], passiveId: undefined },
      // Allocated, but the build does not set off the trigger.
      { slots: [blessing], ids: [1], passiveId: undefined },
      { slots: [blessing, assault], ids: [4], passiveId: undefined },
      { slots: [blessing, assault], ids: [5], passiveId: 5 },
      // No skill of the build proves an axe.
      { slots: [blessing, assault], ids: [6], passiveId: undefined },
      { slots: [charged, assault], ids: [3], passiveId: undefined },
      { slots: [charged, slot("Comet")], ids: [3], passiveId: 3 },
    ]) {
      const { buildPlan, ...rest } = input(slots, [], ids);
      const { findings } = evaluateBoardMechanics({ buildPlan, ...rest });
      const combos = analyzeMacroCombos(buildPlan, {
        skills: [...catalog.skillsById.values()],
        supports: [...catalog.supportsById.values()],
        passives: catalog.passives,
      });
      expect(findings.filter(({ kind }) => kind === "open")).toHaveLength(combos.coreGaps.length);
      const covered = findings.flatMap((f) => (f.code === "passiveTrigger" ? [f.passive.id] : []));
      expect(combos.passiveLinks.map(({ passive }) => passive.id)).toEqual(covered);
      expect(covered).toEqual(passiveId === undefined ? [] : [passiveId]);
    }
  });

  it("counts a passive as met only if it always works (#462)", () => {
    const slots = [slot("WolfLunarBlessing", "utility"), slot("LunarAssault")];
    for (const [ids, kind, passiveId] of [
      [[7], "met", 7],
      [[1], "conditional", 1],
      [[5], "conditional", 5],
      // The one without a condition wins.
      [[1, 7], "met", 7],
    ] as const) {
      expect(evaluateBoardMechanics(input(slots, [], [...ids])).findings).toMatchObject([
        { kind, code: "passiveTrigger", mechanic: "Rage", passive: { id: passiveId } },
      ]);
    }
  });

  it("requires a melee hit for the passive even when a warcry has a melee tag", () => {
    const result = evaluateBoardMechanics(
      input(
        [slot("WolfLunarBlessing", "utility"), slot("AncestralCry", "setup")],
        [],
        [1],
      ),
    );
    expect(result.findings).toContainEqual(
      expect.objectContaining({ code: "missingSource", mechanics: ["Rage"] }),
    );
  });

  it("preserves optional consumption and conditional Exposure support triggers", () => {
    const optional = evaluateBoardMechanics(
      input([slot("FuriousSlam")], ["Bear"]),
    );
    expect(optional.findings).toMatchObject([
      {
        kind: "conditional",
        mechanics: ["Rage"],
        consumers: [{ severity: "optional" }],
      },
    ]);
    const setup = {
      ...slot("Arc", "setup"),
      variants: [{ id: "v", name: "", supportIds: ["ColdExposureSupport"] }],
    };
    const result = evaluateBoardMechanics(input([slot("LunarAssault"), setup]));
    expect(result.findings).toContainEqual(
      expect.objectContaining({
        code: "manualFormSwitch",
        exposureElements: [],
        exposureSupports: [
          { supportId: "ColdExposureSupport", trigger: "Freeze" },
        ],
      }),
    );
  });

  it("uses only the active support and never mutates the plan", () => {
    const attack = {
      ...slot("LunarAssault"),
      variants: [
        { id: "on", name: "", supportIds: ["RageSupport"] },
        { id: "off", name: "", supportIds: [] },
      ],
    };
    const plan = input([slot("WolfLunarBlessing", "utility"), attack]);
    const before = structuredClone(plan.buildPlan);
    const result = evaluateBoardMechanics(plan);
    expect(result.links).toMatchObject([
      {
        mechanic: "Rage",
        producerSources: [{ kind: "support", supportId: "RageSupport" }],
      },
    ]);
    expect(result.findings).toEqual([]);
    expect(plan.buildPlan).toEqual(before);
    expect(
      evaluateBoardMechanics(
        input([
          slot("WolfLunarBlessing"),
          { ...attack, activeVariantId: "off" },
        ]),
      ).findings,
    ).toMatchObject([{ kind: "open", mechanics: ["Rage"] }]);
  });
});
