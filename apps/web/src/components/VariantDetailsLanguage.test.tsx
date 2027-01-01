// @vitest-environment jsdom
import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

describe("details of the variant comparison", () => {
  it("names the supports in the chosen language in every list of the details (#399)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const supportIds = ["Longshot II", "Close Combat I", "Elemental Penetration", "Biting Frost I", "Heavy Swing"].map(
      (name) => POE2_SUPPORTS.find((support) => support.name === name)!.id,
    );
    const build = createEmptyBuildPlan({
      id: "b-details-language",
      name: "Details",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "var-a",
          variants: [{ id: "var-a", name: "A", supportIds }],
        },
      ],
    });
    const renderDetails = (locale: "de" | "en") => {
      const html = renderToStaticMarkup(
        <SupportExplorerWorkbench
          build={build}
          slot={build.skillSlots[0]!}
          skill={shred}
          skills={POE2_SKILLS}
          supports={POE2_SUPPORTS}
          locale={locale}
          messages={getUiMessages(locale)}
          onBackToMacroBoard={() => {}}
          onSelectSlot={() => {}}
          onUpdateSlotSupports={() => {}}
        />,
      );
      const container = document.createElement("div");
      container.innerHTML = html;
      return container.querySelector('[data-testid="variant-details-panel-var-a"]')!.textContent!;
    };

    const de = renderDetails("de");
    const en = renderDetails("en");
    for (const id of supportIds) {
      const { localizedName } = POE2_SUPPORTS.find((support) => support.id === id)!;
      expect(en).toContain(`${localizedName.en}:`);
      expect(en).not.toContain(`${localizedName.de}:`);
      expect(de).toContain(`${localizedName.de}:`);
      expect(de).not.toContain(`${localizedName.en}:`);
    }
    expect(en).toContain("cond.");
    expect(de).toContain("bed.");
    expect(de).not.toContain("cond.");
  });
});
