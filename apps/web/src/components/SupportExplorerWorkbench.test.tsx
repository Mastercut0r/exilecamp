// @vitest-environment jsdom
import {
  addSkillSlot,
  createEmptyBuildPlan,
  exploreCompatibleSupports,
  getSkillFocusLabel,
  inferDefaultSkillFocus,
  resolveLocalizedText,
  updateSkillSlotRole,
  type BuildPlan,
  type BuildSkillSlot,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    expect(htmlDe).toContain("Lineage-Supports: Ausgeblendet");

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

    // Legacy role="spirit" slot resolves seamlessly to inferred focus while showing flat Spirit badge
    const heraldLegacyHtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={heraldOfIce}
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
    expect(heraldLegacyHtmlDe).toContain(
      'data-ui="status-badge" data-variant="spirit" data-testid="workbench-spirit-badge"',
    );
    expect(heraldLegacyHtmlDe).toContain("Spirit-Skill · 30 Spirit");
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
        supports={POE2_SUPPORTS}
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
        supports={POE2_SUPPORTS}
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

describe("SupportExplorerWorkbench cross-category search & stage preview (#146)", () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  let root: ReturnType<typeof createRoot> | undefined;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = undefined;
    }
    host.remove();
  });

  function setInputValue(input: HTMLInputElement, value: string) {
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    act(() => {
      valueSetter?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  function clickButton(button: HTMLButtonElement | null | undefined) {
    expect(button).toBeTruthy();
    act(() => {
      button?.click();
    });
  }

  function supportsByFamilies(...families: readonly string[]) {
    const allowed = new Set(families);
    return POE2_SUPPORTS.filter((support) => allowed.has(support.gemFamily));
  }

  function mountWorkbench(params: {
    readonly build: BuildPlan;
    readonly slot: BuildSkillSlot;
    readonly skill: SkillDefinition;
    readonly locale: SupportedLocale;
    readonly catalog?: typeof POE2_SUPPORTS;
    readonly onUpdateSlotSupports?: ReturnType<typeof vi.fn>;
    readonly onChangeSlotFocus?: ReturnType<typeof vi.fn>;
    readonly onUpdateSlotSocketedSkills?: ReturnType<typeof vi.fn>;
  }) {
    if (!host.isConnected) {
      document.body.append(host);
    }
    if (!root) {
      root = createRoot(host);
    }
    act(() => {
      root!.render(
        <SupportExplorerWorkbench
          build={params.build}
          slot={params.slot}
          skill={params.skill}
          skills={POE2_SKILLS}
          supports={params.catalog ?? POE2_SUPPORTS}
          locale={params.locale}
          messages={getUiMessages(params.locale)}
          onBackToMacroBoard={() => {}}
          onSelectSlot={() => {}}
          onChangeSlotFocus={params.onChangeSlotFocus ?? (() => {})}
          onUpdateSlotSupports={params.onUpdateSlotSupports ?? (() => {})}
          onUpdateSlotSocketedSkills={params.onUpdateSlotSocketedSkills}
        />,
      );
    });
  }

  function getCategoryTab(value: string): HTMLButtonElement | null {
    return host.querySelector<HTMLButtonElement>(
      `[data-testid="support-category-tabs"] button[data-option-value="${value}"]`,
    );
  }

  function getSupportSearchInput(): HTMLInputElement {
    const input = host.querySelector<HTMLInputElement>('input[type="search"]');
    expect(input).toBeTruthy();
    return input!;
  }

  function getSupportCards(): HTMLElement[] {
    return [
      ...host.querySelectorAll<HTMLElement>('article[data-ui="surface-card"]'),
    ];
  }

  function getRenderedCardHeadings(): string[] {
    return getSupportCards().map(
      (card) => card.querySelector<HTMLElement>("h4")?.textContent?.trim() ?? "",
    );
  }

  it("shows All matches tab when searching, narrows by chosen category, restores pre-search tab on clear/whitespace, and resets on slot switch", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const lunarAssault = POE2_SKILLS.find(
      (skill) => skill.id === "LunarAssault",
    )!;
    const onUpdateSlotSupports = vi.fn();
    const onChangeSlotFocus = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-search-tabs-146",
      name: "Shred Test",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [{ id: "v-1", name: "Standard", supportIds: [] }],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "v-2",
          variants: [{ id: "v-2", name: "Standard", supportIds: [] }],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });

    // Initially no "Alle Treffer" tab; select "Schaden" before starting search
    expect(getCategoryTab("all")).toBeNull();
    clickButton(getCategoryTab("damage"));
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // Expand "Weitere Filter" and activate Tier 1, 2, 3 (matching repro)
    clickButton(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="more-filters-toggle"]',
      ),
    );
    const toggleChips = [...host.querySelectorAll<HTMLButtonElement>("button")];
    for (const tierLabel of ["Tier 1", "Tier 2", "Tier 3"]) {
      const chip = toggleChips.find(
        (button) => button.textContent?.trim() === tierLabel,
      );
      clickButton(chip);
    }

    // Pure whitespace does not activate "Alle Treffer"
    const searchInput = getSupportSearchInput();
    setInputValue(searchInput, "   ");
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // Searching "Rage I" shows & activates "Alle Treffer" with unique family count and puts Rausch I first
    setInputValue(searchInput, "Rage I");
    const allTab = getCategoryTab("all");
    expect(allTab).toBeTruthy();
    expect(allTab?.getAttribute("aria-pressed")).toBe("true");
    expect(allTab?.textContent).toContain("Alle Treffer");
    const expectedCount = exploreCompatibleSupports(
      shred,
      "payoff",
      POE2_SUPPORTS,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        searchQuery: "Rage I",
        locale: "de",
      },
    ).totalCompatibleFamilies;
    expect(allTab?.textContent).toContain(String(expectedCount));
    expect(getRenderedCardHeadings()[0]).toBe("Rausch I");

    // Deliberately choosing a category narrows the active search
    clickButton(getCategoryTab("recommended"));
    expect(getCategoryTab("recommended")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    const recommendedCount = exploreCompatibleSupports(
      shred,
      "payoff",
      POE2_SUPPORTS,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        searchQuery: "Rage I",
        locale: "de",
      },
    ).categoryCounts.recommended;
    expect(recommendedCount).toBeLessThan(expectedCount);
    expect(getRenderedCardHeadings()).toHaveLength(recommendedCount);
    // Since #148, Rage I is a directly usable melee Rage source and qualifies for Recommended,
    // while non-recommended full-text hits (e.g. Enduring Impact) are filtered out.
    expect(getRenderedCardHeadings()).toContain("Rausch I");

    // Choosing a category with zero hits shows empty state with quick jump back to "Alle Treffer"
    clickButton(getCategoryTab("clearAoe"));
    expect(getRenderedCardHeadings()).toEqual([]);
    expect(host.textContent).toContain(`Alle Treffer (${expectedCount})`);

    // Whitespace-only query restores pre-search tab ("damage") and hides "Alle Treffer"
    setInputValue(searchInput, "   ");
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // Search again, then clear via empty string -> restores "damage"
    setInputValue(searchInput, "Wut");
    expect(getCategoryTab("all")?.getAttribute("aria-pressed")).toBe("true");
    expect(getRenderedCardHeadings()).toContain("Rausch I");
    setInputValue(searchInput, "");
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // Switching to another slot while searching resets to normal initial state ("recommended")
    setInputValue(searchInput, "Rage I");
    expect(getCategoryTab("all")?.getAttribute("aria-pressed")).toBe("true");
    mountWorkbench({
      build,
      slot: build.skillSlots[1]!,
      skill: lunarAssault,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("recommended")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(getSupportSearchInput().value).toBe("");

    // None of the search/tab interactions mutated sockets or focus
    expect(onUpdateSlotSupports).not.toHaveBeenCalled();
    expect(onChangeSlotFocus).not.toHaveBeenCalled();
  });

  it("updates an already-rendered card preview to Rage III / Rausch III while keeping the socketed stage visible and untouched", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const onUpdateSlotSupports = vi.fn();
    const onChangeSlotFocus = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-stage-preview-146",
      name: "Stage Preview",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Standard",
              supportIds: ["RageSupport"],
            },
          ],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });

    const searchInput = getSupportSearchInput();

    // First render the Rage card via "Rage" showing already-socketed stage I
    setInputValue(searchInput, "Rage");
    expect(getRenderedCardHeadings()[0]).toBe("Rausch I");
    const rageCard = getSupportCards()[0];
    expect(rageCard?.getAttribute("data-variant")).toBe("socketed");

    // Now narrow the search to "Rausch III" on the ALREADY-RENDERED card -> previews stage III
    setInputValue(searchInput, "Rausch III");
    expect(getRenderedCardHeadings()[0]).toBe("Rausch III");
    const updatedRageCard = getSupportCards()[0];
    expect(updatedRageCard?.getAttribute("data-variant")).toBe("socketed");

    const stageThreeButton = updatedRageCard?.querySelector<HTMLButtonElement>(
      'button[data-option-value="RageSupportThree"]',
    );
    const stageOneButton = updatedRageCard?.querySelector<HTMLButtonElement>(
      'button[data-option-value="RageSupport"]',
    );
    expect(stageThreeButton?.getAttribute("aria-pressed")).toBe("true");
    expect(stageOneButton?.querySelector('[data-indicator="jade"]')).toBeTruthy();
    expect(updatedRageCard?.textContent).toContain("Wechseln auf III");

    // Also verify English "Rage III" in EN locale updates preview cleanly
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "en",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });
    setInputValue(getSupportSearchInput(), "Rage");
    expect(getRenderedCardHeadings()[0]).toBe("Rage I");
    setInputValue(getSupportSearchInput(), "Rage III");
    expect(getRenderedCardHeadings()[0]).toBe("Rage III");
    expect(
      getSupportCards()[0]?.querySelector(
        'button[data-option-value="RageSupport"] [data-indicator="jade"]',
      ),
    ).toBeTruthy();

    // Clearing restores the card to socketed stage I without any mutations
    setInputValue(getSupportSearchInput(), "");
    expect(getCategoryTab("all")).toBeNull();
    expect(onUpdateSlotSupports).not.toHaveBeenCalled();
    expect(onChangeSlotFocus).not.toHaveBeenCalled();
  });

  it("keeps Meta active-skill search independent from support search (#146)", () => {
    const pounce = POE2_SKILLS.find((skill) => skill.id === "WolfPounce")!;
    const build = createEmptyBuildPlan({
      id: "b-meta-search-146",
      name: "Meta Search",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-pounce",
          role: "utility",
          skillId: pounce.id,
          activeVariantId: "v-1",
          variants: [{ id: "v-1", name: "Standard", supportIds: [] }],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: pounce,
      locale: "en",
      onUpdateSlotSocketedSkills: vi.fn(),
    });

    const searchInputs = [
      ...host.querySelectorAll<HTMLInputElement>('input[type="search"]'),
    ];
    expect(searchInputs.length).toBe(2);
    const metaSearchInput = searchInputs[0]!;
    const supportSearchInput = searchInputs[1]!;

    // Searching in Meta active-skill panel does NOT trigger "All matches" on support tabs
    setInputValue(metaSearchInput, "Freezing Mark");
    expect(getCategoryTab("all")).toBeNull();
    expect(supportSearchInput.value).toBe("");

    // Searching in Support Explorer triggers "All matches" without touching Meta search
    setInputValue(supportSearchInput, "Close Combat");
    expect(getCategoryTab("all")?.getAttribute("aria-pressed")).toBe("true");
    expect(metaSearchInput.value).toBe("Freezing Mark");
  });

  it("renders dynamic desired-effect filters with independent counts, OR union, 0-hit removable active chips, and strict search combination (#147)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const arc = POE2_SKILLS.find((skill) => skill.name === "Arc")!;
    const overwhelmingPresence = POE2_SKILLS.find(
      (skill) => skill.name === "Overwhelming Presence",
    )!;
    const onUpdateSlotSupports = vi.fn();
    const onChangeSlotFocus = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-effects-147",
      name: "Shred Effects",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [{ id: "v-1", name: "Standard", supportIds: [] }],
        },
        {
          id: "slot-arc",
          role: "clear",
          skillId: arc.id,
          activeVariantId: "v-2",
          variants: [{ id: "v-2", name: "Standard", supportIds: [] }],
        },
        {
          id: "slot-presence",
          role: "utility",
          skillId: overwhelmingPresence.id,
          activeVariantId: "v-3",
          variants: [{ id: "v-3", name: "Standard", supportIds: [] }],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });

    const getEffectChip = (effect: string) =>
      host.querySelector<HTMLButtonElement>(
        `[data-testid="desired-effect-chip-${effect}"]`,
      );

    // Shred shows all 3 desired-effect chips with baseline counts (6 / 3 / 1)
    expect(getEffectChip("speed")?.textContent).toContain("Tempo");
    expect(getEffectChip("speed")?.textContent).toContain("6");
    expect(getEffectChip("rageGeneration")?.textContent).toContain(
      "Wut erzeugen",
    );
    expect(getEffectChip("rageGeneration")?.textContent).toContain("3");
    expect(getEffectChip("closeRangeDamage")?.textContent).toContain(
      "Schaden aus nächster Nähe",
    );
    expect(getEffectChip("closeRangeDamage")?.textContent).toContain("1");

    // Activating Tempo opens "Alle Treffer" with 6 families and keeps other effect counts independent
    clickButton(getEffectChip("speed"));
    expect(getCategoryTab("all")?.getAttribute("aria-pressed")).toBe("true");
    expect(getCategoryTab("all")?.textContent).toContain("6");
    expect(getEffectChip("speed")?.textContent).toContain("6");
    expect(getEffectChip("rageGeneration")?.textContent).toContain("3");
    expect(getEffectChip("closeRangeDamage")?.textContent).toContain("1");

    // Activating all three effects yields 9 deduplicated families (OR)
    clickButton(getEffectChip("rageGeneration"));
    clickButton(getEffectChip("closeRangeDamage"));
    expect(getCategoryTab("all")?.textContent).toContain("9");

    // Combining "Rage I" with only "Tempo" must yield 0 hits and keep the active Tempo chip removable
    clickButton(getEffectChip("rageGeneration"));
    clickButton(getEffectChip("closeRangeDamage"));
    setInputValue(getSupportSearchInput(), "Rage I");
    expect(getCategoryTab("all")?.textContent).toContain("0");
    expect(getRenderedCardHeadings()).toEqual([]);
    const speedChipAtZero = getEffectChip("speed");
    expect(speedChipAtZero?.getAttribute("aria-pressed")).toBe("true");
    expect(speedChipAtZero?.disabled).toBe(false);
    expect(speedChipAtZero?.textContent).toContain("0");

    // Removing the 0-hit Tempo chip reveals Rausch I first cleanly
    clickButton(speedChipAtZero);
    expect(getRenderedCardHeadings()[0]).toBe("Rausch I");

    // Irrelevant effects are omitted for Arc (no Close-Range Damage) and Overwhelming Presence (none)
    mountWorkbench({
      build,
      slot: build.skillSlots[1]!,
      skill: arc,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });
    expect(getEffectChip("speed")).toBeTruthy();
    expect(getEffectChip("closeRangeDamage")).toBeNull();

    mountWorkbench({
      build,
      slot: build.skillSlots[2]!,
      skill: overwhelmingPresence,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });
    expect(
      host.querySelector('[data-testid="desired-effects-filter-bar"]'),
    ).toBeNull();

    expect(onUpdateSlotSupports).not.toHaveBeenCalled();
    expect(onChangeSlotFocus).not.toHaveBeenCalled();
  });

  it("handles tab restoration across search & desired effects, collapsible More Filters summary, resets, and slot switches (#147)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const lunarAssault = POE2_SKILLS.find(
      (skill) => skill.id === "LunarAssault",
    )!;
    const onUpdateSlotSupports = vi.fn();
    const onChangeSlotFocus = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-tabs-more-filters-147",
      name: "Tabs & More Filters",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [{ id: "v-1", name: "Standard", supportIds: [] }],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "v-2",
          variants: [{ id: "v-2", name: "Standard", supportIds: [] }],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });

    const getEffectChip = (effect: string) =>
      host.querySelector<HTMLButtonElement>(
        `[data-testid="desired-effect-chip-${effect}"]`,
      );

    // Choose "Schaden" first
    clickButton(getCategoryTab("damage"));
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // First active desired effect opens "Alle Treffer"
    clickButton(getEffectChip("speed"));
    expect(getCategoryTab("all")?.getAttribute("aria-pressed")).toBe("true");

    // Deliberately selecting "Kontrolle & Synergie" stays active even when adding/clearing search
    clickButton(getCategoryTab("controlSynergy"));
    expect(
      getCategoryTab("controlSynergy")?.getAttribute("aria-pressed"),
    ).toBe("true");

    setInputValue(getSupportSearchInput(), "Rage");
    expect(
      getCategoryTab("controlSynergy")?.getAttribute("aria-pressed"),
    ).toBe("true");
    // Clearing search while Tempo is still active keeps "Kontrolle & Synergie"
    setInputValue(getSupportSearchInput(), "");
    expect(
      getCategoryTab("controlSynergy")?.getAttribute("aria-pressed"),
    ).toBe("true");

    // Clearing Tempo too restores the original "Schaden" tab and removes "Alle Treffer"
    clickButton(getEffectChip("speed"));
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");

    // Collapsible "Weitere Filter" exposes Lineage/Tier/Untiered controls and keeps active restrictions visible when collapsed
    const moreToggle = host.querySelector<HTMLButtonElement>(
      '[data-testid="more-filters-toggle"]',
    );
    expect(moreToggle?.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector('[data-testid="more-filters-panel"]')).toBeNull();

    clickButton(moreToggle);
    expect(moreToggle?.getAttribute("aria-expanded")).toBe("true");
    expect(host.textContent).toContain("Was sind Lineage-Supports?");
    expect(host.textContent).toContain("Ohne Tier (Tier 0):");

    const panelButtons = [
      ...host.querySelectorAll<HTMLButtonElement>(
        '[data-testid="more-filters-panel"] button',
      ),
    ];
    for (const label of [
      "Tier 1",
      "Tier 2",
      "Tier 3",
      "Supports ohne Tier (Tier 0) einbeziehen",
    ]) {
      clickButton(
        panelButtons.find((button) => button.textContent?.trim() === label),
      );
    }

    // Collapse again -> active constraints remain clearly visible in summary badge
    clickButton(moreToggle);
    expect(moreToggle?.getAttribute("aria-expanded")).toBe("false");
    const activeSummary = host.querySelector(
      '[data-testid="more-filters-active-summary"]',
    );
    expect(activeSummary?.textContent).toContain("Tier 1–3");
    expect(activeSummary?.textContent).toContain("Ohne Tier aus");

    // With strict Tier 1-3 + Tempo, only Rapid Attacks and Cadence remain (2 families)
    clickButton(getEffectChip("speed"));
    expect(getCategoryTab("all")?.textContent).toContain("2");

    // Combined reset clears search, desired effects, and More Filters and restores original tab
    clickButton(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="reset-all-filters-button"]',
      ),
    );
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("damage")?.getAttribute("aria-pressed")).toBe("true");
    expect(
      host.querySelector('[data-testid="more-filters-active-summary"]'),
    ).toBeNull();
    expect(getEffectChip("speed")?.textContent).toContain("6");

    // Slot switch clears local desired-effect filters cleanly without mutating build state
    clickButton(getEffectChip("speed"));
    expect(getEffectChip("speed")?.getAttribute("aria-pressed")).toBe("true");
    mountWorkbench({
      build,
      slot: build.skillSlots[1]!,
      skill: lunarAssault,
      locale: "de",
      onUpdateSlotSupports,
      onChangeSlotFocus,
    });
    expect(getEffectChip("speed")?.getAttribute("aria-pressed")).toBe("false");
    expect(getCategoryTab("all")).toBeNull();
    expect(getCategoryTab("recommended")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(onUpdateSlotSupports).not.toHaveBeenCalled();
    expect(onChangeSlotFocus).not.toHaveBeenCalled();
  });

  it("previews Rage III and Crescendo II under Tempo while keeping socketed Rage I clearly distinguishable (#147)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const onUpdateSlotSupports = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-preview-distinction-147",
      name: "Preview Distinction",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Standard",
              supportIds: ["RageSupport"],
            },
          ],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
    });

    clickButton(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="desired-effect-chip-speed"]',
      ),
    );

    const cards = getSupportCards();
    const rageCard = cards.find(
      (card) =>
        card.querySelector<HTMLElement>("h4")?.textContent?.trim() ===
        "Rausch III",
    );
    expect(rageCard).toBeDefined();
    expect(rageCard?.getAttribute("data-variant")).toBe("socketed");
    expect(
      rageCard?.querySelector(
        '[data-testid="support-card-socketed-stage-badge"]',
      )?.textContent,
    ).toContain("Gesockelt: I");
    expect(
      rageCard?.querySelector(
        '[data-testid="support-card-preview-stage-badge"]',
      )?.textContent,
    ).toContain("Vorschau");
    expect(
      rageCard?.querySelector(
        'button[data-option-value="RageSupport"] [data-indicator="jade"]',
      ),
    ).toBeTruthy();
    expect(
      rageCard
        ?.querySelector('button[data-option-value="RageSupportThree"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(rageCard?.textContent).toContain("Wechseln auf III");

    const crescendoCard = cards.find(
      (card) =>
        card.querySelector<HTMLElement>("h4")?.textContent?.trim() ===
        "Crescendo II",
    );
    expect(crescendoCard).toBeDefined();
    expect(
      crescendoCard
        ?.querySelector('button[data-option-value="CrescendoSupportTwo"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");

    expect(onUpdateSlotSupports).not.toHaveBeenCalled();
  });

  it("explains Shred reference supports (Rapid Attacks, Close Combat, Rage I/III, Ice Bite with Lunar Assault) in DE and EN without altering order or socketing (#149)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const lunarAssault = POE2_SKILLS.find((skill) => skill.id === "LunarAssault")!;
    const onUpdateSlotSupports = vi.fn();

    const build = createEmptyBuildPlan({
      id: "b-shred-reasons-149",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          variants: [],
        },
        {
          id: "slot-lunar",
          role: "setup",
          skillId: lunarAssault.id,
          variants: [],
        },
      ],
    });

    const findCardByHeading = (heading: string) =>
      getSupportCards().find(
        (card) => card.querySelector<HTMLElement>("h4")?.textContent?.trim() === heading,
      );

    // --- German reference checks ---
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
      onUpdateSlotSupports,
    });

    // Verify rendered order matches exploreCompatibleSupports exactly
    const domainRecommended = exploreCompatibleSupports(
      shred,
      "payoff",
      POE2_SUPPORTS,
      {
        lineage: "exclude",
        includeUntiered: true,
        focusTags: [],
        buildProducedMechanics: ["Freeze", "Chill"],
        locale: "de",
      },
    ).groupsByCategory.recommended;
    expect(getRenderedCardHeadings()).toHaveLength(domainRecommended.length);

    const rapidAttacksDe = findCardByHeading("Schnelle Angriffe I");
    expect(rapidAttacksDe).toBeDefined();
    expect(
      rapidAttacksDe?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Beschleunigt die Schlagfolge.");

    const closeCombatDe = findCardByHeading("Gefecht I");
    expect(closeCombatDe).toBeDefined();
    expect(
      closeCombatDe?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Erhöht den Schaden auf kurze Distanz.");

    // Rage I shows melee-hit Rage generation and attributes family rank to Stage III
    // without leaking Rage III's conditional speed note onto Rage I
    const rageIDe = findCardByHeading("Rausch I");
    expect(rageIDe).toBeDefined();
    expect(
      rageIDe?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Erzeugt Wut bei Nahkampftreffern.");
    expect(
      rageIDe?.querySelector('[data-testid="support-ranking-stage-note"]')
        ?.textContent,
    ).toContain("Familienrang über Stufe III");
    expect(rageIDe?.textContent).not.toContain("Wut unter dem Maximum");

    // Switching Rage I -> III updates the reason live to the open speed condition
    clickButton(
      rageIDe?.querySelector<HTMLButtonElement>(
        'button[data-option-value="RageSupportThree"]',
      ) ?? null,
    );
    const rageIIIDe = findCardByHeading("Rausch III");
    expect(rageIIIDe).toBeDefined();
    expect(
      rageIIIDe?.querySelector('[data-testid="support-ranking-reason-kind"]')
        ?.textContent,
    ).toContain("Ungeklärte Wirkung");
    expect(
      rageIIIDe?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Zusätzliches Tempo wirkt nur, solange die Wut unter dem Maximum liegt.");
    expect(
      rageIIIDe?.querySelector('[data-testid="support-ranking-stage-note"]'),
    ).toBeNull();

    // Switching Rage III -> I restores Rage I's reason cleanly
    clickButton(
      rageIIIDe?.querySelector<HTMLButtonElement>(
        'button[data-option-value="RageSupport"]',
      ) ?? null,
    );
    expect(
      findCardByHeading("Rausch I")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Erzeugt Wut bei Nahkampftreffern.");

    // Ice Bite via search (even with Lunar Assault in the build) explains why Shred cannot freeze
    setInputValue(getSupportSearchInput(), "Ice Bite");
    const iceBiteDe = findCardByHeading("Erfrierung I");
    expect(iceBiteDe).toBeDefined();
    expect(
      iceBiteDe?.querySelector('[data-testid="support-ranking-reason"]')
        ?.getAttribute("data-tone"),
    ).toBe("crimson");
    expect(
      iceBiteDe?.querySelector('[data-testid="support-ranking-reason-kind"]')
        ?.textContent,
    ).toContain("Bedingung unerfüllbar");
    expect(
      iceBiteDe?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Zerfetzen kann selbst nicht einfrieren.");
    expect(iceBiteDe?.textContent).toContain(
      "Zerfetzen kann den Buff für +25 % Kälteschaden auch an bereits eingefrorenen Zielen nicht auslösen.",
    );
    // Still socketable (not locked by compatibility)
    const iceBiteSocketBtn = Array.from(
      iceBiteDe?.querySelectorAll("button") ?? [],
    ).find((btn) => btn.textContent?.includes("+ Sockeln"));
    expect(iceBiteSocketBtn).toBeTruthy();
    expect(iceBiteSocketBtn?.disabled).toBe(false);

    // --- English reference checks ---
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "en",
      onUpdateSlotSupports,
    });
    setInputValue(getSupportSearchInput(), "");

    expect(
      findCardByHeading("Rapid Attacks I")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Speeds up the attack sequence.");
    expect(
      findCardByHeading("Close Combat I")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Increases damage at close range.");

    const rageIEn = findCardByHeading("Rage I");
    expect(
      rageIEn?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Generates Rage on melee hits.");
    expect(
      rageIEn?.querySelector('[data-testid="support-ranking-stage-note"]')
        ?.textContent,
    ).toContain("Family rank from Stage III");

    clickButton(
      rageIEn?.querySelector<HTMLButtonElement>(
        'button[data-option-value="RageSupportThree"]',
      ) ?? null,
    );
    expect(
      findCardByHeading("Rage III")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Extra speed applies only while Rage is below maximum.");

    setInputValue(getSupportSearchInput(), "Ice Bite");
    const iceBiteEn = findCardByHeading("Ice Bite I");
    expect(
      iceBiteEn?.querySelector('[data-testid="support-ranking-reason-kind"]')
        ?.textContent,
    ).toContain("Cannot apply");
    expect(
      iceBiteEn?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Shred cannot freeze on its own.");
    expect(iceBiteEn?.textContent).toContain("Shred cannot trigger the +25% cold damage buff");
    clickButton(iceBiteEn?.querySelector<HTMLButtonElement>(
      'button[data-option-value="IceBiteSupportTwo"]',
    ));
    expect(host.textContent).toContain("Shred cannot trigger the +30% cold damage buff");
    expect(onUpdateSlotSupports).not.toHaveBeenCalled();

    const lunarProps = { build, slot: build.skillSlots[1]!, skill: lunarAssault, locale: "de" } as const;
    mountWorkbench(lunarProps);
    setInputValue(getSupportSearchInput(), "Ice Bite I");
    expect(host.textContent).toContain("Nur wenn Mondangriff selbst einfriert");
    expect(host.textContent).toContain("Einfrierungsaufbau allein reicht nicht");
    expect(host.textContent).not.toContain("Zerfetzen kann den Buff");
    setInputValue(getSupportSearchInput(), "Biting Frost");
    expect(host.textContent).toContain("Mondangriff verursacht 40 % mehr Schaden, wenn der Treffer eine Einfrierung verbraucht");

    mountWorkbench({
      ...lunarProps,
      catalog: POE2_SUPPORTS.map((support) =>
        support.gemFamily === "Biting Frost" ? { ...support, effects: [] } : support,
      ),
    });
    expect(findCardByHeading("Beißender Frost I")).toBeDefined();
    expect(host.textContent).not.toContain("Mondangriff verursacht 40 %");
  });

  it("explains Swift Affliction stages and example tooltip on the current skill without changing sockets (#165, #170)", () => {
    const swiftCatalog = supportsByFamilies("Swift Affliction");
    const build = createEmptyBuildPlan({
      id: "parts-swift", name: "Parts Swift", className: "Witch",
      skillSlots: ["EssenceDrain", "Contagion"].map((skillId) => ({
        id: skillId, skillId, role: "payoff", activeVariantId: "first",
        variants: [
          { id: "first", name: "A", supportIds: ["SwiftAfflictionSupport"] },
          { id: "second", name: "B", supportIds: [] },
        ],
      })),
    });
    const update = vi.fn();
    const example = () => host.querySelector<HTMLButtonElement>('[data-testid="swift-example"]');
    const tooltip = () => document.querySelector('[role="tooltip"]')?.textContent?.replaceAll("\u00a0", " ");
    const show = (index: number, locale: SupportedLocale, catalog = swiftCatalog) => {
      const slot = build.skillSlots[index]!;
      mountWorkbench({ build, slot, skill: POE2_SKILLS.find((s) => s.id === slot.skillId)!, locale, catalog, onUpdateSlotSupports: update });
      setInputValue(getSupportSearchInput(), "Swift Affliction");
    };
    const stage = (id: string) => clickButton(host.querySelector<HTMLButtonElement>(
      `button[data-option-value="${id}"]`,
    ));
    for (const locale of ["de", "en"] as const) {
      const de = locale === "de";
      show(0, locale);
      for (const [id, duration] of [["SwiftAfflictionSupport", 20], ["SwiftAfflictionSupportTwo", 10]] as const) {
        stage(id);
        const trigger = example()!;
        act(() => trigger.focus());
        expect(tooltip()).toContain("100/s × 5 s = 500");
        expect(tooltip()).toContain(duration === 20
          ? (de ? "130/s × 4 s = 520 (+4 %)" : "130/s × 4 s = 520 (+4%)")
          : (de ? "130/s × 4,5 s = 585 (+17 %)" : "130/s × 4.5 s = 585 (+17%)"));
        expect(tooltip()).toContain(de ? "ohne Erneuerung" : "without a refresh");
        expect(tooltip()).toContain(de ? "+30 % für den Zeitschaden pro Sekunde" : "+30% applies to damage over time per second");
        act(() => { trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
        expect(tooltip()).toBeUndefined();
        if (de) {
          clickButton(trigger);
          expect(tooltip()).toContain("500");
          clickButton(trigger);
          expect(tooltip()).toBeUndefined();
        }
        expect(host.textContent).toContain(de
          ? `30 % mehr Chaosschaden über Zeit. Der Effekt dauert ${duration} % kürzer. Der direkte Schaden des Projektiltreffers bleibt auch bei aktivem Debuff unverändert.`
          : `30% more Chaos damage over time. The effect lasts ${duration}% less time. The projectile’s direct hit damage stays the same even if the debuff is already active.`);
      }
      stage("SwiftAfflictionSupportThree");
      expect(example()).toBeNull();
      if (de) {
        setInputValue(getSupportSearchInput(), "Swift Affliction II");
        clickButton(example());
        expect(tooltip()).toContain("585");
        setInputValue(getSupportSearchInput(), "");
        clickButton(example());
        expect(tooltip()).toContain("520");
        clickButton(example());
        expect(build.skillSlots[0]!.variants[0]!.supportIds).toEqual(["SwiftAfflictionSupport"]);
        act(() => host.querySelector<HTMLElement>('[data-testid="variant-card-second"]')!.click());
        stage("SwiftAfflictionSupport");
        act(() => { example()!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
        expect(tooltip()).toContain("520");
        act(() => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
        expect(tooltip()).toBeUndefined();
        expect(host.textContent).toContain("20 % kürzer");
      }
      show(1, locale);
      stage("SwiftAfflictionSupportTwo");
      expect(host.textContent).toContain(de
        ? "Verseuchung verursacht 30 % mehr Chaosschaden über Zeit. Der Effekt dauert 10 % kürzer."
        : "Contagion deals 30% more Chaos damage over time. The effect lasts 10% less time.");
      clickButton(example());
      expect(tooltip()).toContain("585");
      expect(update).not.toHaveBeenCalled();
      expect(host.textContent).not.toContain(de ? "Projektiltreffer" : "direct hit damage");
    }
    show(0, "de", swiftCatalog.map((s) => ({ ...s, drawbacks: [] })));
    expect(example()).toBeNull();
    expect(tooltip()).toBeUndefined();
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="scaling-glossary-trigger-damageOverTime"]'));
    expect(tooltip()).toBeTruthy();
  });

  it("explains Multishot stages on Fireball and Spark in both locales (#165)", () => {
    const multishotCatalog = POE2_SUPPORTS.filter((s) => s.id.startsWith("Multishot"));
    const build = createEmptyBuildPlan({
      id: "parts-multishot", name: "Parts Multishot", className: "Witch",
      skillSlots: ["Fireball", "Spark"].map((skillId) => ({
        id: skillId, skillId, role: "payoff", activeVariantId: "first",
        variants: [{ id: "first", name: "A", supportIds: ["MultishotSupport"] }],
      })),
    });
    const show = (index: number, locale: SupportedLocale, catalog = multishotCatalog) => {
      const slot = build.skillSlots[index]!;
      mountWorkbench({ build, slot, skill: POE2_SKILLS.find((s) => s.id === slot.skillId)!, locale, catalog });
      setInputValue(getSupportSearchInput(), "Multishot");
    };
    const stage = (id: string) => clickButton(host.querySelector<HTMLButtonElement>(
      `button[data-option-value="${id}"]`,
    ));
    for (const locale of ["de", "en"] as const) {
      const de = locale === "de";
      show(0, locale);
      expect(host.querySelector('[data-testid="swift-example"]')).toBeNull();
      for (const [id, loss] of [["MultishotSupport", 35], ["MultishotSupportTwo", 25]] as const) {
        stage(id);
        expect(host.textContent).toContain(de
          ? "Beim Abschuss von Feuerball entstehen 2 zusätzliche Projektile. Nur wenn die Explosion eine Feuerinfusion verbraucht, entsteht ein Ring mit 12 Feuerblitzen. Drei Feuerbälle garantieren keine 36 Blitze."
          : "Fireball launches 2 additional projectiles. A ring of 12 firebolts forms only if the explosion consumes a Fire Infusion. Three fireballs do not guarantee 36 firebolts.");
        expect(host.textContent).toContain(`-${loss}% less Damage`);
        expect(host.textContent).toContain("-20% less Speed");
      }
      show(1, locale);
      stage("MultishotSupportTwo");
      expect(host.textContent).toContain(de
        ? "Beim Abschuss von Funken entstehen 2 zusätzliche Projektile, auch mit Kälteinfusion."
        : "Spark launches 2 additional projectiles, even with a Cold Infusion.");
      expect(host.textContent).not.toContain(de ? "Feuerblitz" : "firebolts");
    }
    show(0, "en", multishotCatalog.map((s) => ({ ...s, effects: [] })));
    expect(host.textContent).toContain("Multishot");
    expect(host.textContent).not.toContain("A ring of");
  });

  it("only shows the example for a verified socketed spell in the selected variant (#170)", () => {
    const skill = POE2_SKILLS.find((s) => s.id === "CastOnCriticalStrike")!;
    const build = createEmptyBuildPlan({
      id: "meta-example", name: "Trigger", className: "Witch",
      skillSlots: [{
        id: "trigger", skillId: skill.id, role: "payoff", activeVariantId: "first",
        variants: [
          { id: "first", name: "A", supportIds: [], socketedSkillIds: ["EssenceDrain"] },
          { id: "second", name: "B", supportIds: [], socketedSkillIds: ["Spark"] },
        ],
      }],
    });
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill,
      locale: "en",
      catalog: supportsByFamilies("Swift Affliction"),
    });
    setInputValue(getSupportSearchInput(), "Swift Affliction");
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="support-target-filter-bar"] button[data-option-value="socketed"]'));
    const selectTarget = (value: string) => clickButton(host.querySelector<HTMLButtonElement>(
      `[data-testid="support-target-filter-bar"] button[data-option-value="${value}"]`,
    ));
    selectTarget("main");
    expect(host.querySelector('[data-testid="swift-example"]')).toBeNull();
    selectTarget("socketed");
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="swift-example"]'));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain("500");
    act(() => host.querySelector<HTMLElement>('[data-testid="variant-card-second"]')!.click());
    expect(host.querySelector('[data-testid="swift-example"]')).toBeNull();
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("rebinds the projectile explanation to the socketed spell on variant changes (#165)", () => {
    const skill = POE2_SKILLS.find((s) => s.id === "CastOnCriticalStrike")!;
    const build = createEmptyBuildPlan({
      id: "meta-parts", name: "Trigger", className: "Witch",
      skillSlots: [{
        id: "trigger", skillId: skill.id, role: "payoff", activeVariantId: "first",
        variants: [
          { id: "first", name: "A", supportIds: [], socketedSkillIds: ["Fireball"] },
          { id: "second", name: "B", supportIds: [], socketedSkillIds: ["Spark"] },
        ],
      }],
    });
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill,
      locale: "en",
      catalog: POE2_SUPPORTS.filter((s) => s.id.startsWith("Multishot")),
    });
    setInputValue(getSupportSearchInput(), "Multishot");
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="support-target-filter-bar"] button[data-option-value="socketed"]'));
    expect(host.textContent).toContain("A ring of 12 firebolts");
    act(() => host.querySelector<HTMLElement>('[data-testid="variant-card-second"]')!.click());
    expect(host.textContent).toContain("Spark launches 2 additional projectiles");
    expect(host.textContent).not.toContain("A ring of");
  });

  it("keeps Rage conditions on the preview stage across slots, variants and meta targets (#164)", () => {
    const rageCatalog = supportsByFamilies("Rage", "Rageforged");
    const build = createEmptyBuildPlan({
      id: "rage", name: "Wolf", className: "Druid",
      skillSlots: ["WolfShred", "LunarAssault", "WolfPounce"].map((skillId) => ({
        id: skillId, skillId, role: "payoff", activeVariantId: "first",
        variants: [
          { id: "first", name: "A", supportIds: ["RageSupport"] },
          { id: "second", name: "B", supportIds: ["RageSupportThree"], socketedSkillIds: ["FreezingMark"] },
        ],
      })),
    });
    const show = (index: number, locale: SupportedLocale, catalog = rageCatalog) => {
      const slot = build.skillSlots[index]!;
      mountWorkbench({ build, slot, skill: POE2_SKILLS.find((s) => s.id === slot.skillId)!, locale, catalog });
      setInputValue(getSupportSearchInput(), "Rage");
    };
    const stage = (id: string) => clickButton(host.querySelector<HTMLButtonElement>(
      `button[data-option-value="${id}"]`,
    ));
    for (const [index, name] of ["Zerfetzen", "Mondangriff"].entries()) {
      show(index, "de");
      stage("RageSupport");
      expect(host.textContent).toContain(`${name} gewährt pro Nahkampftreffer bis zu 3 Wut`);
      stage("RageSupportTwo");
      expect(host.textContent).toContain("bis zu 5 Wut. Am Maximum gibt es keine weitere Wut.");
      expect(host.textContent).not.toContain("Nur unter dem Wutmaximum");
      stage("RageSupportThree");
      expect(host.textContent).toContain("Nur unter dem Wutmaximum ist die Angriffsgeschwindigkeit um 10 % erhöht");
      expect(build.skillSlots[index]!.variants[0]!.supportIds).toEqual(["RageSupport"]);
      stage("RageforgedSupport");
      expect(host.textContent).toContain(`Mit 9 Wut oder weniger kein Bonus. Ab 10 Wut verursacht ${name} 35 % mehr Schaden und verbraucht 10 Wut pro Einsatz, nicht pro Treffer.`);
      expect(host.textContent).not.toContain("Mit 30 % Chance");
      expect(host.textContent).not.toContain("Wut am Ziel");
      stage("RageforgedSupportTwo");
      expect(host.textContent).toContain("Mit 30 % Chance entfällt der Verbrauch und der Bonus bleibt.");
    }
    show(2, "en");
    stage("RageforgedSupport");
    expect(host.textContent).toContain("No bonus at 9 Rage or less. At 10 Rage or more, Pounce deals 35% more damage and spends 10 Rage per use, not per hit.");
    expect(host.textContent).not.toContain("30% chance to skip");
    stage("RageforgedSupportTwo");
    expect(host.textContent).toContain("No bonus at 9 Rage or less. At 10 Rage or more, Pounce deals 35% more damage");
    expect(host.textContent).toContain("30% chance to skip spending Rage and keep the bonus");
    act(() => host.querySelector<HTMLElement>('[data-testid="variant-card-second"]')!.click());
    stage("RageSupportThree");
    expect(host.textContent).toContain("Attack speed is increased by 10% only below maximum Rage");
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="support-target-filter-bar"] button[data-option-value="socketed"]'));
    expect(host.textContent).not.toContain("Pounce grants up to");
    show(0, "en", rageCatalog.map((s) => s.gemFamily === "Rageforged" ? { ...s, drawbacks: [] } : s));
    expect(host.textContent).toContain("Rageforged");
    expect(host.textContent).not.toContain("No bonus at");
  });

  it("explains Bleeding and each Exposure on the visible skill in both locales (#163)", () => {
    const conditionCatalog = supportsByFamilies(
      "Bloodlust",
      "Cold Exposure",
      "Fire Exposure",
      "Lightning Exposure",
    );
    const build = createEmptyBuildPlan({
      id: "conditions", name: "Wolf", className: "Druid",
      skillSlots: ["WolfShred", "LunarAssault"].map((skillId) => ({
        id: skillId, skillId, role: "payoff", activeVariantId: "first",
        variants: [{ id: "first", name: "I", supportIds: [] }],
      })),
    });
    const show = (index: number, locale: SupportedLocale, catalog = conditionCatalog) => {
      const slot = build.skillSlots[index]!;
      mountWorkbench({ build, slot, skill: POE2_SKILLS.find((s) => s.id === slot.skillId)!, locale, catalog });
    };
    for (const [index, name] of ["Zerfetzen", "Mondangriff"].entries()) {
      show(index, "de");
      setInputValue(getSupportSearchInput(), "Bloodlust");
      const blood = host.textContent;
      expect(blood).toContain(`${name} verursacht nur gegen blutende Ziele 30 % mehr physischen Nahkampfschaden`);
      expect(blood).toContain(`Eine bestehende Blutung genügt. Mit Blutlust kann ${name} selbst keine Blutung verursachen`);
      setInputValue(getSupportSearchInput(), "Exposure");
      expect(host.textContent).toContain(`Nur wenn ${name} selbst entzündet, wirkt Feuer-Anfälligkeit für 8 s`);
      expect(host.textContent).toContain(`Nur wenn ${name} selbst schockt, wirkt Blitz-Anfälligkeit für 8 s`);
      expect(host.textContent).toContain(index === 0
        ? "Zerfetzen kann selbst nicht einfrieren und daher auch an bereits eingefrorenen Zielen keine Kälte-Anfälligkeit für 8 s auslösen"
        : "Nur wenn Mondangriff selbst einfriert, wirkt Kälte-Anfälligkeit für 8 s. Einfrierungsaufbau");
    }
    show(1, "en");
    expect(host.textContent).toContain("Cold Exposure lasts 8s and requires Lunar Assault itself to freeze");
    expect(host.textContent).toContain("An already ignited target alone is not enough");
    expect(host.textContent).toContain("An already shocked target alone is not enough");
    setInputValue(getSupportSearchInput(), "Bloodlust");
    expect(host.textContent).toContain("An existing bleed is enough");
    show(1, "en", conditionCatalog.map((s) => s.name === "Bloodlust" ? { ...s, effects: [] } : s));
    expect(host.textContent).toContain("Bloodlust");
    expect(host.textContent).not.toContain("An existing bleed is enough");
  });

  it("updates priming, consumption and blocked freezes with the active skill and stage (#176)", () => {
    const primingCatalog = supportsByFamilies("Cold Exposure", "Biting Frost");
    const build = createEmptyBuildPlan({
      id: "priming", name: "Wolf", className: "Druid",
      skillSlots: ["WolfArcticHowl", "LunarAssault", "WolfShred"].map((skillId) => ({
        id: skillId, skillId, role: "setup", activeVariantId: "first",
        variants: [{ id: "first", name: "I", supportIds: [] }],
      })),
    });
    function show(index: number, locale: SupportedLocale, missing = false) {
      const slot = build.skillSlots[index]!;
      const skill = POE2_SKILLS.find((s) => s.id === slot.skillId)!;
      mountWorkbench({
        build,
        slot,
        locale,
        skill: missing ? { ...skill, stats: [] } : skill,
        catalog: primingCatalog,
      });
      setInputValue(getSupportSearchInput(), "Cold Exposure");
      return getSupportCards()[0]!.textContent;
    }
    const de = show(0, "de");
    expect(de).toContain("Bekannte Voraussetzung");
    expect(de).toContain("keinen Einfrierungsaufbau");
    expect(de).toContain("ein vorbereitetes Ziel selbst einfriert");
    expect(de).toContain("bereits gefrorenes Ziel kann Angriffe ermächtigen");
    expect(de).not.toContain("Belegte Synergie");
    expect(show(0, "en")).toContain("Hitting an already frozen enemy can empower attacks");
    setInputValue(getSupportSearchInput(), "Biting Frost");
    expect(host.textContent).toContain("The target must already be frozen");
    clickButton(host.querySelector<HTMLButtonElement>('button[data-option-value="BitingFrostSupportTwo"]'));
    expect(host.textContent).toContain("The target must already be frozen");
    expect(host.textContent).not.toContain("Primed for Freeze");
    expect(show(1, "de")).toContain("Mondangriff kann Einfrierungsaufbau verursachen");
    expect(show(2, "de")).toContain("Zerfetzen kann selbst nicht einfrieren");
    const unknown = show(0, "de", true);
    expect(unknown).toContain("Ungeklärte Wirkung");
    expect(unknown).not.toContain("ermächtigen");
  });

  it("explains open triggers, Armour Break stages, and grounded Cold Exposure preparation (#177)", () => {
    const acceptanceCatalog = supportsByFamilies(
      "Enduring Impact",
      "Break Endurance",
      "Cold Exposure",
      "Biting Frost",
    );
    const howl = POE2_SKILLS.find((s) => s.id === "WolfArcticHowl")!;
    const lunar = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;

    const buildWithLunar = createEmptyBuildPlan({
      id: "acceptance-177",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-howl",
          role: "setup",
          skillId: howl.id,
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Setup", supportIds: [] },
            { id: "v2", name: "Biting", supportIds: ["BitingFrostSupport"] },
          ],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunar.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "Main", supportIds: [] }],
        },
      ],
    });

    // 1. Arctic Howl in DE: Enduring Impact, Armour Break I -> II -> III, Cold Exposure with grounded Lunar Assault
    mountWorkbench({
      build: buildWithLunar,
      slot: buildWithLunar.skillSlots[0]!,
      skill: howl,
      locale: "de",
      catalog: acceptanceCatalog,
    });

    // Enduring Impact I & II
    setInputValue(getSupportSearchInput(), "Enduring Impact");
    const enduringCard = getSupportCards()[0]!;
    expect(enduringCard.textContent).toContain("Ungeklärte Wirkung");
    expect(enduringCard.textContent).toContain("schwere Betäubung");
    expect(enduringCard.textContent).toContain("Rückstoß oder ein gewöhnlicher Treffer genügen dafür nicht");
    expect(enduringCard.textContent).toContain("Fehlende Angaben im Skilltext schließen das nicht aus");
    expect(enduringCard.textContent).not.toContain("Offene Bedingung");
    expect(enduringCard.textContent).not.toContain("Offen, ob");
    // Socket button remains enabled (no new lock)
    const enduringSocketBtn = Array.from(enduringCard.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("+ Sockeln"),
    );
    expect(enduringSocketBtn?.disabled).toBe(false);

    // Armour Break I -> II -> III stage switch
    setInputValue(getSupportSearchInput(), "Armour Break");
    const armourCard = getSupportCards()[0]!;
    expect(armourCard.textContent).toContain("Ungeklärte Wirkung");
    expect(armourCard.textContent).toContain("vollständig brechen");
    expect(armourCard.textContent).toContain("Diese Stufe trägt selbst keinen Rüstungsbruch bei");

    clickButton(armourCard.querySelector<HTMLButtonElement>('button[data-option-value="ArmourBreakSupportTwo"]'));
    expect(armourCard.textContent).toContain("physischen Trefferschaden");
    expect(armourCard.textContent).toContain("Der ausgewiesene Kälteschaden von Arktisches Geheul belegt keinen physischen Anteil");
    expect(armourCard.textContent).toContain("externe Quellen werden nicht unterstellt");

    clickButton(armourCard.querySelector<HTMLButtonElement>('button[data-option-value="ArmourBreakSupportThree"]'));
    expect(armourCard.textContent).toContain("Der ausgewiesene Kälteschaden von Arktisches Geheul belegt keinen physischen Anteil");

    // Cold Exposure counter-example with grounded Lunar Assault preparation
    setInputValue(getSupportSearchInput(), "Cold Exposure");
    const coldCard = getSupportCards()[0]!;
    expect(coldCard.textContent).toContain("Bekannte Voraussetzung");
    expect(coldCard.textContent).toContain("Im Plan kann Mondangriff dafür Einfrierungsaufbau liefern");

    // 2. English locale verification on Arctic Howl
    mountWorkbench({
      build: buildWithLunar,
      slot: buildWithLunar.skillSlots[0]!,
      skill: howl,
      locale: "en",
      catalog: acceptanceCatalog,
    });
    setInputValue(getSupportSearchInput(), "Enduring Impact");
    expect(getSupportCards()[0]!.textContent).toContain("Uncertain effect");
    expect(getSupportCards()[0]!.textContent).toContain("Knockback or an ordinary hit is not enough");

    setInputValue(getSupportSearchInput(), "Armour Break");
    clickButton(getSupportCards()[0]!.querySelector<HTMLButtonElement>('button[data-option-value="ArmourBreakSupportTwo"]'));
    expect(getSupportCards()[0]!.textContent).toContain("Arctic Howl's listed Cold damage does not prove a physical portion");

    setInputValue(getSupportSearchInput(), "Cold Exposure");
    expect(getSupportCards()[0]!.textContent).toContain("Known prerequisite");
    expect(getSupportCards()[0]!.textContent).toContain("In this plan, Lunar Assault can supply Freeze Buildup to prime targets");

    // 3. Variant switch on Arctic Howl to v2 (Biting Frost socketed) -> Cold Exposure becomes provenConflict
    mountWorkbench({
      build: buildWithLunar,
      slot: buildWithLunar.skillSlots[0]!,
      skill: howl,
      locale: "de",
      catalog: acceptanceCatalog,
    });
    const bitingVariantCard = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-v2"]',
    );
    expect(bitingVariantCard).toBeTruthy();
    act(() => {
      bitingVariantCard!.click();
    });
    setInputValue(getSupportSearchInput(), "Cold Exposure");
    expect(getSupportCards()[0]!.textContent).toContain("Bedingung unerfüllbar");

    // 4. Switching back to v1 and removing Lunar Assault omits preparation name on Cold Exposure
    const setupVariantCard = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-v1"]',
    );
    expect(setupVariantCard).toBeTruthy();
    act(() => {
      setupVariantCard!.click();
    });
    const buildWithoutLunar = {
      ...buildWithLunar,
      skillSlots: [buildWithLunar.skillSlots[0]!],
    };
    mountWorkbench({
      build: buildWithoutLunar,
      slot: buildWithoutLunar.skillSlots[0]!,
      skill: howl,
      locale: "de",
      catalog: acceptanceCatalog,
    });
    setInputValue(getSupportSearchInput(), "Cold Exposure");
    expect(getSupportCards()[0]!.textContent).toContain("Bekannte Voraussetzung");
    expect(getSupportCards()[0]!.textContent).toContain("Im Plan ist dafür noch kein Einfrierungsaufbau belegt");
    expect(getSupportCards()[0]!.textContent).not.toContain("Mondangriff");

    // 5. Slot switch to Lunar Assault: Armour Break II reflects physical hit damage separately from full break
    mountWorkbench({
      build: buildWithLunar,
      slot: buildWithLunar.skillSlots[1]!,
      skill: lunar,
      locale: "de",
      catalog: acceptanceCatalog,
    });
    setInputValue(getSupportSearchInput(), "Armour Break");
    clickButton(getSupportCards()[0]!.querySelector<HTMLButtonElement>('button[data-option-value="ArmourBreakSupportTwo"]'));
    expect(getSupportCards()[0]!.textContent).toContain("anteilig über den physischen Trefferschaden von Mondangriff");
    expect(getSupportCards()[0]!.textContent).toContain("erst, wenn dieser Treffer die Rüstung vollständig bricht");
  });

  it("keeps the Freeze explanation on the visible stage across variant and target changes (#158)", () => {
    const skill = POE2_SKILLS.find((s) => s.id === "WolfPounce")!;
    const build = createEmptyBuildPlan({
      id: "freeze-preview",
      name: "Freeze preview",
      className: "Druid",
      skillSlots: [{
        id: "pounce",
        role: "setup",
        skillId: skill.id,
        activeVariantId: "first",
        variants: [
          { id: "first", name: "I", supportIds: ["IceBiteSupport"] },
          { id: "second", name: "II", supportIds: ["IceBiteSupportTwo"],
            socketedSkillIds: ["FreezingMark"] },
        ],
      }],
    });
    const slot = build.skillSlots[0]!;
    mountWorkbench({
      build,
      slot,
      skill,
      locale: "en",
      catalog: supportsByFamilies("Ice Bite", "Cold Exposure"),
    });
    setInputValue(getSupportSearchInput(), "Ice Bite");
    expect(host.textContent).toContain("+25% cold damage buff only if Pounce");
    clickButton(host.querySelector<HTMLButtonElement>('button[data-option-value="IceBiteSupportTwo"]'));
    expect(host.textContent).toContain("+30% cold damage buff only if Pounce");
    expect(slot.variants[0]?.supportIds).toEqual(["IceBiteSupport"]);
    setInputValue(getSupportSearchInput(), "Exposure");
    expect(host.textContent).toContain("Cold Exposure lasts 8s and requires Pounce");

    act(() => {
      host.querySelector<HTMLElement>('[data-testid="variant-card-second"]')!.click();
    });
    setInputValue(getSupportSearchInput(), "Ice Bite");
    expect(host.textContent).toContain("+30% cold damage buff only if Pounce");
    setInputValue(getSupportSearchInput(), "Exposure");
    expect(host.textContent).toContain("Cold Exposure lasts 8s and requires Pounce");
    clickButton(host.querySelector<HTMLButtonElement>('[data-testid="support-target-filter-bar"] button[data-option-value="socketed"]'));
    expect(host.textContent).not.toContain("Cold Exposure lasts 8s and requires Pounce");
    setInputValue(getSupportSearchInput(), "Ice Bite");
    expect(host.textContent).not.toContain("cold damage buff only if Pounce");
  });

  it("updates ranking reasons on desired-effect filter, socketed stage preview, slot/focus/variant switches, and attributes Meta-skill targets (#149)", () => {
    const shred = POE2_SKILLS.find((skill) => skill.id === "WolfShred")!;
    const arc = POE2_SKILLS.find((skill) => skill.id === "Arc")!;
    const pounce = POE2_SKILLS.find((skill) => skill.id === "WolfPounce")!;
    const freezingMark = POE2_SKILLS.find((skill) => skill.id === "FreezingMark")!;

    const build = createEmptyBuildPlan({
      id: "b-dynamic-reasons-149",
      name: "Dynamic Reasons",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Rage I Setup",
              supportIds: ["RageSupport"],
            },
            {
              id: "v-2",
              name: "Rage III Setup",
              supportIds: ["RageSupportThree"],
            },
          ],
        },
        {
          id: "slot-arc",
          role: "clear",
          skillId: arc.id,
          variants: [],
        },
        {
          id: "slot-pounce",
          role: "setup",
          skillId: pounce.id,
          activeVariantId: "v-pounce",
          variants: [
            {
              id: "v-pounce",
              name: "Freezing Mark Setup",
              supportIds: [],
              socketedSkillIds: [freezingMark.id],
            },
          ],
        },
      ],
    });

    const findCardByHeading = (heading: string) =>
      getSupportCards().find(
        (card) => card.querySelector<HTMLElement>("h4")?.textContent?.trim() === heading,
      );

    // 1. Socketed Rage I + Tempo filter -> previews Rage III with its open condition while keeping socketed I distinct
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: shred,
      locale: "de",
    });

    const rageIInitial = findCardByHeading("Rausch I");
    expect(
      rageIInitial?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Erzeugt Wut bei Nahkampftreffern.");

    clickButton(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="desired-effect-chip-speed"]',
      ),
    );
    const rageIIIFiltered = findCardByHeading("Rausch III");
    expect(
      rageIIIFiltered?.querySelector(
        '[data-testid="support-card-socketed-stage-badge"]',
      )?.textContent,
    ).toContain("Gesockelt: I");
    expect(
      rageIIIFiltered?.querySelector(
        '[data-testid="support-card-preview-stage-badge"]',
      )?.textContent,
    ).toContain("Vorschau");
    expect(
      rageIIIFiltered?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Zusätzliches Tempo wirkt nur, solange die Wut unter dem Maximum liegt.");

    // Clear Tempo filter before variant switch
    clickButton(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="desired-effect-chip-speed"]',
      ),
    );
    expect(
      findCardByHeading("Rausch I")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Erzeugt Wut bei Nahkampftreffern.");

    // 2. Variant switch (Variant 1 with Rage I -> Variant 2 with Rage III) updates card & reason
    const variantTwoCard = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-v-2"]',
    );
    expect(variantTwoCard).toBeTruthy();
    act(() => {
      variantTwoCard!.click();
    });

    const rageIIIFromVariantTwo = findCardByHeading("Rausch III");
    expect(rageIIIFromVariantTwo).toBeDefined();
    expect(
      rageIIIFromVariantTwo?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Zusätzliches Tempo wirkt nur, solange die Wut unter dem Maximum liegt.");

    // 3. Focus switch (payoff -> setup) keeps live ranking reasons updated
    const updatedFocusBuild = updateSkillSlotRole(build, "slot-shred", "setup");
    mountWorkbench({
      build: updatedFocusBuild,
      slot: updatedFocusBuild.skillSlots[0]!,
      skill: shred,
      locale: "de",
    });
    expect(
      findCardByHeading("Schnelle Angriffe I")?.querySelector(
        '[data-testid="support-ranking-reason-text"]',
      )?.textContent,
    ).toBe("Beschleunigt die Schlagfolge.");

    // 4. Slot switch (Shred -> Arc) updates reasons to spell casting
    mountWorkbench({
      build,
      slot: build.skillSlots[1]!,
      skill: arc,
      locale: "de",
    });
    const rapidCasting = findCardByHeading("Schnelles Zaubern I");
    expect(rapidCasting).toBeDefined();
    expect(
      rapidCasting?.querySelector('[data-testid="support-ranking-reason-text"]')
        ?.textContent,
    ).toBe("Beschleunigt das Wirken des Zaubers.");

    // 5. Meta-skill slot (Pounce + Freezing Mark) attributes reasons to main vs socketed skill
    mountWorkbench({
      build,
      slot: build.skillSlots[2]!,
      skill: pounce,
      locale: "de",
    });

    const pounceRapidAttacks = findCardByHeading("Schnelle Angriffe I");
    expect(pounceRapidAttacks).toBeDefined();
    expect(
      pounceRapidAttacks
        ?.querySelector('[data-testid="support-ranking-reason-target"]')
        ?.textContent,
    ).toContain("Hauptskill: Sprung");
    expect(
      pounceRapidAttacks
        ?.querySelector('[data-ranking-reason-target-kind]')
        ?.getAttribute("data-ranking-reason-target-kind"),
    ).toBe("main");

    setInputValue(getSupportSearchInput(), "Charged Mark");
    const chargedMarkCard = getSupportCards().find((card) =>
      card.querySelector('[data-ranking-reason-target-skill="FreezingMark"]'),
    );
    expect(chargedMarkCard).toBeDefined();
    expect(
      chargedMarkCard
        ?.querySelector('[data-testid="support-ranking-reason-target"]')
        ?.textContent,
    ).toContain("Eingebettet: Einfrierendes Mal");
    expect(
      chargedMarkCard
        ?.querySelector('[data-ranking-reason-target-kind]')
        ?.getAttribute("data-ranking-reason-target-kind"),
    ).toBe("socketed");
  });

  it("renders localized descriptions, core effect, skill-specific explanation, and feel note for Eternal Mark (#173)", () => {
    const pounce = POE2_SKILLS.find((skill) => skill.id === "WolfPounce")!;
    const freezingMark = POE2_SKILLS.find((skill) => skill.id === "FreezingMark")!;
    const snipersMark = POE2_SKILLS.find((skill) => skill.id === "SnipersMark")!;

    const build = createEmptyBuildPlan({
      id: "b-eternal-mark-173",
      name: "Eternal Mark",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        {
          id: "slot-pounce",
          role: "setup",
          skillId: pounce.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Standard",
              supportIds: [],
              socketedSkillIds: [freezingMark.id],
            },
          ],
        },
        {
          id: "slot-snipers",
          role: "setup",
          skillId: snipersMark.id,
          activeVariantId: "v-1",
          variants: [{ id: "v-1", name: "Standard", supportIds: [] }],
        },
      ],
    });

    const eternalCatalog = supportsByFamilies("Eternal Mark");
    const findCardByHeading = (heading: string) =>
      getSupportCards().find(
        (card) => card.querySelector<HTMLElement>("h4")?.textContent?.trim() === heading,
      );

    // German UI on Pounce + Freezing Mark
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: pounce,
      locale: "de",
      catalog: eternalCatalog,
    });
    setInputValue(getSupportSearchInput(), "Ewiges Mal");
    const eternalDe = findCardByHeading("Ewiges Mal");
    expect(eternalDe).toBeDefined();
    expect(eternalDe?.textContent).toContain("Nur Einfrierendes Mal");
    expect(eternalDe?.textContent).toContain("1. Aktivierung verbraucht Mal nicht");
    expect(eternalDe?.textContent).toContain(
      "Unterstützt Mal-Fertigkeiten, wodurch diese bei ihrer ersten Aktivierung nicht verbraucht werden.",
    );
    expect(eternalDe?.textContent).toContain(
      "Beim ersten Einfrieren aktiviert Einfrierendes Mal, bleibt aber für seine Restdauer (8 s) auf dem Ziel.",
    );
    expect(eternalDe?.textContent).toContain(
      "Lässt ein Mal zweimal am selben Ziel auslösen",
    );
    expect(eternalDe?.textContent).not.toContain("Supports Mark Skills");

    // English UI on Pounce + Freezing Mark
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: pounce,
      locale: "en",
      catalog: eternalCatalog,
    });
    setInputValue(getSupportSearchInput(), "Eternal Mark");
    const eternalEn = findCardByHeading("Eternal Mark");
    expect(eternalEn).toBeDefined();
    expect(eternalEn?.textContent).toContain("Not Consumed on 1st Activation");
    expect(eternalEn?.textContent).toContain(
      "Supports Mark Skills, causing them to not be Consumed the first time they are Activated.",
    );
    expect(eternalEn?.textContent).toContain(
      "On the first Freeze, Freezing Mark activates without being consumed and stays on the target for its remaining duration (8s).",
    );
    expect(eternalEn?.textContent).toContain(
      "Lets one Mark activate twice on the same target",
    );

    // Adapts explanation for another Mark skill (Sniper's Mark)
    mountWorkbench({
      build,
      slot: build.skillSlots[1]!,
      skill: snipersMark,
      locale: "de",
      catalog: eternalCatalog,
    });
    setInputValue(getSupportSearchInput(), "Ewiges Mal");
    const snipersEternal = findCardByHeading("Ewiges Mal");
    expect(snipersEternal).toBeDefined();
    expect(snipersEternal?.textContent).toContain(
      "Beim ersten kritischen Treffer aktiviert Mal des Scharfschützen, bleibt aber für seine Restdauer (8 s) auf dem Ziel.",
    );
  });

  it("shows no Freeze conflict for Elemental Focus on Herald of Ice or Shred, while keeping local trade-off/conflict visible on Lunar Assault and Arctic Howl in DE and EN (#184)", () => {
    const hoi = POE2_SKILLS.find((s) => s.id === "HeraldOfIce")!;
    const shred = POE2_SKILLS.find((s) => s.id === "WolfShred")!;
    const lunar = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const howl = POE2_SKILLS.find((s) => s.id === "WolfArcticHowl")!;
    const efCatalog = supportsByFamilies("Elemental Focus");

    const mountScenario = (
      skill: SkillDefinition,
      focusTags: readonly string[],
      locale: SupportedLocale,
    ) => {
      const build = createEmptyBuildPlan({
        id: `ef-${skill.id}-${focusTags.join("-")}`,
        name: "Wolf",
        className: "Druid",
        focusTags,
        skillSlots: [
          {
            id: "slot-1",
            role: "payoff",
            skillId: skill.id,
            activeVariantId: "v1",
            variants: [{ id: "v1", name: "Variant 1", supportIds: [] }],
          },
        ],
      });
      mountWorkbench({
        build,
        slot: build.skillSlots[0]!,
        skill,
        locale,
        catalog: efCatalog,
      });
      const card = getSupportCards()[0];
      expect(card).toBeDefined();
      return card!;
    };

    for (const locale of ["de", "en"] as const) {
      const de = locale === "de";

      // Herald of Ice + Cold + Freeze -> no Freeze conflict, damage fit + general ailment drawback remain visible
      const hoiCard = mountScenario(hoi, ["Cold", "Freeze"], locale);
      expect(hoiCard.querySelector('[data-ranking-reason-kind="provenConflict"]')).toBeNull();
      expect(hoiCard.querySelector('[data-ranking-reason-code="directPrimaryDamageMatch"]')).not.toBeNull();
      expect(hoiCard.textContent).toContain("Cannot Inflict Elemental Ailments");

      // Shred + Cold + Freeze -> no Freeze conflict, drawback stays visible
      const shredCard = mountScenario(shred, ["Cold", "Freeze"], locale);
      expect(shredCard.querySelector('[data-ranking-reason-kind="provenConflict"]')).toBeNull();
      expect(shredCard.textContent).toContain("Cannot Inflict Elemental Ailments");

      // Lunar Assault: Cold only -> Local trade-off; Cold + Freeze -> Conflict (scoped to Lunar Assault)
      const lunarTradeoff = mountScenario(lunar, ["Cold"], locale);
      expect(
        lunarTradeoff.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
      ).toContain(de ? "Lokaler Trade-off" : "Local trade-off");
      expect(
        lunarTradeoff.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
      ).toContain(de ? "Mondangriff" : "Lunar Assault");

      const lunarConflict = mountScenario(lunar, ["Cold", "Freeze"], locale);
      expect(
        lunarConflict.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
      ).toContain(de ? "Konflikt" : "Conflict");
      expect(
        lunarConflict.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
      ).not.toMatch(/Build-Profil|build profile/i);

      // Arctic Howl: Cold only -> primed-freeze Local trade-off; Cold + Freeze -> primed-freeze Conflict
      const howlTradeoff = mountScenario(howl, ["Cold"], locale);
      expect(
        howlTradeoff.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
      ).toContain(de ? "Lokaler Trade-off" : "Local trade-off");
      expect(
        howlTradeoff.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
      ).toContain(de ? "vorbereitete Gegner" : "Primed for Freeze");

      const howlConflict = mountScenario(howl, ["Cold", "Freeze"], locale);
      expect(
        howlConflict.querySelector('[data-testid="support-ranking-reason-kind"]')?.textContent,
      ).toContain(de ? "Konflikt" : "Conflict");
      expect(
        howlConflict.querySelector('[data-testid="support-ranking-reason-text"]')?.textContent,
      ).toContain(de ? "vorbereitete Gegner" : "Primed for Freeze");
    }
  });

  it("replaces unclear Execute II & III effects and generic Uncertain notices with localized game descriptions on Cross Slash (Boss/Payoff) in DE and EN while keeping stage switching and socketing intact (#189)", () => {
    const crossSlash = POE2_SKILLS.find((skill) => skill.id === "WolfCrossSlash")!;
    expect(crossSlash).toBeDefined();

    for (const locale of ["de", "en"] as const) {
      const de = locale === "de";
      const onUpdateSlotSupports = vi.fn();
      const slot = {
        id: "slot-payoff",
        role: "payoff" as const,
        skillId: crossSlash.id,
        activeVariantId: "v1",
        variants: [{ id: "v1", name: "Base", supportIds: [] as string[] }],
      };
      const build = createEmptyBuildPlan({
        id: `exec-cross-slash-${locale}`,
        name: "Cross Slash Payoff",
        className: "Druid",
        focusTags: ["Shapeshift", "Wolf"],
        skillSlots: [slot],
      });

      mountWorkbench({
        build,
        slot: build.skillSlots[0]!,
        skill: crossSlash,
        locale,
        catalog: supportsByFamilies("Execute"),
        onUpdateSlotSupports,
      });

      const card = getSupportCards()[0];
      expect(card).toBeDefined();

      // Switch to Stage II -> structured 50% target Low-Life (35% threshold) condition, no generic warning
      clickButton(
        card?.querySelector<HTMLButtonElement>(
          'button[data-option-value="ExecuteSupportTwo"]',
        ) ?? null,
      );
      expect(card?.querySelector('[data-testid="support-core-effects"]')).not.toBeNull();
      expect(card?.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
      expect(card?.querySelector('[data-testid="support-ranking-stage-note"]')).toBeNull();
      expect(card?.textContent).not.toContain(
        de ? "Ungeklärte Wirkung" : "Uncertain effect",
      );
      expect(
        card?.querySelector('[data-testid="support-effect-condition"]')?.textContent,
      ).toContain(
        de
          ? "50 % mehr Trefferschaden gegen Ziele mit niedrigem Leben (35 % oder weniger"
          : "50% more hit damage against targets on Low Life (35% or less",
      );
      expect(
        card?.querySelector('[data-testid="support-game-description"]')?.textContent,
      ).toContain(de ? "niedrigem Leben" : "Low Life");

      // Switch to Stage III -> no duplicate +30% more Damage badges, two independent 30% Low-Life conditions visible, socketing works
      clickButton(
        card?.querySelector<HTMLButtonElement>(
          'button[data-option-value="ExecuteSupportThree"]',
        ) ?? null,
      );
      expect(card?.querySelector('[data-testid="support-core-effects"]')).toBeNull();
      expect(card?.querySelector('[data-testid="support-ranking-reason"]')).toBeNull();
      expect(card?.textContent).not.toContain("+30% more Damage");
      const condIII =
        card?.querySelector('[data-testid="support-effect-condition"]')?.textContent ?? "";
      expect(condIII).toContain(de ? "35 % oder weniger" : "35% or less");
      expect(condIII).toContain(
        de
          ? "30 % mehr Trefferschaden gegen Ziele mit niedrigem Leben"
          : "30% more hit damage against targets on Low Life",
      );
      expect(condIII).toContain(
        de
          ? "30 % mehr Trefferschaden bei eigenem niedrigem Leben"
          : "30% more hit damage while you are on Low Life",
      );
      expect(
        card?.querySelector('[data-testid="support-game-description"]')?.textContent,
      ).toContain(
        de
          ? "während Ihr bei niedrigem Leben seid"
          : "while you are on Low Life",
      );

      const socketBtn = Array.from(card?.querySelectorAll("button") ?? []).find(
        (btn) => btn.textContent?.includes(de ? "+ Sockeln" : "+ Socket"),
      );
      expect(socketBtn).toBeTruthy();
      expect(socketBtn?.disabled).toBe(false);
      clickButton(socketBtn ?? null);
      expect(onUpdateSlotSupports).toHaveBeenCalledWith(
        slot.id,
        "v1",
        ["ExecuteSupportThree"],
      );
    }
  });
});

describe("SupportExplorerWorkbench click socketed support chip to scroll", () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  let root: ReturnType<typeof createRoot> | undefined;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = undefined;
    }
    host.remove();
    vi.restoreAllMocks();
  });

  function setInputValue(input: HTMLInputElement, value: string) {
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    act(() => {
      valueSetter?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("scrolls to and highlights the matching SupportFamilyCard when clicking a chip body, while X only removes", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const iceBiteII = POE2_SUPPORTS.find((s) => s.id === "IceBiteSupportTwo")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const onUpdateSlotSupports = vi.fn();

    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const build = createEmptyBuildPlan({
      id: "b-chip-scroll",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-default",
          variants: [
            {
              id: "var-default",
              name: "Default",
              supportIds: [iceBiteII.id, rapidAttacks.id],
            },
          ],
        },
      ],
    });

    document.body.append(host);
    root = createRoot(host);
    act(() => {
      root!.render(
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
          onUpdateSlotSupports={onUpdateSlotSupports}
        />,
      );
    });

    // Apply a search filter that hides Ice Bite II
    const searchInput = host.querySelector<HTMLInputElement>(
      'input[type="search"]',
    )!;
    setInputValue(searchInput, "Schnelle Angriffe");
    expect(
      host.querySelector(`[data-support-family="${iceBiteII.gemFamily}"]`),
    ).toBeNull();

    // Click the Ice Bite II chip jump button inside the variant card
    const variantCard = host.querySelector(
      '[data-testid="variant-card-var-default"]',
    )!;
    const jumpButton = variantCard.querySelector<HTMLButtonElement>(
      `[data-testid="socket-bar-support-jump-${iceBiteII.id}"]`,
    );
    expect(jumpButton).toBeTruthy();

    act(() => {
      jumpButton!.click();
    });

    // Must NOT remove the support
    expect(onUpdateSlotSupports).not.toHaveBeenCalled();

    // Must relax the blocking search filter, render the target card, scroll to it, and highlight it
    const targetCard = host.querySelector<HTMLElement>(
      `[data-support-family="${iceBiteII.gemFamily}"]`,
    );
    expect(targetCard).toBeTruthy();
    expect(targetCard?.getAttribute("data-jump-highlighted")).toBe("true");
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);

    // Clicking the X button on the same chip removes the support without scrolling again
    scrollIntoViewMock.mockClear();
    const chip = variantCard.querySelector(
      `[data-testid="socket-bar-support-chip-${iceBiteII.id}"]`,
    )!;
    const removeButton = chip.querySelector<HTMLButtonElement>(
      'button[aria-label^="Support entfernen"]',
    );
    expect(removeButton).toBeTruthy();

    act(() => {
      removeButton!.click();
    });

    expect(onUpdateSlotSupports).toHaveBeenCalledWith("slot-lunar", "var-default", [
      rapidAttacks.id,
    ]);
    expect(scrollIntoViewMock).not.toHaveBeenCalled();
  });

  it("switches to the clicked variant before scrolling when clicking a support chip in a non-active variant", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const iceBiteII = POE2_SUPPORTS.find((s) => s.id === "IceBiteSupportTwo")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const build = createEmptyBuildPlan({
      id: "b-chip-scroll-variant-switch",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-a",
          variants: [
            {
              id: "var-a",
              name: "Clear",
              supportIds: [rapidAttacks.id],
            },
            {
              id: "var-b",
              name: "Boss",
              supportIds: [iceBiteII.id],
            },
          ],
        },
      ],
    });

    document.body.append(host);
    root = createRoot(host);
    act(() => {
      root!.render(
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
    });

    expect(
      host
        .querySelector('[data-testid="variant-card-var-a"]')
        ?.getAttribute("data-editing"),
    ).toBe("true");

    const variantBCard = host.querySelector(
      '[data-testid="variant-card-var-b"]',
    )!;
    const jumpButtonB = variantBCard.querySelector<HTMLButtonElement>(
      `[data-testid="socket-bar-support-jump-${iceBiteII.id}"]`,
    );
    expect(jumpButtonB).toBeTruthy();

    act(() => {
      jumpButtonB!.click();
    });

    expect(
      host
        .querySelector('[data-testid="variant-card-var-b"]')
        ?.getAttribute("data-editing"),
    ).toBe("true");
    expect(
      host
        .querySelector(`[data-support-family="${iceBiteII.gemFamily}"]`)
        ?.getAttribute("data-jump-highlighted"),
    ).toBe("true");
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
  });
});
