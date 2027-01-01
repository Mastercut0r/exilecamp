import {
  analyzeMacroCombos,
  createEmptyBuildPlan,
  lookupMechanicKeyword,
  MECHANIC_TAGS,
  type BuildPlan,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_KEYWORDS } from "virtual:poe2-keywords";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import {
  getIngameKeywordIndex,
  IngameKeywordBadge,
  IngameKeywordText,
  IngameKeywordTooltipCard,
} from "./IngameKeywordTooltip";
import { ComboLoopView } from "./ComboLoopView";
import { SkillSlotCard } from "./SkillSlotCard";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";
import { TopDownSkillPickerModal } from "./TopDownSkillPickerModal";

describe("IngameKeywordTooltip & app view integration", () => {
  it("loads the generated PoE 2 keywords dataset via virtual module covering all mechanics", () => {
    const index = getIngameKeywordIndex();
    expect(POE2_KEYWORDS.length).toBeGreaterThanOrEqual(100);
    expect(index.size).toBe(POE2_KEYWORDS.length);

    for (const mechanic of MECHANIC_TAGS) {
      expect(
        lookupMechanicKeyword(mechanic, index, "en"),
        `Missing ingame keyword for mechanic "${mechanic}"`,
      ).toBeDefined();
    }
  });

  it("renders official EN and DE PoE 2 explanations without raw bracket markup", () => {
    const enHtml = renderToStaticMarkup(
      <IngameKeywordBadge
        mechanic="Freeze"
        locale="en"
        messages={getUiMessages("en")}
        defaultOpen
      >
        Freeze
      </IngameKeywordBadge>,
    );

    expect(enHtml).toContain('role="tooltip"');
    expect(enHtml).toContain("aria-describedby=");
    expect(enHtml).toContain("border-dotted");
    expect(enHtml).toContain("ui-popover-frame");
    expect(enHtml).toContain("font-display");
    expect(enHtml).toContain('data-testid="ingame-keyword-card-Freeze"');
    expect(enHtml).toContain('data-testid="ingame-keyword-ref-Ailments"');
    expect(enHtml).toContain("Click highlighted terms for details");
    expect(enHtml).not.toContain("[Ailments|");
    expect(enHtml).not.toContain("[Cold]");

    const deHtml = renderToStaticMarkup(
      <IngameKeywordBadge
        mechanic="Freeze"
        locale="de"
        messages={getUiMessages("de")}
        defaultOpen
      >
        Einfrieren
      </IngameKeywordBadge>,
    );

    // Official German keyword term & explanation are shown in DE UI
    expect(deHtml).toContain('data-testid="ingame-keyword-card-Freeze"');
    expect(deHtml).toContain("Einfrieren");
    expect(deHtml).toContain("Begriffe anklicken für Details");
    expect(deHtml).not.toContain("[Ailments|");
  });

  it("renders drill-down breadcrumb and back button when inspecting a referenced keyword", () => {
    const index = getIngameKeywordIndex();
    const freeze = lookupMechanicKeyword("Freeze", index, "de")!;

    const drilledHtml = renderToStaticMarkup(
      <IngameKeywordTooltipCard
        rootKeyword={freeze}
        locale="de"
        messages={getUiMessages("de")}
        initialDrillStack={["Freeze", "Ailments"]}
      />,
    );

    expect(drilledHtml).toContain('data-testid="ingame-keyword-card-Ailments"');
    expect(drilledHtml).toContain('data-keyword-depth="2"');
    expect(drilledHtml).toContain('data-testid="ingame-keyword-back-button"');
    expect(drilledHtml).toContain("Einfrieren ›");
    expect(drilledHtml).not.toContain("[Debuff|");
  });

  it("renders inline keyword triggers inside prose and falls back to plain text without matches", () => {
    const deHtml = renderToStaticMarkup(
      <IngameKeywordText
        text="Verursacht mehr Schaden bei Zielen mit niedrigem Leben und gewährt Wache."
        locale="de"
        messages={getUiMessages("de")}
      />,
    );
    expect(deHtml).toContain('data-testid="inline-keyword-trigger-LowLife"');
    expect(deHtml).toContain('data-testid="inline-keyword-trigger-Guard"');
    expect(deHtml).toContain("border-dotted");
    expect(deHtml).toContain("niedrigem Leben");

    const plainHtml = renderToStaticMarkup(
      <IngameKeywordText
        text="Supports any Skill that Hits."
        locale="en"
        messages={getUiMessages("en")}
      />,
    );
    expect(plainHtml).toBe("Supports any Skill that Hits.");
    expect(plainHtml).not.toContain("<button");
  });

  it("falls back cleanly to a plain span when a tag has no PoE 2 keyword definition", () => {
    const html = renderToStaticMarkup(
      <IngameKeywordBadge
        tag="repeatable"
        locale="en"
        messages={getUiMessages("en")}
        className="custom-tag"
      >
        Repeatable
      </IngameKeywordBadge>,
    );

    expect(html).toContain("<span");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("border-dotted");
  });

  it("wires ingame keyword tooltips into SkillSlotCard, MacroComboOverview, TopDownSkillPickerModal, and SupportExplorerWorkbench", () => {
    const skillsById = new Map(POE2_SKILLS.map((s) => [s.id, s]));
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault");
    const moltenCrash = POE2_SKILLS.find((s) => s.id === "MoltenCrash");
    expect(lunarAssault).toBeDefined();
    expect(moltenCrash).toBeDefined();

    const basePlan = createEmptyBuildPlan({
      id: "kw-test-build",
      name: "Frost Bear Test",
      className: "Druid",
      focusTags: ["shapeshift", "cold"],
    });
    const plan: BuildPlan = {
      ...basePlan,
      skillSlots: [
        {
          id: "slot-setup",
          role: "setup",
          skillId: lunarAssault!.id,
          variants: [],
        },
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: moltenCrash!.id,
          variants: [],
        },
      ],
    };

    const analysis = analyzeMacroCombos(plan, {
      skills: POE2_SKILLS,
      supports: POE2_SUPPORTS,
    });
    const setupResolved = analysis.slots.find((s) => s.slotId === "slot-setup");
    expect(setupResolved).toBeDefined();

    // 1. SkillSlotCard: skill tags (e.g. Cold, Shapeshift) + Produces mechanics (Chill, Freeze)
    const slotCardHtml = renderToStaticMarkup(
      <SkillSlotCard
        build={plan}
        slot={plan.skillSlots[0]!}
        skill={lunarAssault}
        skillsById={skillsById}
        supportsById={supportsById}
        comboSummary={{
          resolved: setupResolved!,
          outgoingLinks: [],
          incomingLinks: [],
          passiveLinks: [],
          missingMechanics: new Set(),
        }}
        locale="de"
        messages={getUiMessages("de")}
        onPickSkill={() => {}}
        onChangeFocus={() => {}}
        onRemoveSlot={() => {}}
        onOptimizeSupports={() => {}}
      />,
    );
    expect(slotCardHtml).toContain('data-testid="ingame-keyword-trigger-Cold"');
    expect(slotCardHtml).toContain(
      'data-testid="ingame-keyword-trigger-Shapeshift"',
    );
    expect(slotCardHtml).toContain('data-testid="ingame-keyword-trigger-Freeze"');
    expect(slotCardHtml).toContain('data-testid="ingame-keyword-trigger-Chill"');

    // 2. ComboLoopView: missing Rage mechanic tooltip
    const overviewHtml = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={skillsById}
        supportsById={supportsById}
        locale="en"
        messages={getUiMessages("en")}
        onQuickAddSetupSkill={() => {}}
        onOpenSupportLabForSlot={() => {}}
        onGoToMacroBoard={() => {}}
      />,
    );
    expect(overviewHtml).toContain('data-testid="ingame-keyword-trigger-Rage"');

    // 3. SupportExplorerWorkbench: skill tags + open build gap banner mechanic tooltip
    const workbenchHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={plan}
        slot={plan.skillSlots[0]!}
        skill={lunarAssault!}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(workbenchHtml).toContain('data-testid="ingame-keyword-trigger-Cold"');
    expect(workbenchHtml).toContain(
      'data-testid="ingame-keyword-trigger-Shapeshift"',
    );

    // 4. TopDownSkillPickerModal: works role-free with focus tags and no nested <button>
    const pickerHtml = renderToStaticMarkup(
      <TopDownSkillPickerModal
        focusTags={["cold", "shapeshift"]}
        skills={POE2_SKILLS}
        locale="en"
        messages={getUiMessages("en")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    );
    expect(pickerHtml).toContain("Add Skill");
  });
});
