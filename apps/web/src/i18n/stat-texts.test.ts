import { describe, expect, it } from "vitest";
import { describeReason } from "./passive-planner";
import { quoteStatText } from "./stat-texts";

const german = { "while Surrounded": "während [Surrounded|umzingelt]" };

describe("quoteStatText (#207)", () => {
  it("quotes German without the marks, and English without a counterpart", () => {
    expect(quoteStatText("while Surrounded", "de", german)).toBe("„während umzingelt“");
    expect(quoteStatText("while surrounded", "de", german)).toBe("„während umzingelt“");
    expect(quoteStatText("while Moving", "de", german)).toBe("„while Moving“");
    expect(quoteStatText("while Surrounded", "de", undefined)).toBe("„while Surrounded“");
    expect(quoteStatText("while Surrounded", "en", german)).toBe("“while Surrounded”");
  });

  it("is used for the conditions on the cards", () => {
    const reason = { code: "verdict.atTimes", params: { condition: "while Surrounded" } } as const;
    const describeIn = (locale: "de" | "en") =>
      describeReason(reason, { locale, skillNames: [], germanStatTexts: german });
    expect(describeIn("de")).toBe("Wirkt nur bedingt: „während umzingelt“.");
    expect(describeIn("en")).toBe("Only works conditionally: “while Surrounded”.");
  });
});
