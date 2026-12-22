import { describe, expect, it } from "vitest";
import {
  GEM_ICON_BASE_URL,
  getGemSocketColorLabel,
  getGemSocketMonogram,
  getGemSocketVisualProfile,
  normalizeGemIconPath,
  resolveGemIconUrl,
} from "./gem-attributes.js";

describe("gem-attributes", () => {
  describe("getGemSocketVisualProfile", () => {
    it("classifies mono-attribute gems (Strength, Dexterity, Intelligence)", () => {
      expect(
        getGemSocketVisualProfile({ reqStr: 100, reqDex: 0, reqInt: 0 }),
      ).toEqual({
        color: "str",
        attributes: ["str"],
        isHybrid: false,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({ reqStr: 0, reqDex: 100, reqInt: 0 }),
      ).toEqual({
        color: "dex",
        attributes: ["dex"],
        isHybrid: false,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({ reqStr: 0, reqDex: 0, reqInt: 100 }),
      ).toEqual({
        color: "int",
        attributes: ["int"],
        isHybrid: false,
        isLineage: false,
      });
    });

    it("classifies hybrid and tri-attribute gems", () => {
      expect(
        getGemSocketVisualProfile({ reqStr: 50, reqDex: 0, reqInt: 50 }),
      ).toEqual({
        color: "strInt",
        attributes: ["str", "int"],
        isHybrid: true,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({ reqStr: 50, reqDex: 50, reqInt: 0 }),
      ).toEqual({
        color: "strDex",
        attributes: ["str", "dex"],
        isHybrid: true,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({ reqStr: 0, reqDex: 50, reqInt: 50 }),
      ).toEqual({
        color: "dexInt",
        attributes: ["dex", "int"],
        isHybrid: true,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({ reqStr: 34, reqDex: 33, reqInt: 33 }),
      ).toEqual({
        color: "tri",
        attributes: ["str", "dex", "int"],
        isHybrid: true,
        isLineage: false,
      });
    });

    it("handles neutral, lineage, undefined, and invalid requirements safely", () => {
      expect(
        getGemSocketVisualProfile({
          reqStr: 0,
          reqDex: 0,
          reqInt: 0,
          isLineage: true,
        }),
      ).toEqual({
        color: "neutral",
        attributes: [],
        isHybrid: false,
        isLineage: true,
      });

      expect(getGemSocketVisualProfile(undefined)).toEqual({
        color: "neutral",
        attributes: [],
        isHybrid: false,
        isLineage: false,
      });

      expect(
        getGemSocketVisualProfile({
          reqStr: -10,
          reqDex: Number.NaN,
          reqInt: 100,
          isLineage: true,
        }),
      ).toEqual({
        color: "int",
        attributes: ["int"],
        isHybrid: false,
        isLineage: true,
      });
    });
  });

  describe("getGemSocketColorLabel", () => {
    it("returns localized attribute labels for en and de", () => {
      expect(getGemSocketColorLabel("str", "en")).toBe("Strength");
      expect(getGemSocketColorLabel("str", "de")).toBe("Stärke");
      expect(getGemSocketColorLabel("strInt", "en")).toBe("Str / Int");
      expect(getGemSocketColorLabel("strInt", "de")).toBe("Stä / Int");
      expect(getGemSocketColorLabel("neutral", "de")).toBe("Neutral");
    });
  });

  describe("getGemSocketMonogram", () => {
    it("creates crisp 2-letter monograms and strips Roman numeral stages", () => {
      expect(getGemSocketMonogram("Lunar Assault")).toBe("LA");
      expect(getGemSocketMonogram("Rapid Attacks I")).toBe("RA");
      expect(getGemSocketMonogram("Ice Bite II")).toBe("IB");
      expect(getGemSocketMonogram("Elemental Armament III")).toBe("EA");
      expect(getGemSocketMonogram("Fork")).toBe("FO");
      expect(getGemSocketMonogram("Öl-Schlag")).toBe("ÖS");
      expect(getGemSocketMonogram("   ")).toBe("?");
    });
  });

  describe("normalizeGemIconPath & resolveGemIconUrl", () => {
    it("rewrites .dds paths to normalized relative .webp paths", () => {
      expect(
        normalizeGemIconPath("Art/2DArt/SkillIcons/4k/DruidLunarAssault.dds"),
      ).toBe("Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp");

      expect(
        normalizeGemIconPath("/Art\\2DArt\\SkillIcons\\4k\\FasterAttack.DDS"),
      ).toBe("Art/2DArt/SkillIcons/4k/FasterAttack.webp");

      expect(
        normalizeGemIconPath("Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp"),
      ).toBe("Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp");
    });

    it("rejects placeholder directories, traversal, protocols, and non-icon files", () => {
      expect(normalizeGemIconPath(undefined)).toBeUndefined();
      expect(normalizeGemIconPath("")).toBeUndefined();
      expect(normalizeGemIconPath("4k/")).toBeUndefined();
      expect(normalizeGemIconPath(".webp")).toBeUndefined();
      expect(normalizeGemIconPath("Art/../Secret.dds")).toBeUndefined();
      expect(
        normalizeGemIconPath("https://example.com/icon.webp"),
      ).toBeUndefined();
      expect(normalizeGemIconPath("Art/2DArt/icon.png")).toBeUndefined();
    });

    it("resolves normalized iconPath values against the RePoE PoE 2 base URL", () => {
      expect(
        resolveGemIconUrl("Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp"),
      ).toBe(
        `${GEM_ICON_BASE_URL}Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp`,
      );

      expect(
        resolveGemIconUrl(
          "Art/2DItems/Gems/New/NewSupport/Lineage/MothersWard.dds",
          "https://cdn.example.test/poe2",
        ),
      ).toBe(
        "https://cdn.example.test/poe2/Art/2DItems/Gems/New/NewSupport/Lineage/MothersWard.webp",
      );

      expect(resolveGemIconUrl("4k/")).toBeUndefined();
    });
  });
});
