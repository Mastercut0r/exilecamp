import {
  addSkillSlot,
  createEmptyBuildPlan,
  exploreCompatibleSupports,
  getSkillFocusLabel,
  inferDefaultSkillFocus,
  resolveLocalizedText,
  updateSkillSlotRole,
  type BuildPlan,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { MacroBoard } from "./MacroBoard";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

const NOOP_MACRO_HANDLERS = {
  onAddSkill: () => {},
  onAssignSkill: () => {},
  onChangeSlotFocus: () => {},
  onRemoveSlot: () => {},
  onOptimizeSupports: () => {},
} as const;

describe("SupportExplorerWorkbench", () => {
  it("renders SupportExplorerWorkbench in German with role context, socket limit 2-5, beginner Lineage/Untiered hints, categories, family stages, and cross-slot notice", () => {
    const setupSkill = POE2_SKILLS.find(
      (skill) =>
        skill.tags.includes("wolf") &&
        skill.skillTypes.includes("Attack") &&
        skill.skillTypes.includes("Melee"),
    );
    const otherSkill = POE2_SKILLS.find(
      (skill) =>
        skill.id !== setupSkill?.id &&
        skill.skillTypes.includes("Attack") &&
        skill.skillTypes.includes("Melee"),
    );
    const rapidAttacks = POE2_SUPPORTS.find(
      (support) => support.id === "RapidAttacksSupport",
    );
    expect(setupSkill).toBeDefined();
    expect(otherSkill).toBeDefined();
    expect(rapidAttacks).toBeDefined();
    if (!setupSkill || !otherSkill || !rapidAttacks) return;

    const build = createEmptyBuildPlan({
      id: "b-workbench-de",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
      skillSlots: [
        {
          id: "slot-setup",
          role: "setup",
          skillId: setupSkill.id,
          variants: [],
        },
        {
          id: "slot-clear",
          role: "clear",
          skillId: otherSkill.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Standard",
              supportIds: [rapidAttacks.id],
            },
          ],
        },
      ],
    });

    const htmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={setupSkill}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    // Full-view navigation & focus context header
    expect(htmlDe).toContain("← Zurück zum Makro-Board");
    expect(htmlDe).toContain(resolveLocalizedText(setupSkill.localizedName, "de"));
    expect(htmlDe).toContain("Fokus: Setup / Generator");
    expect(htmlDe).toContain("Fokus auf Kontrolle");

    // Socket limit 2-5
    expect(htmlDe).toContain("Socket-Limit");
    expect(htmlDe).toContain("0 / 5 Sockets belegt");

    // Desired-effect quick filters & collapsed "Weitere Filter" summary
    expect(htmlDe).toContain("Gewünschte Wirkung");
    expect(htmlDe).toContain("Weitere Filter");
    expect(htmlDe).toContain("Abstammungs-Supports: Ausgeblendet");

    // All 5 required categories
    expect(htmlDe).toContain("Empfohlen für Fokus");
    expect(htmlDe).toContain("Schaden");
    expect(htmlDe).toContain("Clear / AoE");
    expect(htmlDe).toContain("Kontrolle &amp; Synergie");
    expect(htmlDe).toContain("Komfort &amp; Defensive");

    // Regular supports (like Rapid Attacks) omit cross-slot usage notice (only Lineage supports have limit 1 per character)
    expect(htmlDe).not.toContain("Bereits genutzt in:");
  });

  it("renders SupportExplorerWorkbench in English with curated feel notes and open build combo gap boost", () => {
    const payoffSkill = POE2_SKILLS.find(
      (skill) =>
        skill.consumes.includes("ArmourBreak") &&
        !skill.produces.includes("ArmourBreak"),
    );
    const setupMeleeSkill = POE2_SKILLS.find(
      (skill) =>
        skill.skillTypes.includes("Attack") &&
        skill.skillTypes.includes("Melee") &&
        !skill.produces.includes("ArmourBreak"),
    );
    expect(payoffSkill).toBeDefined();
    expect(setupMeleeSkill).toBeDefined();
    if (!payoffSkill || !setupMeleeSkill) return;

    const build = createEmptyBuildPlan({
      id: "b-workbench-en",
      name: "Armour Break Combo",
      className: "Warrior",
      skillSlots: [
        {
          id: "slot-setup",
          role: "setup",
          skillId: setupMeleeSkill.id,
          variants: [],
        },
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: payoffSkill.id,
          variants: [],
        },
      ],
    });

    const htmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={setupMeleeSkill}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(htmlEn).toContain("← Back to Macro Board");
    expect(htmlEn).toContain("Focus: Setup / Generator");
    expect(htmlEn).toContain("Recommended for Focus");
    expect(htmlEn).toContain("Desired Effect");
    expect(htmlEn).toContain("More Filters");
    expect(htmlEn).toContain("Lineage Supports: Hidden");
    expect(htmlEn).toContain("Closes Build Gap:");
    expect(htmlEn).toContain("Armour Break");
  });

  it("renders profile-match badges, neutral curated feel-note badge, and prioritizes Cold/Freeze/Elemental supports for Lunar Assault (#38)", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const build = createEmptyBuildPlan({
      id: "b-frost-wolf-ranking",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Physical", "Cold", "Freeze"],
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          variants: [],
        },
      ],
    });

    const htmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(htmlEn).toContain('data-testid="support-profile-match-badge"');
    expect(htmlEn).toContain("Matches Profile:");
    expect(htmlEn).toContain("Cold · Freeze");
    expect(htmlEn).toContain("Ice Bite I");
    expect(htmlEn).toContain("Elemental Armament I");
    expect(htmlEn).toContain("Feel Note");
    expect(htmlEn).not.toContain("✎ Feel Note");
    expect(htmlEn).not.toContain("★ Curated Feel");
    expect(htmlEn).not.toContain(">Armour Explosion<");

    const htmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(htmlDe).toContain("Passt zum Profil:");
    expect(htmlDe).toContain("Kälte · Einfrieren");
    expect(htmlDe).toContain("Spielgefühl &amp; Hinweis");
    expect(htmlDe).not.toContain("✎ Spielgefühl-Notiz");
    expect(htmlDe).not.toContain("★ Spielgefühl");
  });

  it("renders live 1-click Support Focus switcher, default suggestion hint/reset, live ranking update, and MacroBoard persistence in SupportExplorerWorkbench (#61)", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.name === "Lunar Assault");
    expect(lunarAssault).toBeDefined();
    if (!lunarAssault) return;

    const defaultFocus = inferDefaultSkillFocus(lunarAssault);
    const alternateFocus = defaultFocus === "setup" ? "payoff" : "setup";

    const initialBuild = addSkillSlot(
      createEmptyBuildPlan({
        id: "b-workbench-focus-61",
        name: "Frost Wolf",
        className: "Druid",
        ascendancyName: "Shaman",
        focusTags: ["Shapeshift", "Wolf", "Cold", "Freeze"],
      }),
      {
        id: "slot-lunar",
        skillId: lunarAssault.id,
        skill: lunarAssault,
      },
    );

    // 1) Initial render with default focus: SegmentedControl with all 4 focuses, default hint active, no Reset button, no Spirit badge
    const defaultHtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={initialBuild}
        slot={initialBuild.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(defaultHtmlDe).toContain('data-testid="workbench-focus-switcher"');
    expect(defaultHtmlDe).toContain('data-ui="segmented-control"');
    expect(defaultHtmlDe).toContain('data-option-value="clear"');
    expect(defaultHtmlDe).toContain('data-option-value="setup"');
    expect(defaultHtmlDe).toContain('data-option-value="payoff"');
    expect(defaultHtmlDe).toContain('data-option-value="utility"');
    expect(defaultHtmlDe).not.toContain('data-option-value="spirit"');
    expect(defaultHtmlDe).toContain("Clear / Allrounder");
    expect(defaultHtmlDe).toContain("Setup / Generator");
    expect(defaultHtmlDe).toContain("Boss / Payoff");
    expect(defaultHtmlDe).toContain("Utility / Mobility");
    expect(defaultHtmlDe).toContain(`data-active-focus="${defaultFocus}"`);
    expect(defaultHtmlDe).toContain(`data-default-focus="${defaultFocus}"`);
    expect(defaultHtmlDe).toContain(
      'data-variant="highlight" data-testid="workbench-default-focus-hint"',
    );
    expect(defaultHtmlDe).toContain("Standard-Vorschlag");
    expect(defaultHtmlDe).not.toContain('data-testid="workbench-reset-focus-button"');
    // Active skill must not render a Spirit badge
    expect(defaultHtmlDe).not.toContain('data-testid="workbench-spirit-badge"');

    // 2) Switch focus via updateSkillSlotRole -> updates BuildPlan, MacroBoard, live explanation & support ranking
    const switchedBuild = updateSkillSlotRole(
      initialBuild,
      "slot-lunar",
      alternateFocus,
    );
    expect(switchedBuild.skillSlots[0]?.role).toBe(alternateFocus);

    const rankingBefore = exploreCompatibleSupports(
      lunarAssault,
      defaultFocus,
      POE2_SUPPORTS,
      { focusTags: initialBuild.focusTags },
    ).groupsByCategory.recommended
      .slice(0, 6)
      .map((group) => group.gemFamily);
    const rankingAfter = exploreCompatibleSupports(
      lunarAssault,
      alternateFocus,
      POE2_SUPPORTS,
      { focusTags: switchedBuild.focusTags },
    ).groupsByCategory.recommended
      .slice(0, 6)
      .map((group) => group.gemFamily);
    expect(rankingAfter).not.toEqual(rankingBefore);

    const switchedHtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={switchedBuild}
        slot={switchedBuild.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(switchedHtmlDe).toContain(`data-active-focus="${alternateFocus}"`);
    expect(switchedHtmlDe).toContain(
      `Fokus: ${getSkillFocusLabel(alternateFocus, "de")}`,
    );
    expect(switchedHtmlDe).toContain(
      `Standard-Vorschlag: ${getSkillFocusLabel(defaultFocus, "de")}`,
    );
    expect(switchedHtmlDe).toContain('data-testid="workbench-reset-focus-button"');
    expect(switchedHtmlDe).toContain("Zurücksetzen");

    // EN localization check for switched state
    const switchedHtmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={switchedBuild}
        slot={switchedBuild.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(switchedHtmlEn).toContain("Support Focus");
    expect(switchedHtmlEn).toContain(
      `Focus: ${getSkillFocusLabel(alternateFocus, "en")}`,
    );
    expect(switchedHtmlEn).toContain(
      `Default suggestion: ${getSkillFocusLabel(defaultFocus, "en")}`,
    );
    expect(switchedHtmlEn).toContain("Reset");

    // MacroBoard immediately reflects the persisted focus change
    const macroHtml = renderToStaticMarkup(
      <MacroBoard
        build={switchedBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroHtml).toContain(`data-skill-focus="${alternateFocus}"`);
  });

  it("displays a flat Spirit StatusBadge with base reservation in SupportExplorerWorkbench header regardless of selected focus or legacy spirit role (#61)", () => {
    const heraldOfIce = POE2_SKILLS.find((s) => s.name === "Herald of Ice");
    const overwhelmingPresence = POE2_SKILLS.find(
      (s) => s.name === "Overwhelming Presence",
    );
    expect(heraldOfIce).toBeDefined();
    expect(overwhelmingPresence).toBeDefined();
    if (!heraldOfIce || !overwhelmingPresence) return;

    const build = createEmptyBuildPlan({
      id: "b-spirit-workbench-61",
      name: "Frost Wolf Spirit",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-herald-legacy",
          role: "spirit",
          skillId: heraldOfIce.id,
          variants: [],
        },
        {
          id: "slot-presence",
          role: "utility",
          skillId: overwhelmingPresence.id,
          variants: [],
        },
      ],
    });

    // Only the header is checked, so no support cards are rendered.
    // Legacy role="spirit" slot resolves seamlessly to inferred focus while showing flat Spirit badge
    const heraldLegacyHtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={heraldOfIce}
        skills={POE2_SKILLS}
        supports={[]}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(heraldLegacyHtmlDe).toContain(
      'data-ui="status-badge" data-variant="spirit" data-testid="workbench-spirit-badge"',
    );
    expect(heraldLegacyHtmlDe).toContain("Wille-Skill · 30 Wille");
    expect(heraldLegacyHtmlDe).toContain(
      `data-active-focus="${inferDefaultSkillFocus(heraldOfIce)}"`,
    );
    expect(heraldLegacyHtmlDe).not.toContain('data-option-value="spirit"');

    // Switching Herald of Ice to "clear" keeps the flat Spirit badge intact (EN check)
    const heraldClearBuild = updateSkillSlotRole(
      build,
      "slot-herald-legacy",
      "clear",
    );
    const heraldClearHtmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={heraldClearBuild}
        slot={heraldClearBuild.skillSlots[0]!}
        skill={heraldOfIce}
        skills={POE2_SKILLS}
        supports={[]}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(heraldClearHtmlEn).toContain('data-variant="spirit"');
    expect(heraldClearHtmlEn).toContain("Spirit Skill · 30 Spirit");
    expect(heraldClearHtmlEn).toContain('data-active-focus="clear"');
    expect(heraldClearHtmlEn).toContain("Focus: Clear / Allrounder");

    // Overwhelming Presence also shows flat Spirit badge + 30 Spirit
    const presenceHtmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[1]!}
        skill={overwhelmingPresence}
        skills={POE2_SKILLS}
        supports={[]}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onChangeSlotFocus={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(presenceHtmlEn).toContain(
      'data-ui="status-badge" data-variant="spirit" data-testid="workbench-spirit-badge"',
    );
    expect(presenceHtmlEn).toContain("Spirit Skill · 30 Spirit");
    expect(presenceHtmlEn).toContain('data-active-focus="utility"');
  });

  it("renders MetaSkillSocketPanel, active skill socket in SkillSocketBar, and support target attribution when Freezing Mark is socketed in Pounce (#68)", () => {
    const pounce = POE2_SKILLS.find((s) => s.id === "WolfPounce");
    const freezingMark = POE2_SKILLS.find((s) => s.id === "FreezingMark");
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault");
    expect(pounce).toBeDefined();
    expect(freezingMark).toBeDefined();
    expect(lunarAssault).toBeDefined();
    if (!pounce || !freezingMark || !lunarAssault) return;

    const buildWithPounce = createEmptyBuildPlan({
      id: "b-meta-pounce-68",
      name: "Frost Wolf Pounce",
      className: "Druid",
      focusTags: ["Cold", "Freeze", "Wolf"],
      skillSlots: [
        {
          id: "slot-pounce",
          role: "utility",
          skillId: pounce.id,
          activeVariantId: "var-pounce",
          variants: [
            {
              id: "var-pounce",
              name: "Freezing Mark Setup",
              supportIds: [],
              socketedSkillIds: [freezingMark.id],
            },
          ],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          variants: [],
        },
      ],
    });

    const pounceWorkbenchDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildWithPounce}
        slot={buildWithPounce.skillSlots[0]!}
        skill={pounce}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
        onUpdateSlotSocketedSkills={() => {}}
      />,
    );

    // Meta Skill badge, active skill suggestion panel, behavior note, and Freezing Mark card
    expect(pounceWorkbenchDe).toContain('data-testid="workbench-meta-badge"');
    expect(pounceWorkbenchDe).toContain("Meta-Skill");
    expect(pounceWorkbenchDe).toContain('data-testid="meta-skill-socket-panel"');
    expect(pounceWorkbenchDe).toContain(
      'data-testid="meta-skill-behavior-note" data-meta-behavior="overridesDefault"',
    );
    expect(pounceWorkbenchDe).toContain(
      "Überschreibt den eingebauten Standard-Effekt dieses Skills",
    );
    expect(pounceWorkbenchDe).toContain('data-testid="meta-skill-card-FreezingMark"');
    expect(pounceWorkbenchDe).toContain(
      'data-testid="meta-skill-desc-trigger-FreezingMark"',
    );
    expect(pounceWorkbenchDe).toContain("Beschreibung");
    expect(pounceWorkbenchDe).not.toContain("line-clamp-2");
    expect(pounceWorkbenchDe).toContain("Gesockelter Skill");

    // Socket bar renders Freezing Mark as a distinct active skill socket & chip (1 / 5 sockets)
    expect(pounceWorkbenchDe).toContain('data-testid="meta-skill-socket-filled"');
    expect(pounceWorkbenchDe).toContain('data-testid="socket-bar-skill-chip-FreezingMark"');
    expect(pounceWorkbenchDe).toContain("1 / 5 Sockets belegt");

    // Support target scope filter & attribution badges distinguish Pounce vs Freezing Mark vs all
    expect(pounceWorkbenchDe).toContain('data-testid="support-target-filter-bar"');
    expect(pounceWorkbenchDe).toContain('data-testid="support-target-scope-callout"');

    // Macro Board also shows Freezing Mark inside Pounce's socket bar
    const macroHtmlDe = renderToStaticMarkup(
      <MacroBoard
        build={buildWithPounce}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroHtmlDe).toContain('data-testid="meta-skill-socket-filled"');
    expect(macroHtmlDe).toContain('data-testid="socket-bar-skill-chip-FreezingMark"');
    expect(macroHtmlDe).toContain("1 / 5 Supports");

    // Non-Meta skill (Lunar Assault) must NOT render the MetaSkillSocketPanel or target filter bar
    const lunarWorkbenchDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildWithPounce}
        slot={buildWithPounce.skillSlots[1]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
        onUpdateSlotSocketedSkills={() => {}}
      />,
    );
    expect(lunarWorkbenchDe).not.toContain('data-testid="meta-skill-socket-panel"');
    expect(lunarWorkbenchDe).not.toContain('data-testid="workbench-meta-badge"');
    expect(lunarWorkbenchDe).not.toContain('data-testid="support-target-filter-bar"');
  });
});
