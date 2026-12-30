import {
  PASSIVE_REASON_CODES,
  buildPassiveTreeIndex,
  createPassiveVerdicts,
  type PassiveFitReason,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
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
      "„Y“ wirkt nur bei immobilisierten Gegnern. Dafür sorgen Mondangriff und Heulen (Einfrieren) sowie Falle (Festnageln).",
    );
    // The mechanic would only repeat the state.
    expect(
      describeEnemyState({ ...single, value: "Freeze" }, ["X"], names, "de"),
    ).toBe("Wirkt nur bei eingefrorenen Gegnern. Dafür sorgt Mondangriff.");
  });

  it("never shows internal ids for the reasons of real builds", () => {
    const tree = buildPassiveTreeIndex(POE2_TREE);
    const seen = new Set<string>();
    const catalog = { skills: POE2_SKILLS, supports: POE2_SUPPORTS };
    for (const build of [
      REFERENCE_WOLF_BUILD,
      REFERENCE_BOW_BUILD,
      { ...REFERENCE_WOLF_BUILD, focusTags: [] },
      { ...REFERENCE_WOLF_BUILD, skillSlots: [] },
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
        for (const locale of LOCALES) {
          const text = describeReason(reason, { locale, skillNames: ["Skill"] });
          // Quoted effect conditions stay English until #207.
          const own = text.replace(/[„“].*[“”]/g, "");
          expect(own, reason.code).not.toMatch(/undefined|[a-z][A-Z]/);
          // Weapons and forms carry an article only when they are translated.
          if (locale === "de" && /form|weapon/.test(reason.params.kind ?? "")) {
            expect(own).not.toMatch(/Du bräuchtest [A-Z]/);
          }
        }
      }
    }
    expect([...seen].sort()).toEqual([...PASSIVE_REASON_CODES].sort());
  });
});
