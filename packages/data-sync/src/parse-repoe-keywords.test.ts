import { describe, expect, it } from "vitest";
import { GENERATED_DATA_SCHEMA_VERSION } from "@poe2-planner/domain";
import { parseRepoeKeywords } from "./parse-repoe-keywords.js";

const META = {
  schemaVersion: GENERATED_DATA_SCHEMA_VERSION,
  sourceRepo: "PathOfBuildingCommunity/PathOfBuilding-PoE2",
  sourceRef: "dev",
  treeVersion: "1_0",
} as const;

describe("parseRepoeKeywords", () => {
  it("extracts seeded keywords and bounded cross-references while excluding map/empty entries", () => {
    const rawJson = JSON.stringify({
      AbandonedCityMap: {
        term: "Abandoned City",
        definition: "Map entry that should never be bundled.",
      },
      EmptyEntry: {
        term: "",
        definition: "",
      },
      Freeze: {
        term: "Freeze",
        definition: "Freeze is an [Ailments|Ailment].\r\n\r\nApplied by [Cold] [Hits|Hits].  ",
      },
      Ailments: {
        term: "Ailments",
        definition: "Ailments include [DamagingAilments|Damaging Ailments].",
      },
      DamagingAilments: {
        term: "Damaging Ailments",
        definition: "References [DeepChain|Deep].",
      },
      DeepChain: {
        term: "Deep Chain",
        definition: "Should be excluded at maxReferenceDepth=2.",
      },
      Cold: {
        term: "Cold Damage",
        definition: "One of the damage types.",
      },
      Hit: {
        term: "Hit",
        definition: "A single damage instance.",
      },
    });

    const dataset = parseRepoeKeywords(rawJson, {
      meta: META,
      sourceRepo: "repoe-fork/poe2",
      sourceRef: "master",
      seedIds: ["Freeze"],
      maxReferenceDepth: 2,
    });

    expect(dataset.sourceRepo).toBe("repoe-fork/poe2");
    expect(dataset.sourceRef).toBe("master");
    expect(dataset.entries.map((entry) => entry.id)).toEqual([
      "Ailments",
      "Cold",
      "DamagingAilments",
      "Freeze",
      "Hit",
    ]);

    const freeze = dataset.entries.find((e) => e.id === "Freeze");
    expect(freeze?.term).toEqual({ en: "Freeze" });
    expect(freeze?.description.en).toBe(
      "Freeze is an [Ailments|Ailment].\n\nApplied by [Cold] [Hits|Hits].",
    );
  });

  it("merges official German keyword terms and definitions with EN fallback", () => {
    const rawEnJson = JSON.stringify({
      LowLife: {
        term: "Low Life",
        definition:
          "A player or monster is on Low Life if it has 35% of its Maximum Life or less.",
      },
      Recently: {
        term: "Recently",
        definition: "Recently refers to the past 4 seconds.",
      },
    });

    const rawDeJson = JSON.stringify({
      LowLife: {
        term: "Niedriges Leben",
        definition:
          "Ein Spieler oder Monster ist bei niedrigem Leben, wenn er bzw. es über höchstens 35% seines maximalen Lebens verfügt.\r\n",
      },
    });

    const dataset = parseRepoeKeywords(rawEnJson, {
      meta: META,
      sourceRepo: "repoe-fork/poe2",
      sourceRef: "master",
      germanKeywordsJson: rawDeJson,
      seedIds: ["LowLife", "Recently"],
      maxReferenceDepth: 1,
    });

    expect(dataset.entries).toEqual([
      {
        id: "LowLife",
        term: { en: "Low Life", de: "Niedriges Leben" },
        description: {
          en: "A player or monster is on Low Life if it has 35% of its Maximum Life or less.",
          de: "Ein Spieler oder Monster ist bei niedrigem Leben, wenn er bzw. es über höchstens 35% seines maximalen Lebens verfügt.",
        },
      },
      {
        id: "Recently",
        term: { en: "Recently" },
        description: {
          en: "Recently refers to the past 4 seconds.",
        },
      },
    ]);
  });
});
