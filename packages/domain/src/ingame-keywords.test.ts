import { describe, expect, it } from "vitest";
import { MECHANIC_TAGS, type IngameKeywordEntry } from "./data-types.js";
import {
  buildIngameKeywordIndex,
  extractIngameKeywordReferences,
  INGAME_KEYWORD_SEED_IDS,
  lookupIngameKeywordById,
  lookupMechanicKeyword,
  lookupSkillTagKeyword,
  MECHANIC_TAG_TO_KEYWORD_ID,
  normalizeTagForKeywordLookup,
  parseIngameKeywordParagraphs,
  parseIngameKeywordText,
  resolveKeywordReferenceAlias,
  resolveMechanicKeywordId,
  resolveSkillTagKeywordId,
} from "./ingame-keywords.js";

const SAMPLE_ENTRIES: readonly IngameKeywordEntry[] = [
  {
    id: "Freeze",
    term: { en: "Freeze" },
    description: {
      en: "Freeze is an [Ailments|Ailment] that locks targets in place.\r\n\r\n[Cold] [Hit|Hits] build up Freeze.",
    },
  },
  {
    id: "Ailments",
    term: { en: "Ailments" },
    description: {
      en: "Ailments are harmful [Debuff|Debuffs] inflicted on targets.",
    },
  },
  {
    id: "Cold",
    term: { en: "Cold Damage" },
    description: {
      en: "Cold damage is one of the five [DamageTypes|Damage Types].",
    },
  },
  {
    id: "Hit",
    term: { en: "Hit" },
    description: {
      en: "A Hit is a single instance of damage.",
    },
  },
  {
    id: "AoESkill",
    term: { en: "Area of Effect Skills" },
    description: {
      en: "Applies to every target in an area.",
    },
  },
  {
    id: "Werewolf",
    term: { en: "Werewolf Form" },
    description: {
      en: "[Shapeshift] into a Werewolf.",
    },
  },
  {
    id: "ArmourBreak",
    term: { en: "Armour Break" },
    description: {
      en: "Reduces the target's [Armour].",
    },
  },
  {
    id: "Charges",
    term: { en: "Charges" },
    description: {
      en: "Charges can be consumed to empower skills.",
    },
  },
];

describe("ingame-keywords domain helpers", () => {
  it("maps every MechanicTag to a non-empty canonical PoE 2 keyword ID", () => {
    for (const mechanic of MECHANIC_TAGS) {
      const id = resolveMechanicKeywordId(mechanic);
      expect(id).toBeTruthy();
      expect(MECHANIC_TAG_TO_KEYWORD_ID[mechanic]).toBe(id);
      expect(INGAME_KEYWORD_SEED_IDS).toContain(id);
    }

    expect(resolveMechanicKeywordId("ArmourBreak")).toBe("ArmourBreak");
    expect(resolveMechanicKeywordId("Bleed")).toBe("Bleeding");
    expect(resolveMechanicKeywordId("Detonate")).toBe("Detonator");
    expect(resolveMechanicKeywordId("EnduranceCharge")).toBe("Charges");
    expect(resolveMechanicKeywordId("FrenzyCharge")).toBe("Charges");
    expect(resolveMechanicKeywordId("PowerCharge")).toBe("Charges");
    expect(resolveMechanicKeywordId("Infusion")).toBe("ElementalInfusion");
    expect(resolveMechanicKeywordId("Parried")).toBe("ParriedDebuff");
    expect(resolveMechanicKeywordId("Pin")).toBe("Pinned");
  });

  it("normalizes and resolves skill/support tags across formats", () => {
    expect(normalizeTagForKeywordLookup("ActiveBlocking")).toBe(
      "active_blocking",
    );
    expect(normalizeTagForKeywordLookup("  Area of Effect ")).toBe(
      "area_of_effect",
    );
    expect(normalizeTagForKeywordLookup("cold")).toBe("cold");

    expect(resolveSkillTagKeywordId("cold")).toBe("Cold");
    expect(resolveSkillTagKeywordId("Cold")).toBe("Cold");
    expect(resolveSkillTagKeywordId("area")).toBe("AoESkill");
    expect(resolveSkillTagKeywordId("AoE")).toBe("AoESkill");
    expect(resolveSkillTagKeywordId("wolf")).toBe("Werewolf");
    expect(resolveSkillTagKeywordId("chaining")).toBe("Chain");
    expect(resolveSkillTagKeywordId("duration")).toBe("DurationSkill");
    expect(resolveSkillTagKeywordId("lineage")).toBe("LineageSupports");
    expect(resolveSkillTagKeywordId("stages")).toBe("GainsStages");
    expect(resolveSkillTagKeywordId("bone")).toBe("BoneSkill");
    expect(resolveSkillTagKeywordId("shapeshift")).toBe("Shapeshift");
    expect(resolveSkillTagKeywordId("melee")).toBe("Melee");
    expect(resolveSkillTagKeywordId("pack")).toBeUndefined();
    expect(resolveSkillTagKeywordId("repeatable")).toBeUndefined();
    expect(resolveSkillTagKeywordId("unknown_tag_xyz")).toBeUndefined();
  });

  it("resolves English fallback in both EN and DE locales and supports future DE overrides", () => {
    const index = buildIngameKeywordIndex(SAMPLE_ENTRIES);

    const freezeEn = lookupMechanicKeyword("Freeze", index, "en");
    const freezeDe = lookupMechanicKeyword("Freeze", index, "de");
    expect(freezeEn).toEqual(freezeDe);
    expect(freezeEn?.term).toBe("Freeze");

    const areaDe = lookupSkillTagKeyword("area", index, "de");
    expect(areaDe?.id).toBe("AoESkill");
    expect(areaDe?.term).toBe("Area of Effect Skills");

    const wolfEn = lookupSkillTagKeyword("wolf", index, "en");
    expect(wolfEn?.id).toBe("Werewolf");

    const chargesEn = lookupMechanicKeyword("PowerCharge", index, "en");
    expect(chargesEn?.id).toBe("Charges");

    // Verify future localized entry is picked automatically when present
    const localizedEntry: IngameKeywordEntry = {
      id: "Chill",
      term: { en: "Chill", de: "Unterkühlung" },
      description: { en: "Slows enemies.", de: "Verlangsamt Gegner." },
    };
    const localized = lookupIngameKeywordById("Chill", [localizedEntry], "de");
    expect(localized?.term).toBe("Unterkühlung");
    expect(localized?.description).toBe("Verlangsamt Gegner.");
  });

  it("parses [Key|Label] and [Key] markup into clean structured segments with resolvability flags", () => {
    const index = buildIngameKeywordIndex(SAMPLE_ENTRIES);
    const segments = parseIngameKeywordText(
      "Freeze is an [Ailments|Ailment] caused by [Cold] [Hits|Hits] and [MissingKey|Mystery].",
      index,
    );

    expect(segments).toEqual([
      { kind: "text", text: "Freeze is an " },
      {
        kind: "reference",
        keywordId: "Ailments",
        label: "Ailment",
        resolvable: true,
      },
      { kind: "text", text: " caused by " },
      {
        kind: "reference",
        keywordId: "Cold",
        label: "Cold",
        resolvable: true,
      },
      { kind: "text", text: " " },
      {
        kind: "reference",
        keywordId: "Hit",
        label: "Hits",
        resolvable: true,
      },
      { kind: "text", text: " and " },
      {
        kind: "reference",
        keywordId: "MissingKey",
        label: "Mystery",
        resolvable: false,
      },
      { kind: "text", text: "." },
    ]);

    // Rendered plain text must never contain raw brackets
    const renderedText = segments
      .map((s) => (s.kind === "text" ? s.text : s.label))
      .join("");
    expect(renderedText).toBe(
      "Freeze is an Ailment caused by Cold Hits and Mystery.",
    );
    expect(renderedText).not.toMatch(/[\[\]|]/);
  });

  it("extracts deduplicated canonical references and splits normalized paragraphs", () => {
    const index = buildIngameKeywordIndex(SAMPLE_ENTRIES);
    const raw =
      "Freeze is an [Ailments|Ailment].\r\n\r\n[Cold] [Hits|Hits] apply [Ailments|Ailments].";

    expect(resolveKeywordReferenceAlias("Hits")).toBe("Hit");
    expect(extractIngameKeywordReferences(raw)).toEqual([
      "Ailments",
      "Cold",
      "Hit",
    ]);

    const paragraphs = parseIngameKeywordParagraphs(raw, index);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]?.segments).toHaveLength(3);
    expect(paragraphs[1]?.segments[0]).toEqual({
      kind: "reference",
      keywordId: "Cold",
      label: "Cold",
      resolvable: true,
    });
  });
});
