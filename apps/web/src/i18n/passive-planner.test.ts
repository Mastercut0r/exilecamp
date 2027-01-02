import {
  PASSIVE_REASON_CODES,
  buildPassiveTreeIndex,
  createPassiveVerdicts,
  type PassiveDamageGain,
  type PassiveFitReason,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { discoverPassives } from "../state/passive-discovery";
import {
  PASSIVE_REASON_TEXTS,
  describeDamageGain,
  describeEnemyState,
  describeReason,
} from "./passive-planner";

const LOCALES = ["de", "en"] as const;

describe("passive planner texts", () => {
  it("has a German and an English text for every reason code", () => {
    expect(Object.keys(PASSIVE_REASON_TEXTS).sort()).toEqual(
      [...PASSIVE_REASON_CODES].sort(),
    );
    for (const code of PASSIVE_REASON_CODES) {
      const [de, en] = LOCALES.map((locale) =>
        describeReason(
          { code, params: { kind: "shield" } },
          { locale, skillNames: ["A"] },
        ),
      );
      expect(de, code).toBeTruthy();
      expect(en, code).toBeTruthy();
      expect(de, code).not.toBe(en);
    }
  });

  it("names the keystone that takes the charges away", () => {
    const reason: PassiveFitReason = {
      code: "verdict.chargesTaken",
      params: { topics: "mechanic.FrenzyCharge", passive: "Conduit", passiveDe: "Leitung" },
    };
    const [de, en] = LOCALES.map((locale) => describeReason(reason, { locale, skillNames: [] }));
    expect(de).toMatch(/^Setzt auf Raserei-Ladung.* Mit Leitung bekommst du keine davon\.$/);
    expect(en).toMatch(/^Builds on Frenzy Charge.* You gain none of them with Conduit\.$/);
  });

  it("names the skills that a passive only helps at times", () => {
    const describe = (locale: (typeof LOCALES)[number]) =>
      describeReason(
        {
          code: "passive.alsoAtTimes",
          params: { slotIds: "a,b,c", condition: "Empowered Attacks" },
        },
        {
          locale,
          skillNames: ["Arctic Howl"],
          skillNameBySlotId: new Map([
            ["a", "Shred"],
            ["b", "Pounce"],
            // The same skill in a second slot
            ["c", "Shred"],
          ]),
        },
      );
    expect(describe("de")).toBe(
      "Stärkt zeitweise auch Shred und Pounce („Empowered Attacks“).",
    );
    expect(describe("en")).toBe("At times also boosts Shred and Pounce (“Empowered Attacks”).");
  });

  it("names all mechanics that immobilise as alternatives", () => {
    const describe = (locale: (typeof LOCALES)[number], reason: PassiveFitReason) =>
      describeReason(reason, { locale, skillNames: [] });
    const card: PassiveFitReason = {
      code: "passive.missingCondition",
      params: { kind: "state", value: "Immobilised" },
    };
    const search: PassiveFitReason = {
      code: "verdict.needsMechanic",
      params: { topics: "mechanic.Freeze,mechanic.Pin,mechanic.Stun" },
    };
    for (const reason of [card, search]) {
      expect(describe("de", reason)).toMatch(/, .+ oder /);
      expect(describe("en", reason)).toMatch(/Freeze, .+, or /);
    }
  });

  it("explains states of the enemy and what causes them", () => {
    const names = new Map([
      ["a", "Mondangriff"],
      ["b", "Heulen"],
      ["c", "Falle"],
    ]);
    const freeze = { mechanic: "Freeze", slotIds: ["a"] } as const;
    const single = { value: "Immobilised", statIndexes: [0], sources: [freeze] };
    expect(describeEnemyState(single, ["X"], names, "de")).toBe(
      "Wirkt nur bei immobilisierten Gegnern. Dafür sorgt Mondangriff (Einfrieren).",
    );
    expect(describeEnemyState(single, ["X"], names, "en")).toBe(
      "Only works on Immobilised enemies. Provided by Mondangriff (Freeze).",
    );
    // Other lines work without the state, so it has to be clear which one is meant.
    const several = {
      value: "Immobilised",
      statIndexes: [1],
      sources: [
        { mechanic: "Freeze", slotIds: ["a", "b"] },
        { mechanic: "Pin", slotIds: ["c"] },
      ],
    } as const;
    expect(describeEnemyState(several, ["X", "Y"], names, "de")).toBe(
      "„Y“ wirkt nur bei immobilisierten Gegnern. Dafür sorgen Mondangriff und Heulen (Einfrieren) sowie Falle (Festsetzen).",
    );
    // The mechanic would only repeat the state.
    expect(
      describeEnemyState({ ...single, value: "Freeze" }, ["X"], names, "de"),
    ).toBe("Wirkt nur bei eingefrorenen Gegnern. Dafür sorgt Mondangriff.");
  });

  it("says what more increased damage adds at most, and what that is based on (#279)", () => {
    const names = new Map([
      ["a", "Zerfetzen"],
      ["b", "Kreuzhieb"],
    ]);
    const gain: PassiveDamageGain = {
      slotIds: ["a"],
      percent: 16.7,
      fromRoute: 200,
      cases: [{ enemyStates: ["Immobilised"], clauses: [] }],
    };
    const describe = (
      locale: (typeof LOCALES)[number],
      changes: Partial<PassiveDamageGain> = {},
      isOnRoute = false,
    ) => describeDamageGain({ ...gain, ...changes }, names, isOnRoute, locale);

    expect(describe("de")).toBe(
      "Zerfetzen: höchstens rund 17 % mehr Schaden bei immobilisierten Gegnern. Deine Route gibt dafür schon 200 % erhöhten Schaden.",
    );
    expect(describe("en")).toBe(
      "Zerfetzen: at most about 17% more damage against Immobilised enemies. Your route already gives 200% increased Damage for this.",
    );
    const other = {
      slotIds: ["a", "b"],
      fromRoute: 0,
      cases: [{ enemyStates: [], clauses: ["while Surrounded"] }],
    };
    expect(describe("de", other, true)).toBe(
      "Zerfetzen und Kreuzhieb: höchstens rund 17 % mehr Schaden, solange „while Surrounded“ gilt. Die übrigen Knoten deiner Route geben dafür noch keinen erhöhten Schaden.",
    );
    expect(describe("en", other, true)).toBe(
      "Zerfetzen and Kreuzhieb: at most about 17% more damage, as long as “while Surrounded” applies. The other nodes of your route give no increased Damage for this yet.",
    );
    expect(describe("de", { fromRoute: -30 })).toContain(
      "Deine Route gibt dafür 30 % verringerten Schaden.",
    );
    expect(describe("en", { fromRoute: -30 })).toContain(
      "Your route gives 30% reduced Damage for this.",
    );
    const separate = (...cases: PassiveDamageGain["cases"]) => ({ cases });
    const surrounded = { enemyStates: [], clauses: ["while Surrounded"] };
    const moving = { enemyStates: [], clauses: ["while moving"] };
    const frozen = { enemyStates: ["Freeze"], clauses: [] };
    expect(describe("de", separate(surrounded, moving))).toContain(
      ": jeweils höchstens rund 17 % mehr Schaden, solange „while Surrounded“ oder „while moving“ gilt. ",
    );
    expect(describe("en", separate(surrounded, moving))).toContain(
      ": at most about 17% more damage each, as long as “while Surrounded” or “while moving” applies. ",
    );
    expect(describe("de", separate(gain.cases[0]!, frozen))).toContain(
      "mehr Schaden bei immobilisierten Gegnern oder eingefrorenen Gegnern. ",
    );
    expect(describe("de", separate(frozen, moving))).toContain(
      "mehr Schaden bei eingefrorenen Gegnern oder solange „while moving“ gilt. ",
    );
    expect(
      describe("de", separate({ enemyStates: ["Freeze"], clauses: ["while moving"] })),
    ).toContain(
      ": höchstens rund 17 % mehr Schaden bei eingefrorenen Gegnern, solange „while moving“ gilt. ",
    );
    expect(describe("de", { percent: 0.3 })).toContain("höchstens rund 1 %");
  });

  it("never shows internal ids for the reasons of real builds", () => {
    const tree = buildPassiveTreeIndex(POE2_TREE);
    const seen = new Set<string>();
    const checkedReasons = new Set<string>();
    const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS, passives: POE2_PASSIVES };
    const conduit = { ...REFERENCE_BOW_BUILD.meta, importedNodeIds: [33979] };
    for (const build of [
      REFERENCE_WOLF_BUILD,
      REFERENCE_BOW_BUILD,
      { ...REFERENCE_WOLF_BUILD, focusTags: [] },
      { ...REFERENCE_WOLF_BUILD, skillSlots: [] },
      { ...REFERENCE_BOW_BUILD, meta: conduit },
    ]) {
      const { fits, survival } = discoverPassives(tree, build, catalog);
      const getVerdict = createPassiveVerdicts({
        tree,
        buildPlan: build,
        catalog,
        fits,
        survival,
      });
      const reasons: PassiveFitReason[] = [
        ...fits.values(),
        ...survival.values(),
        ...[...fits.keys()].map((nodeId) => getVerdict(nodeId)!),
      ].flatMap((fit) => fit.reasons);
      for (const reason of reasons) {
        seen.add(reason.code);
        const key = `${reason.code}|${JSON.stringify(reason.params)}`;
        if (checkedReasons.has(key)) continue;
        checkedReasons.add(key);
        for (const locale of LOCALES) {
          const text = describeReason(reason, {
            locale,
            skillNames: ["Skill"],
            germanStatTexts: POE2_TREE.germanStatTexts,
          });
          // Some quoted conditions have no German counterpart.
          const own = text.replace(/[„“].*[“”]/g, "");
          expect(own, reason.code).not.toMatch(/undefined|[a-z][A-Z]/);
          // Weapons and forms carry an article only when they are translated.
          if (locale === "de" && /form|weapon/.test(reason.params.kind ?? "")) {
            expect(own).not.toMatch(/Du bräuchtest [A-Z]/);
          }
        }
      }
    }
    // Only entries by hand say that a passive gives Spirit, and only ascendancies have them (#375).
    const spirit: PassiveFitReason = { code: "passive.spiritFor", params: { slotIds: "a,b" } };
    const skillNameBySlotId = new Map([["a", "Herald of Ice"]]);
    expect(describeReason(spirit, { locale: "en", skillNames: [], skillNameBySlotId })).toBe(
      "Frees up Spirit for Herald of Ice.",
    );
    expect([...seen, spirit.code].sort()).toEqual([...PASSIVE_REASON_CODES].sort());
  });
});
