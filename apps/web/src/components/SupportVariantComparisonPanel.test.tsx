import {
  analyzeMacroCombos,
  createEmptyBuildPlan,
  isSupportCompatible,
  resolveLocalizedText,
  setSlotActiveVariant,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { ComboLoopView } from "./ComboLoopView";
import { MacroBoard } from "./MacroBoard";
import { SkillSlotCard } from "./SkillSlotCard";
import { SkillSocketBar } from "./SkillSocketBar";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

const NOOP_MACRO_HANDLERS = {
  onAddSkill: () => {},
  onAssignSkill: () => {},
  onChangeSlotFocus: () => {},
  onRemoveSlot: () => {},
  onOptimizeSupports: () => {},
} as const;

const NOOP_COMBO_HANDLERS = {
  onQuickAddSetupSkill: () => {},
  onOpenSupportLabForSlot: () => {},
  onGoToMacroBoard: () => {},
} as const;

const TEST_SKILLS_BY_ID = new Map(POE2_SKILLS.map((skill) => [skill.id, skill]));
const TEST_SUPPORTS_BY_ID = new Map(
  POE2_SUPPORTS.map((support) => [support.id, support]),
);

describe("SupportVariantComparisonPanel", () => {
  it("renders Side-by-Side Variant Comparison with 3 named variants, deltas, all S2.3 dimensions, and macro feedback updating Combo Loop & Build-Wide Support Overview", () => {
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
    const rapidAttacks = POE2_SUPPORTS.find(
      (support) => support.id === "RapidAttacksSupport",
    );
    const areaSupport = POE2_SUPPORTS.find(
      (support) =>
        support.effects.some((e) => e.kind === "areaOfEffect") &&
        setupMeleeSkill &&
        isSupportCompatible(setupMeleeSkill, support, []),
    );
    const damageSupport = POE2_SUPPORTS.find(
      (support) =>
        support.effects.some((e) => e.kind === "moreDamage" && e.value) &&
        setupMeleeSkill &&
        isSupportCompatible(setupMeleeSkill, support, []),
    );
    const armourBreakSupport = POE2_SUPPORTS.find(
      (support) =>
        support.addsProduces.includes("ArmourBreak") &&
        setupMeleeSkill &&
        isSupportCompatible(setupMeleeSkill, support, []),
    );

    expect(payoffSkill).toBeDefined();
    expect(setupMeleeSkill).toBeDefined();
    expect(rapidAttacks).toBeDefined();
    expect(areaSupport).toBeDefined();
    expect(damageSupport).toBeDefined();
    expect(armourBreakSupport).toBeDefined();
    if (
      !payoffSkill ||
      !setupMeleeSkill ||
      !rapidAttacks ||
      !areaSupport ||
      !damageSupport ||
      !armourBreakSupport
    ) {
      return;
    }

    const buildWithVariants = createEmptyBuildPlan({
      id: "b-variant-compare",
      name: "Wolf Combo",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-setup",
          role: "setup",
          skillId: setupMeleeSkill.id,
          activeVariantId: "var-clear",
          variants: [
            {
              id: "var-clear",
              name: "Smooth Clear",
              supportIds: [rapidAttacks.id, areaSupport.id],
            },
            {
              id: "var-boss",
              name: "Boss Burst",
              supportIds: [damageSupport.id, armourBreakSupport.id],
            },
            {
              id: "var-hybrid",
              name: "Hybrid Utility",
              supportIds: [rapidAttacks.id, armourBreakSupport.id],
            },
          ],
        },
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: payoffSkill.id,
          activeVariantId: "var-payoff-main",
          variants: [
            {
              id: "var-payoff-main",
              name: "Main",
              supportIds: [rapidAttacks.id],
            },
          ],
        },
      ],
    });

    // 1) Workbench renders all 3 variants side by side in German
    const workbenchDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildWithVariants}
        slot={buildWithVariants.skillSlots[0]!}
        skill={setupMeleeSkill}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(workbenchDe).toContain("Side-by-Side Varianten-Vergleich");
    expect(workbenchDe).toContain("3 / 3 Varianten");
    expect(workbenchDe).toContain("Smooth Clear");
    expect(workbenchDe).toContain("Boss Burst");
    expect(workbenchDe).toContain("Hybrid Utility");
    // 5-axis comparison lives in the Radar Chart (not duplicated as 5 bar blocks per card)
    expect(workbenchDe).toContain('data-testid="comparison-radar-panel"');
    expect(workbenchDe).toContain("Schaden");
    expect(workbenchDe).toContain("Speed &amp; Gefühl");
    expect(workbenchDe).toContain("AoE &amp; Clear");
    expect(workbenchDe).toContain("Kontrolle &amp; Synergie");
    expect(workbenchDe).toContain("Mana &amp; Komfort");
    expect(workbenchDe).not.toContain("Relativer Schadens-Faktor");
    expect(workbenchDe).not.toContain("Mana-Kosten &amp; Trade-offs");
    expect(workbenchDe).not.toContain("Keine weiteren Trade-offs außer Mana-Kosten");
    // Streamlined cards keep essential signals + collapsible details drawer (expanded by default)
    expect(workbenchDe).toContain("Details ausblenden");
    expect(workbenchDe).toContain(
      'aria-expanded="true" data-testid="variant-details-toggle-var-clear"',
    );
    expect(workbenchDe).toContain(
      'data-testid="variant-details-panel-var-clear"',
    );
    expect(workbenchDe).toContain(
      'data-testid="variant-macro-active-badge-var-clear"',
    );
    expect(workbenchDe).toContain("Makro aktiv");
    expect(workbenchDe).toContain(
      'data-testid="variant-macro-activate-var-boss"',
    );
    expect(workbenchDe).toContain("Für Makro");
    expect(workbenchDe).not.toContain("✓ Aktiv im Makro-Board");
    expect(workbenchDe).not.toContain("variant-macro-active-strip-");
    expect(workbenchDe).toContain("Rüstungsbruch");
    expect(workbenchDe).toContain("Schließt Lücke");
    // Rapid Attacks is a regular support (no 1-per-build limit in PoE 2) -> omit build conflict notice
    expect(workbenchDe).not.toContain("Bereits in anderem Slot aktiv:");

    // 2) MacroBoard & ComboLoopView before activating Boss Burst: ArmourBreak gap is open, Rapid Attacks duplicated
    const beforeVariantAnalysis = analyzeMacroCombos(
      buildWithVariants,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );
    const macroBeforeDe = renderToStaticMarkup(
      <MacroBoard
        build={buildWithVariants}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        comboAnalysis={beforeVariantAnalysis}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroBeforeDe).toContain("Build-weite Support-Übersicht");
    expect(macroBeforeDe).toContain("Mehrfachbelegung erkannt");
    expect(macroBeforeDe).toContain("3 Varianten");

    const comboBeforeDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={beforeVariantAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(comboBeforeDe).toContain("Fehlendes Setup:");

    // 3) Activate "Boss Burst" (which adds ArmourBreak and drops duplicate Rapid Attacks)
    const buildAfterActivate = setSlotActiveVariant(
      buildWithVariants,
      "slot-setup",
      "var-boss",
    );
    const afterVariantAnalysis = analyzeMacroCombos(
      buildAfterActivate,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    const macroAfterDe = renderToStaticMarkup(
      <MacroBoard
        build={buildAfterActivate}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        comboAnalysis={afterVariantAnalysis}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroAfterDe).toContain("Aktiv:");
    expect(macroAfterDe).toContain("Boss Burst");
    expect(macroAfterDe).toContain("Keine doppelten Supports");
    expect(macroAfterDe).toContain(resolveLocalizedText(armourBreakSupport.localizedName, "de"));

    const comboAfterDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={afterVariantAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(comboAfterDe).toContain("Dein aktiver Kombo-Loop");
    expect(comboAfterDe).not.toContain("Fehlendes Setup:");
    expect(comboAfterDe).toContain(resolveLocalizedText(armourBreakSupport.localizedName, "de"));
  });

  it("renders the 5-axis SVG VariantRadarChart in compact SkillSlotCard (collapsible toggle + expanded active variant only) and Micro Workbench (1–3 variants overlaid) in EN & DE", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.name === "Lunar Assault");
    const rapidAttacks = POE2_SUPPORTS.find((s) => s.name === "Rapid Attacks I");
    const iceBite = POE2_SUPPORTS.find((s) => s.name === "Ice Bite I");
    const elementalArmament = POE2_SUPPORTS.find(
      (s) => s.name === "Elemental Armament I",
    );
    const controlSupport = POE2_SUPPORTS.find((s) => s.addsProduces.length > 0);
    expect(lunarAssault).toBeDefined();
    expect(rapidAttacks).toBeDefined();
    expect(iceBite).toBeDefined();
    expect(elementalArmament).toBeDefined();
    expect(controlSupport).toBeDefined();
    if (
      !lunarAssault ||
      !rapidAttacks ||
      !iceBite ||
      !elementalArmament ||
      !controlSupport
    ) {
      return;
    }

    const build = createEmptyBuildPlan({
      id: "b-radar-test",
      name: "Frost Wolf Radar",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-active",
          variants: [
            {
              id: "var-active",
              name: "Smooth Clear",
              supportIds: [
                rapidAttacks.id,
                iceBite.id,
                elementalArmament.id,
              ],
            },
            {
              id: "var-boss",
              name: "Boss Burst",
              supportIds: [elementalArmament.id],
            },
            {
              id: "var-control",
              name: "Control Setup",
              supportIds: [controlSupport.id],
            },
          ],
        },
      ],
    });

    // 1) MacroBoard renders compact card with Support Profile toggle collapsed by default
    const macroHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={build}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroHtmlEn).toContain('data-testid="skill-radar-toggle-slot-lunar"');
    expect(macroHtmlEn).toContain('aria-expanded="false"');
    expect(macroHtmlEn).toContain("Support Profile");

    // 2) Expanded SkillSlotCard renders active variant ONLY on the 5-axis radar
    const expandedCardHtmlEn = renderToStaticMarkup(
      <SkillSlotCard
        build={build}
        slot={build.skillSlots[0]!}
        skill={lunarAssault}
        skillsById={new Map(POE2_SKILLS.map((s) => [s.id, s]))}
        supportsById={new Map(POE2_SUPPORTS.map((s) => [s.id, s]))}
        locale="en"
        messages={getUiMessages("en")}
        defaultRadarExpanded
        onPickSkill={() => {}}
        onChangeFocus={() => {}}
        onRemoveSlot={() => {}}
        onOptimizeSupports={() => {}}
      />,
    );
    expect(expandedCardHtmlEn).toContain('data-testid="macro-skill-radar"');
    expect(expandedCardHtmlEn).toContain('data-radar-ring="neutral"');
    expect(expandedCardHtmlEn).toContain('data-radar-variant="var-active"');
    expect(expandedCardHtmlEn).not.toContain('data-radar-variant="var-boss"');
    expect(expandedCardHtmlEn).not.toContain(
      'data-radar-variant="var-control"',
    );
    expect(expandedCardHtmlEn).toContain("Active Support Profile");
    // Elemental Armament works on the 80% cold damage: 1.16 x 1.15 speed
    expect(expandedCardHtmlEn).toContain("+33.4%");
    expect(expandedCardHtmlEn).toContain("+15%");
    expect(expandedCardHtmlEn).toContain("+20% Mana");
    expect(expandedCardHtmlEn).toContain('role="img"');

    // 2) Micro Workbench: comparison radar overlays all 3 variants in German with legend & real values
    const workbenchHtmlDe = renderToStaticMarkup(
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
    expect(workbenchHtmlDe).toContain('data-testid="comparison-radar-panel"');
    expect(workbenchHtmlDe).toContain("Varianten-Profil (Netzdiagramm)");
    expect(workbenchHtmlDe).toContain('data-radar-ring="neutral"');
    expect(workbenchHtmlDe).toContain('data-radar-variant="var-active"');
    expect(workbenchHtmlDe).toContain('data-radar-variant="var-boss"');
    expect(workbenchHtmlDe).toContain('data-radar-variant="var-control"');
    expect(workbenchHtmlDe).toContain("Schaden");
    expect(workbenchHtmlDe).toContain("Speed &amp; Gefühl");
    expect(workbenchHtmlDe).toContain("AoE &amp; Clear");
    expect(workbenchHtmlDe).toContain("Kontrolle &amp; Synergie");
    expect(workbenchHtmlDe).toContain("Mana &amp; Komfort");
    expect(workbenchHtmlDe).toContain(
      "Gestrichelte Linie = Neutral-Basis (0 %)",
    );

    // 3) SkillSocketBar highlights radar-contributing supports and dims non-contributors
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));
    const highlightedBarHtml = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id, iceBite.id, elementalArmament.id]}
        supportsById={supportsById}
        socketCount={5}
        density="macro"
        locale="en"
        messages={getUiMessages("en")}
        highlightedSupportIds={new Set([rapidAttacks.id])}
      />,
    );
    expect(highlightedBarHtml).toContain('data-radar-highlighted="true"');
    expect(highlightedBarHtml).toContain('data-radar-highlighted="false"');
    expect(highlightedBarHtml).toContain("opacity-35");
  });

  it("visually connects the edited variant card to the Support Explorer across columns 1-3, separates Editing from Macro-Active status, and renders the Explorer context bar & quick switcher in EN/DE", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.name === "Lunar Assault");
    const rapidAttacks = POE2_SUPPORTS.find((s) => s.name === "Rapid Attacks I");
    const iceBite = POE2_SUPPORTS.find((s) => s.name === "Ice Bite I");
    const elementalArmament = POE2_SUPPORTS.find(
      (s) => s.name === "Elemental Armament I",
    );
    expect(lunarAssault).toBeDefined();
    expect(rapidAttacks).toBeDefined();
    expect(iceBite).toBeDefined();
    expect(elementalArmament).toBeDefined();
    if (!lunarAssault || !rapidAttacks || !iceBite || !elementalArmament) {
      return;
    }

    const buildThreeVariants = createEmptyBuildPlan({
      id: "b-ux-bridge-3",
      name: "Frost Wolf Bridge",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-clear",
          variants: [
            {
              id: "var-clear",
              name: "Smooth Clear",
              supportIds: [rapidAttacks.id, iceBite.id],
            },
            {
              id: "var-boss",
              name: "Boss Burst",
              supportIds: [elementalArmament.id],
            },
            {
              id: "var-control",
              name: "Control Setup",
              supportIds: [],
            },
          ],
        },
      ],
    });

    // 1) Column 1 edited AND active on Macro Board (German): both states clearly separated
    const col1HtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildThreeVariants}
        slot={buildThreeVariants.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        initialEditingVariantId="var-clear"
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(col1HtmlDe).toContain('data-testid="variant-card-var-clear"');
    expect(col1HtmlDe).toContain(
      'data-testid="variant-card-var-clear" data-editing="true" data-active-macro="true" aria-current="true"',
    );
    expect(col1HtmlDe).toContain(
      'data-testid="variant-macro-active-badge-var-clear"',
    );
    expect(col1HtmlDe).not.toContain(
      'data-testid="variant-macro-active-strip-var-clear"',
    );
    expect(col1HtmlDe).toContain(
      'data-testid="variant-macro-activate-var-boss"',
    );
    expect(col1HtmlDe).toContain("border-border-brass");
    expect(col1HtmlDe).toContain("xl:rounded-b-none xl:border-b-0");
    expect(col1HtmlDe).toContain('data-testid="variant-explorer-bridge"');
    expect(col1HtmlDe).toContain(
      'data-bridge-column="1" data-bridge-variant="var-clear"',
    );
    expect(col1HtmlDe).not.toContain("<span>▾</span>");
    expect(col1HtmlDe).toContain('data-testid="variant-explorer-mobile-bridge"');
    expect(col1HtmlDe).toContain(
      'data-testid="connected-support-explorer" data-connected-variant="var-clear" data-connected-column="1"',
    );
    expect(col1HtmlDe).toContain("xl:rounded-tl-none");
    expect(col1HtmlDe).toContain('data-testid="explorer-editing-context-bar"');
    expect(col1HtmlDe).toContain("Bestücke Variante:");
    expect(col1HtmlDe).not.toContain("Aktiv im Makro-Board</span>");
    expect(col1HtmlDe).toContain(
      'data-testid="explorer-editing-variant-name"',
    );
    expect(col1HtmlDe).not.toContain(
      'data-testid="explorer-variant-quick-switcher"',
    );

    // 2) Column 2 edited (middle column, NOT active on Macro Board, English)
    const col2HtmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildThreeVariants}
        slot={buildThreeVariants.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        initialEditingVariantId="var-boss"
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    expect(col2HtmlEn).toContain(
      'data-testid="variant-card-var-clear" data-editing="false" data-active-macro="true"',
    );
    expect(col2HtmlEn).toContain(
      'data-testid="variant-card-var-boss" data-editing="true" data-active-macro="false" aria-current="true"',
    );
    expect(col2HtmlEn).toContain(
      'data-bridge-column="2" data-bridge-variant="var-boss"',
    );
    expect(col2HtmlEn).toContain(
      'data-testid="connected-support-explorer" data-connected-variant="var-boss" data-connected-column="2"',
    );
    expect(col2HtmlEn).not.toContain("xl:rounded-tl-none");
    expect(col2HtmlEn).not.toContain("xl:rounded-tr-none");
    expect(col2HtmlEn).toContain(
      'data-testid="variant-macro-active-badge-var-clear"',
    );
    expect(col2HtmlEn).toContain("Macro Active");
    expect(col2HtmlEn).toContain(
      'data-testid="variant-macro-activate-var-boss"',
    );
    expect(col2HtmlEn).toContain("Use on Macro");
    expect(col2HtmlEn).toContain("Socketing into:");
    expect(col2HtmlEn).not.toContain(
      'data-testid="explorer-variant-quick-switcher"',
    );
    // Streamlined cards: variant with supports has collapsible Details drawer expanded by default; empty variant omits it
    expect(col2HtmlEn).toContain("Hide details");
    expect(col2HtmlEn).toContain(
      'aria-expanded="true" data-testid="variant-details-toggle-var-clear"',
    );
    expect(col2HtmlEn).toContain(
      'data-testid="variant-details-panel-var-clear"',
    );
    expect(col2HtmlEn).not.toContain(
      'data-testid="variant-details-toggle-var-control"',
    );
    expect(col2HtmlEn).not.toContain(
      'data-testid="variant-details-panel-var-control"',
    );

    // 3) Column 3 edited (rightmost column): top-right corner merges cleanly
    const col3HtmlEn = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildThreeVariants}
        slot={buildThreeVariants.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        initialEditingVariantId="var-control"
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(col3HtmlEn).toContain(
      'data-bridge-column="3" data-bridge-variant="var-control"',
    );
    expect(col3HtmlEn).toContain(
      'data-testid="connected-support-explorer" data-connected-variant="var-control" data-connected-column="3"',
    );
    expect(col3HtmlEn).toContain("xl:rounded-tr-none");

    // 4) 2-variant layout uses lg breakpoints and merges column 2 right corner
    const buildTwoVariants = createEmptyBuildPlan({
      id: "b-ux-bridge-2",
      name: "Two Variants",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-a",
          variants: [
            { id: "var-a", name: "Clear", supportIds: [rapidAttacks.id] },
            { id: "var-b", name: "Burst", supportIds: [elementalArmament.id] },
          ],
        },
      ],
    });
    const twoColHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildTwoVariants}
        slot={buildTwoVariants.skillSlots[0]!}
        skill={lunarAssault}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        initialEditingVariantId="var-b"
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );
    expect(twoColHtml).toContain("lg:rounded-b-none lg:border-b-0");
    expect(twoColHtml).toContain("lg:rounded-tr-none");
    expect(twoColHtml).toContain('data-bridge-column="2"');
    expect(twoColHtml).toContain('aria-label="Duplicate Clear"');
    expect(twoColHtml).toContain("⧉");
    expect(twoColHtml).not.toContain(">Duplicate<");

    // 5) 1-variant layout merges full width without quick switcher
    const buildOneVariant = createEmptyBuildPlan({
      id: "b-ux-bridge-1",
      name: "One Variant",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-only",
          variants: [
            { id: "var-only", name: "Default", supportIds: [rapidAttacks.id] },
          ],
        },
      ],
    });
    const oneColHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildOneVariant}
        slot={buildOneVariant.skillSlots[0]!}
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
    expect(oneColHtml).toContain(
      "rounded-t-[var(--radius-card)] rounded-b-none border-x-2 border-t-2 border-b-0",
    );
    expect(oneColHtml).toContain(
      "rounded-b-[var(--radius-card)] rounded-t-none",
    );
    expect(oneColHtml).not.toContain(
      'data-testid="variant-macro-active-badge-var-only"',
    );
    expect(oneColHtml).not.toContain(
      'data-testid="variant-macro-activate-var-only"',
    );
    expect(oneColHtml).not.toContain(
      'data-testid="explorer-variant-quick-switcher"',
    );

    // 6) 0-variant layout shows neutral explorer frame + localized empty hint
    const buildZeroVariants = createEmptyBuildPlan({
      id: "b-ux-bridge-0",
      name: "Empty Slot",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          variants: [],
        },
      ],
    });
    const zeroHtmlDe = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={buildZeroVariants}
        slot={buildZeroVariants.skillSlots[0]!}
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
    expect(zeroHtmlDe).toContain(
      'data-testid="connected-support-explorer" data-connected-variant="none" data-connected-column="0"',
    );
    expect(zeroHtmlDe).not.toContain('data-testid="variant-explorer-bridge"');
    expect(zeroHtmlDe).toContain(
      "Beim ersten Sockeln wird automatisch die Standard-Variante angelegt.",
    );
  });

  it("shows the cross-slot conflict callout on variant cards only for exact Lineage support duplicates", () => {
    const setupSkill = POE2_SKILLS.find((skill) => skill.id === "LunarAssault");
    const otherSkill = POE2_SKILLS.find(
      (skill) => skill.id !== setupSkill?.id,
    );
    const regularTier1 = POE2_SUPPORTS.find(
      (support) =>
        !support.isLineage &&
        support.gemFamily &&
        POE2_SUPPORTS.some(
          (other) =>
            !other.isLineage &&
            other.id !== support.id &&
            other.gemFamily === support.gemFamily,
        ),
    );
    const regularSameFamily = regularTier1
      ? POE2_SUPPORTS.find(
          (support) =>
            !support.isLineage &&
            support.id !== regularTier1.id &&
            support.gemFamily === regularTier1.gemFamily,
        )
      : undefined;
    const lineageSupport = POE2_SUPPORTS.find((support) => support.isLineage);

    expect(setupSkill).toBeDefined();
    expect(otherSkill).toBeDefined();
    expect(regularTier1).toBeDefined();
    expect(regularSameFamily).toBeDefined();
    expect(lineageSupport).toBeDefined();
    if (
      !setupSkill ||
      !otherSkill ||
      !regularTier1 ||
      !regularSameFamily ||
      !lineageSupport
    ) {
      return;
    }

    // 1) Regular exact duplicate + same-family overlap -> no conflict notice shown
    const regularOnlyBuild = createEmptyBuildPlan({
      id: "b-regular-dup",
      name: "Regular Duplicate Test",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-a",
          role: "clear",
          skillId: setupSkill.id,
          activeVariantId: "var-a",
          variants: [
            {
              id: "var-a",
              name: "Standard",
              supportIds: [regularTier1.id, regularSameFamily.id],
            },
          ],
        },
        {
          id: "slot-b",
          role: "utility",
          skillId: otherSkill.id,
          activeVariantId: "var-b",
          variants: [
            {
              id: "var-b",
              name: "Standard",
              supportIds: [regularTier1.id],
            },
          ],
        },
      ],
    });

    const regularHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={regularOnlyBuild}
        slot={regularOnlyBuild.skillSlots[0]!}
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
    expect(regularHtml).not.toContain("Bereits in anderem Slot aktiv:");
    expect(regularHtml).not.toContain("variant-lineage-build-conflicts-var-a");

    // 2) Exact Lineage duplicate across slots -> conflict notice IS shown (only for the Lineage gem)
    const lineageBuild = createEmptyBuildPlan({
      id: "b-lineage-dup",
      name: "Lineage Duplicate Test",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-a",
          role: "clear",
          skillId: setupSkill.id,
          activeVariantId: "var-a",
          variants: [
            {
              id: "var-a",
              name: "Standard",
              supportIds: [regularTier1.id, lineageSupport.id],
            },
          ],
        },
        {
          id: "slot-b",
          role: "utility",
          skillId: otherSkill.id,
          activeVariantId: "var-b",
          variants: [
            {
              id: "var-b",
              name: "Standard",
              supportIds: [regularTier1.id, lineageSupport.id],
            },
          ],
        },
      ],
    });

    const lineageHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={lineageBuild}
        slot={lineageBuild.skillSlots[0]!}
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
    expect(lineageHtml).toContain('data-testid="variant-lineage-build-conflicts-var-a"');
    expect(lineageHtml).toContain("Bereits in anderem Slot aktiv:");
    expect(lineageHtml).toContain(`>${lineageSupport.localizedName.de}</strong> →`);
    expect(lineageHtml).not.toContain(`>${regularTier1.localizedName.de}</strong> →`);
  });

  it("shows a bonus for distance the skill cannot use as 0% with the reason (#394)", () => {
    const render = (skillId: string, supportId: string, locale: "de" | "en") => {
      const build = createEmptyBuildPlan({
        id: "b-distance",
        name: "Distance",
        className: "Druid",
        skillSlots: [
          {
            id: "slot-a",
            role: "payoff",
            skillId,
            activeVariantId: "var-a",
            variants: [{ id: "var-a", name: "Standard", supportIds: [supportId] }],
          },
        ],
      });
      const html = renderToStaticMarkup(
        <SupportExplorerWorkbench
          build={build}
          slot={build.skillSlots[0]!}
          skill={TEST_SKILLS_BY_ID.get(skillId)!}
          skills={POE2_SKILLS}
          supports={POE2_SUPPORTS}
          locale={locale}
          messages={getUiMessages(locale)}
          onBackToMacroBoard={() => {}}
          onSelectSlot={() => {}}
          onUpdateSlotSupports={() => {}}
        />,
      );
      const start = html.indexOf('data-testid="variant-missed-bonuses-var-a"');
      return start < 0 ? undefined : html.slice(start, html.indexOf("</ul>", start));
    };

    const longshot = render("WolfShred", "FarCombatSupportTwo", "de");
    expect(longshot).toContain(">0%<");
    expect(longshot).toContain("Kein Bonus bis 3,5 m Abstand, der volle ab 7 m.");
    expect(render("WolfShred", "FarCombatSupportTwo", "en")).toContain("No bonus within 3.5 metres");
    expect(render("LightningArrow", "CloseCombatSupportTwo", "de")).toContain(
      "Voller Bonus bis 1 m Abstand, ab 3,5 m keiner mehr.",
    );
    expect(render("LightningArrow", "CloseCombatSupportTwo", "en")).toContain(
      "Full bonus within 1 metre",
    );
    expect(render("LightningArrow", "FarCombatSupportTwo", "de")).toBeUndefined();
  });
  it("names the skill of the build that covers a support (#329)", () => {
    const render = (locale: "de" | "en", otherSkillId: string) => {
      const build = createEmptyBuildPlan({
        id: "b-covered",
        name: "Covered",
        className: "Druid",
        skillSlots: [
          {
            id: "slot-a",
            role: "clear",
            skillId: "WolfShred",
            activeVariantId: "var-a",
            variants: [{ id: "var-a", name: "Standard", supportIds: ["FrozenSpiteSupport"] }],
          },
          { id: "slot-b", role: "utility", skillId: otherSkillId, variants: [] },
        ],
      });
      const html = renderToStaticMarkup(
        <SupportExplorerWorkbench
          build={build}
          slot={build.skillSlots[0]!}
          skill={TEST_SKILLS_BY_ID.get("WolfShred")!}
          skills={POE2_SKILLS}
          supports={POE2_SUPPORTS}
          locale={locale}
          messages={getUiMessages(locale)}
          onBackToMacroBoard={() => {}}
          onSelectSlot={() => {}}
          onUpdateSlotSupports={() => {}}
        />,
      );
      const start = html.indexOf('data-testid="variant-covered-supports-var-a"');
      return start < 0 ? undefined : html.slice(start, html.indexOf("</ul>", start));
    };

    expect(render("de", "HeraldOfIce")).toContain("Herold des Eises deckt das weitgehend ab.");
    expect(render("en", "HeraldOfIce")).toContain("Herald of Ice already covers most of this.");
    expect(render("de", "HeraldOfThunder")).toBeUndefined();
  });
});
