import { describe, expect, it } from "vitest";
import type { IngameKeywordEntry } from "./data-types.js";
import { buildIngameKeywordIndex } from "./ingame-keywords.js";
import { INGAME_GLOSSARY_TERMS } from "./ingame-keyword-terms.js";
import {
  INLINE_INGAME_KEYWORD_RULES,
  segmentInlineIngameKeywords,
} from "./ingame-keyword-matcher.js";

function makeKeywordIndex(ids: readonly string[]) {
  const entries: IngameKeywordEntry[] = ids.map((id) => ({
    id,
    term: { en: id, de: id },
    description: { en: `${id} definition`, de: `${id} Definition` },
  }));
  return buildIngameKeywordIndex(entries);
}

const ALL_RULE_KEYWORD_INDEX = makeKeywordIndex(
  INLINE_INGAME_KEYWORD_RULES.map((rule) => rule.keywordId),
);

describe("segmentInlineIngameKeywords", () => {
  it("detects Immobilised and Electrocute in stat lines (#278)", () => {
    const keywordsOf = (text: string, locale: "en" | "de") =>
      segmentInlineIngameKeywords(text, locale, ALL_RULE_KEYWORD_INDEX).flatMap(
        (segment) => (segment.kind === "keyword" ? [segment.keywordId] : []),
      );
    expect(keywordsOf("60% increased Damage against Immobilised Enemies", "en")).toEqual([
      "Immobilised",
    ]);
    expect(keywordsOf("Trifft immobilisierte oder elektrisierte Ziele", "de")).toEqual([
      "Immobilised",
      "Electrocute",
    ]);
  });

  it("detects charges in the spelling of the German game (#400)", () => {
    const text = "Erzeugt Widerstands-Ladungen und eine Energie-Ladung.";
    expect(
      segmentInlineIngameKeywords(text, "de", ALL_RULE_KEYWORD_INDEX).filter(
        (segment) => segment.kind === "keyword",
      ),
    ).toEqual([
      { kind: "keyword", text: "Widerstands-Ladungen", keywordId: "Charges" },
      { kind: "keyword", text: "Energie-Ladung", keywordId: "Charges" },
    ]);
  });

  it("does not take the Fury of Savage Fury for Rage (#380)", () => {
    const keywordsOf = (text: string) =>
      segmentInlineIngameKeywords(text, "de", ALL_RULE_KEYWORD_INDEX).filter(
        (segment) => segment.kind === "keyword",
      );
    expect(keywordsOf("Maximale Wut: 20")).toEqual([]);
    expect(keywordsOf("Maximaler Rausch")).toHaveLength(1);
  });

  it("detects Low Life in EN and inflected forms in DE", () => {
    const enText =
      "Supports any Skill that Hits, dealing more damage against targets on Low Life and while you are on Low Life.";
    const enSegments = segmentInlineIngameKeywords(
      enText,
      "en",
      ALL_RULE_KEYWORD_INDEX,
    );

    expect(enSegments.map((s) => s.text).join("")).toBe(enText);
    expect(enSegments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "Low Life", keywordId: "LowLife" },
      { kind: "keyword", text: "Low Life", keywordId: "LowLife" },
    ]);

    const deText =
      "Unterstützt Fertigkeiten, die mehr Schaden bei Zielen mit niedrigem Leben und während Ihr bei niedrigem Leben seid verursachen.";
    const deSegments = segmentInlineIngameKeywords(
      deText,
      "de",
      ALL_RULE_KEYWORD_INDEX,
    );

    expect(deSegments.map((s) => s.text).join("")).toBe(deText);
    expect(deSegments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "niedrigem Leben", keywordId: "LowLife" },
      { kind: "keyword", text: "niedrigem Leben", keywordId: "LowLife" },
    ]);
  });

  it("detects German combat states with umlauts, ß, and inflections", () => {
    const deText =
      "Gewährt Verbündeten in Eurer Präsenz regelmäßig Wache, wenn Ihr kürzlich einem Ziel den Todesstoß versetzt oder durch Ahnen verstärkt angegriffen habt.";
    const segments = segmentInlineIngameKeywords(
      deText,
      "de",
      ALL_RULE_KEYWORD_INDEX,
    );

    expect(segments.map((s) => s.text).join("")).toBe(deText);
    expect(segments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "Präsenz", keywordId: "Presence" },
      { kind: "keyword", text: "Wache", keywordId: "Guard" },
      { kind: "keyword", text: "kürzlich", keywordId: "Recently" },
      { kind: "keyword", text: "Todesstoß", keywordId: "CullingStrike" },
      {
        kind: "keyword",
        text: "durch Ahnen verstärkt",
        keywordId: "AncestralBoost",
      },
    ]);
  });

  it("prefers longest match over shorter sub-phrases (Heavy Stun vs Stun, Armour Break)", () => {
    const enText =
      "Builds up Heavy Stun and can Stun targets, or cause Fully Broken Armour.";
    const enSegments = segmentInlineIngameKeywords(
      enText,
      "en",
      ALL_RULE_KEYWORD_INDEX,
    );

    expect(enSegments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "Heavy Stun", keywordId: "HeavyStun" },
      { kind: "keyword", text: "Stun", keywordId: "Stun" },
      {
        kind: "keyword",
        text: "Fully Broken Armour",
        keywordId: "ArmourBreak",
      },
    ]);

    const deText =
      "Verursacht schwere Betäubung oder betäubt Gegner mit gebrochener Rüstung.";
    const deSegments = segmentInlineIngameKeywords(
      deText,
      "de",
      ALL_RULE_KEYWORD_INDEX,
    );

    expect(deSegments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "schwere Betäubung", keywordId: "HeavyStun" },
      { kind: "keyword", text: "betäubt", keywordId: "Stun" },
      { kind: "keyword", text: "gebrochener Rüstung", keywordId: "ArmourBreak" },
    ]);
  });

  it("never matches substrings inside longer words (Unicode-safe word boundaries)", () => {
    const enText =
      "Spinning vanguard strikes deal average damage without safeguarding anything.";
    const enSegments = segmentInlineIngameKeywords(
      enText,
      "en",
      ALL_RULE_KEYWORD_INDEX,
    );
    expect(enSegments).toEqual([{ kind: "text", text: enText }]);

    const deText =
      "Überwachen und bewachen verursachen Schockwelle ohne Rauschgift.";
    const deSegments = segmentInlineIngameKeywords(
      deText,
      "de",
      ALL_RULE_KEYWORD_INDEX,
    );
    expect(deSegments).toEqual([{ kind: "text", text: deText }]);
  });

  it("only emits keyword segments that exist in the provided keyword index", () => {
    const partialIndex = makeKeywordIndex(["LowLife"]);
    const text = "Deals more damage on Low Life if you are Surrounded Recently.";
    const segments = segmentInlineIngameKeywords(text, "en", partialIndex);

    expect(segments.map((s) => s.text).join("")).toBe(text);
    expect(segments.filter((s) => s.kind === "keyword")).toEqual([
      { kind: "keyword", text: "Low Life", keywordId: "LowLife" },
    ]);
  });

  it("detects glossary terms only as the game spells them (#387)", () => {
    const index = makeKeywordIndex([
      ...INLINE_INGAME_KEYWORD_RULES.map((rule) => rule.keywordId),
      ...Object.keys(INGAME_GLOSSARY_TERMS),
    ]);
    const keywordsOf = (text: string, locale: "en" | "de" = "en") =>
      segmentInlineIngameKeywords(text, locale, index).flatMap((segment) =>
        segment.kind === "keyword" ? [segment.keywordId] : [],
      );
    expect(keywordsOf("Gain Onslaught for 4 seconds on Killing Blow")).toEqual([
      "Onslaught",
      "KillingBlow",
    ]);
    expect(keywordsOf("15% increased Energy Shield Recharge Rate")).toEqual(["ESRechargeRate"]);
    expect(keywordsOf("10% increased Magnitude of Non-Damaging Ailments")).toEqual([
      "NonDamagingAilments",
    ]);
    // The longer term wins over the combat state inside it.
    expect(keywordsOf("per Necrotic Poison on target")).toEqual(["NecroticPoison"]);
    expect(keywordsOf("Regenerates on Shocked Ground, Stun Threshold")).toEqual([
      "ShockedGround",
      "StunThreshold",
    ]);
    expect(keywordsOf("a lucky hit in the heat, stun threshold")).toEqual(["Stun"]);
    expect(keywordsOf("Lucky", "de")).toEqual([]);
  });

  it("returns empty array for empty text and single text segment when nothing matches", () => {
    expect(segmentInlineIngameKeywords("", "en", ALL_RULE_KEYWORD_INDEX)).toEqual(
      [],
    );
    expect(
      segmentInlineIngameKeywords(
        "Supports any Skill that Hits.",
        "en",
        ALL_RULE_KEYWORD_INDEX,
      ),
    ).toEqual([{ kind: "text", text: "Supports any Skill that Hits." }]);
  });
});
