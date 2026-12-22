import {
  analyzeMacroCombos,
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
  GEM_ICON_BASE_URL,
  isSupportCompatible,
  MECHANIC_TAGS,
  resolveGemIconUrl,
  setSlotActiveVariant,
  setSlotVariantSupports,
} from "@poe2-planner/domain";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { GemIconOrb } from "./components/GemIconOrb";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import {
  FilledSupportSocket,
  SkillSocketBar,
} from "./components/SkillSocketBar";
import {
  removeSupportFromSlotVariant,
  SupportExplorerWorkbench,
} from "./components/SupportExplorerWorkbench";
import { SupportVariantComparisonPanel } from "./components/SupportVariantComparisonPanel";
import { TopDownSkillPickerModal } from "./components/TopDownSkillPickerModal";
import { getMechanicLabel } from "./i18n/mechanics";
import { getUiMessages } from "./i18n/messages";
import { quickAddSetupSkill } from "./state/quick-add-setup-skill";

const NOOP_MACRO_HANDLERS = {
  onCreateDefaultSlots: () => {},
  onAddEmptySlot: () => {},
  onAddSlotWithSkill: () => {},
  onQuickAddSetupSkill: () => {},
  onAssignSkill: () => {},
  onChangeSlotRole: () => {},
  onClearSkillSlot: () => {},
  onRemoveSlot: () => {},
  onOptimizeSupports: () => {},
} as const;

describe("web UI render smoke checks", () => {
  it("loads all 10 PoE 2 classes from data/generated/tree.json via virtual module", () => {
    expect(POE2_CLASSES).toHaveLength(10);
    const druid = POE2_CLASSES.find((item) => item.name === "Druid");
    expect(druid?.ascendancies).toEqual(["Oracle", "Shaman"]);
  });

  it("renders the English startscreen by default when no builds exist", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("PoE 2 Build &amp; Support Planner");
    expect(html).toContain("Create your first build");
    expect(html).toContain("Import Build JSON");
    expect(html).toContain("Druid");
    expect(html).toContain("Sorceress");
  });

  it("renders BuildProfileCard with active focus tags and German localization", () => {
    const build = createEmptyBuildPlan({
      id: "build-druid-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee", "LegacyCustomTag"],
    });

    const htmlDe = renderToStaticMarkup(
      <BuildProfileCard
        build={build}
        classes={POE2_CLASSES}
        locale="de"
        messages={getUiMessages("de")}
        onUpdateMeta={() => {}}
        onToggleFocusTag={() => {}}
        onClearAllFocusTags={() => {}}
        onDuplicateBuild={() => {}}
        onExportBuild={() => {}}
        onDeleteBuild={() => {}}
      />,
    );

    expect(htmlDe).toContain("Build-Profil");
    expect(htmlDe).toContain("Schema v1");
    expect(htmlDe).toContain("Gestaltwandeln");
    expect(htmlDe).toContain("Kälte");
    expect(htmlDe).toContain("Nahkampf");
    expect(htmlDe).toContain("LegacyCustomTag");
    expect(htmlDe).toContain("Eigener Tag");
  });

  it("renders ImportExportModal with schemaVersion 1 export payload", () => {
    const build = createEmptyBuildPlan({
      id: "build-export-1",
      name: "Storm Weaver",
      className: "Sorceress",
      ascendancyName: "Stormweaver",
      focusTags: ["Lightning", "Spell"],
    });

    const html = renderToStaticMarkup(
      <ImportExportModal
        activeBuild={build}
        initialTab="export"
        locale="en"
        messages={getUiMessages("en")}
        onImportSuccess={() => {}}
        onClose={() => {}}
      />,
    );

    expect(html).toContain(
      `&quot;schemaVersion&quot;: ${BUILD_PLAN_SCHEMA_VERSION}`,
    );
    expect(html).toContain("Storm Weaver");
    expect(html).toContain("Download .json");
  });

  it("loads full skills and supports catalogs from generated data via virtual modules", () => {
    expect(POE2_SKILLS.length).toBeGreaterThan(500);
    expect(POE2_SUPPORTS.length).toBeGreaterThan(600);
    expect(
      POE2_SUPPORTS.some((support) => support.addsProduces.length > 0),
    ).toBe(true);
  });

  it("provides localized labels in EN and DE for every MechanicTag", () => {
    for (const mechanic of MECHANIC_TAGS) {
      expect(getMechanicLabel(mechanic, "en").length).toBeGreaterThan(0);
      expect(getMechanicLabel(mechanic, "de").length).toBeGreaterThan(0);
    }
    expect(getMechanicLabel("Freeze", "en")).toBe("Freeze");
    expect(getMechanicLabel("Freeze", "de")).toBe("Einfrieren");
    expect(getMechanicLabel("ArmourBreak", "de")).toBe("Rüstungsbruch");
  });

  it("renders MacroBoard with all 5 roles, 1-click default slots CTA, and assigned skill cards in German", () => {
    const sampleSkill = POE2_SKILLS.find((skill) =>
      skill.tags.includes("wolf"),
    );
    const sampleSupport = POE2_SUPPORTS[0];
    expect(sampleSkill).toBeDefined();
    expect(sampleSupport).toBeDefined();
    if (!sampleSkill || !sampleSupport) return;

    const emptyBuild = createEmptyBuildPlan({
      id: "b-empty",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
    });

    const emptyHtml = renderToStaticMarkup(
      <MacroBoard
        build={emptyBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );

    expect(emptyHtml).toContain("Makro-Rollen-Board");
    expect(emptyHtml).toContain("Standard-5-Rollen anlegen");
    expect(emptyHtml).toContain("Clear / Allrounder");
    expect(emptyHtml).toContain("Setup / Generator");
    expect(emptyHtml).toContain("Boss / Payoff");
    expect(emptyHtml).toContain("Utility / Mobility");
    expect(emptyHtml).toContain("Spirit / Buffs");

    const populatedBuild = createEmptyBuildPlan({
      id: "b-pop",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
      skillSlots: [
        {
          id: "slot-clear-1",
          role: "clear",
          skillId: sampleSkill.id,
          activeVariantId: "var-1",
          variants: [
            {
              id: "var-1",
              name: "Mapping",
              supportIds: [sampleSupport.id],
            },
          ],
        },
      ],
    });

    const populatedHtml = renderToStaticMarkup(
      <MacroBoard
        build={populatedBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );

    expect(populatedHtml).toContain(sampleSkill.name);
    expect(populatedHtml).toContain("Supports optimieren");
    expect(populatedHtml).toContain("Mapping");
    expect(populatedHtml).toContain(sampleSupport.name);
  });

  it("renders open setup gaps with profile skill & compatible support suggestions, then live-updates to active Producer -> Consumer links", () => {
    const freezePayoffSkill = POE2_SKILLS.find(
      (skill) =>
        skill.consumes.includes("Freeze") && !skill.produces.includes("Freeze"),
    );
    expect(freezePayoffSkill).toBeDefined();
    if (!freezePayoffSkill) return;

    const buildWithGap = createEmptyBuildPlan({
      id: "b-freeze-gap",
      name: "Frost Payoff",
      className: "Druid",
      focusTags: ["Cold", "Melee", "Shapeshift"],
      skillSlots: [
        {
          id: "slot-setup-empty",
          role: "setup",
          variants: [],
        },
        {
          id: "slot-payoff-1",
          role: "payoff",
          skillId: freezePayoffSkill.id,
          variants: [],
        },
      ],
    });

    const gapAnalysis = analyzeMacroCombos(
      buildWithGap,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );
    const freezeGap = gapAnalysis.missingMechanics.find(
      (gap) => gap.mechanic === "Freeze",
    );
    expect(freezeGap).toBeDefined();
    expect(freezeGap?.suggestions.skills.length).toBeGreaterThan(0);
    if (!freezeGap) return;

    const firstSuggestedSkill = freezeGap.suggestions.skills[0];
    expect(firstSuggestedSkill).toBeDefined();
    if (!firstSuggestedSkill) return;

    // 1) Render with open Freeze gap (EN + DE)
    const gapHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={buildWithGap}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(gapHtmlEn).toContain("Combo Loop &amp; Synergies");
    expect(gapHtmlEn).toContain("Missing Setup:");
    expect(gapHtmlEn).toContain("Freeze");
    expect(gapHtmlEn).toContain(firstSuggestedSkill.skill.name);
    expect(gapHtmlEn).toContain("Missing:");

    const gapHtmlDe = renderToStaticMarkup(
      <MacroBoard
        build={buildWithGap}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(gapHtmlDe).toContain("Fehlendes Setup:");
    expect(gapHtmlDe).toContain("Einfrieren");
    expect(gapHtmlDe).toContain("Fehlt:");

    // 2) 1-click quick-add fills the existing empty setup slot and closes the gap live
    const updatedBuild = quickAddSetupSkill(
      buildWithGap,
      firstSuggestedSkill.skill.id,
      (role) => `slot-${role}-new`,
    );
    expect(updatedBuild.skillSlots).toHaveLength(2);
    expect(updatedBuild.skillSlots[0]?.skillId).toBe(
      firstSuggestedSkill.skill.id,
    );

    const linkedHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={updatedBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(linkedHtmlEn).toContain("Active Producer → Consumer Links");
    expect(linkedHtmlEn).toContain(firstSuggestedSkill.skill.name);
    expect(linkedHtmlEn).toContain(freezePayoffSkill.name);
    expect(linkedHtmlEn).toContain("Produces:");
    expect(linkedHtmlEn).toContain("Consumes:");
    expect(linkedHtmlEn).not.toContain("Missing Setup:");
  });

  it("shows RPN-compatible support suggestions with target slots and updates links live when a mechanic-adding support is active", () => {
    // Find a real (payoffSkill, fillerSupport, mechanic) triplet from generated data
    // where the payoff skill consumes `mechanic` (without producing it) and a compatible
    // support adds `mechanic` to `addsProduces`.
    let matchedTrip:
      | {
          readonly skill: (typeof POE2_SKILLS)[number];
          readonly support: (typeof POE2_SUPPORTS)[number];
          readonly mechanic: (typeof MECHANIC_TAGS)[number];
        }
      | undefined;

    for (const skill of POE2_SKILLS) {
      for (const mechanic of skill.consumes) {
        if (skill.produces.includes(mechanic)) continue;
        const support = POE2_SUPPORTS.find(
          (candidate) =>
            candidate.addsProduces.includes(mechanic) &&
            isSupportCompatible(skill, candidate, []),
        );
        if (support) {
          matchedTrip = { skill, support, mechanic };
          break;
        }
      }
      if (matchedTrip) break;
    }

    expect(matchedTrip).toBeDefined();
    if (!matchedTrip) return;

    const buildBeforeSupport = createEmptyBuildPlan({
      id: "b-sup-before",
      name: "Support Synergy Test",
      className: "Warrior",
      skillSlots: [
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: matchedTrip.skill.id,
          variants: [],
        },
      ],
    });

    const beforeHtml = renderToStaticMarkup(
      <MacroBoard
        build={buildBeforeSupport}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(beforeHtml).toContain("Missing Setup:");
    expect(beforeHtml).toContain("Compatible Producer Supports");
    expect(beforeHtml).toContain("Fits:");
    expect(beforeHtml).toContain(matchedTrip.skill.name);

    const buildWithSupport = createEmptyBuildPlan({
      id: "b-sup-after",
      name: "Support Synergy Test",
      className: "Warrior",
      skillSlots: [
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: matchedTrip.skill.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Self-Setup",
              supportIds: [matchedTrip.support.id],
            },
          ],
        },
      ],
    });

    const afterHtml = renderToStaticMarkup(
      <MacroBoard
        build={buildWithSupport}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(afterHtml).toContain("Active Producer → Consumer Links");
    expect(afterHtml).toContain("Self-Combo");
    expect(afterHtml).toContain(matchedTrip.support.name);
    expect(afterHtml).toContain("+Support");
  });

  it("quickAddSetupSkill creates a new setup slot when none is empty and avoids duplicates", () => {
    const base = createEmptyBuildPlan({
      id: "b-quick",
      name: "Quick Add",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-setup-1",
          role: "setup",
          skillId: "existing-setup",
          variants: [],
        },
      ],
    });

    const added = quickAddSetupSkill(base, "new-setup", (role) => `new-${role}`);
    expect(added.skillSlots).toHaveLength(2);
    expect(added.skillSlots[1]).toMatchObject({
      id: "new-setup",
      role: "setup",
      skillId: "new-setup",
    });

    const duplicate = quickAddSetupSkill(
      added,
      "new-setup",
      (role) => `dup-${role}`,
    );
    expect(duplicate).toBe(added);
  });

  it("renders TopDownSkillPickerModal with highlighted profile archetypes and Shapeshift subforms", () => {
    const html = renderToStaticMarkup(
      <TopDownSkillPickerModal
        role="clear"
        focusTags={["Shapeshift", "Wolf", "Cold"]}
        skills={POE2_SKILLS}
        locale="en"
        messages={getUiMessages("en")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    );

    expect(html).toContain("Choose Skill");
    expect(html).toContain("Clear / Allrounder");
    expect(html).toContain("Shapeshift");
    expect(html).toContain("Matches Profile");
    expect(html).toContain("Bear (");
    expect(html).toContain("Wolf (");
    expect(html).toContain("Wyvern (");
    expect(html).toContain("Elemental Spells");
    expect(html).toContain("Melee");
    expect(html).toContain("All Skills");
  });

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

    // Full-view navigation & role context header
    expect(htmlDe).toContain("← Zurück zum Makro-Board");
    expect(htmlDe).toContain(setupSkill.name);
    expect(htmlDe).toContain("Rolle: Setup / Generator");
    expect(htmlDe).toContain("Fokus auf Kontrolle");

    // Socket limit 2-5
    expect(htmlDe).toContain("Socket-Limit");
    expect(htmlDe).toContain("0 / 5 Sockets belegt");

    // Lineage & Untiered beginner explanations
    expect(htmlDe).toContain("Was sind Lineage-Supports?");
    expect(htmlDe).toContain("ausgeblendet");
    expect(htmlDe).toContain("Ohne Tier (Tier 0):");
    expect(htmlDe).toContain("Supports ohne Tier (Tier 0) einbeziehen");

    // All 5 required categories
    expect(htmlDe).toContain("Empfohlen für Rolle");
    expect(htmlDe).toContain("Schaden");
    expect(htmlDe).toContain("Clear / AoE");
    expect(htmlDe).toContain("Kontrolle &amp; Synergie");
    expect(htmlDe).toContain("Komfort &amp; Defensive");

    // Cross-slot usage notice for Rapid Attacks used in Clear slot
    expect(htmlDe).toContain("Bereits genutzt in:");
    expect(htmlDe).toContain(otherSkill.name);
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
    expect(htmlEn).toContain("Role: Setup / Generator");
    expect(htmlEn).toContain("Recommended for Role");
    expect(htmlEn).toContain("What are Lineage Supports?");
    expect(htmlEn).toContain("Untiered Supports:");
    expect(htmlEn).toContain("Closes Build Gap:");
    expect(htmlEn).toContain("Armour Break");
  });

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
    // Rapid Attacks is also active in payoff slot -> build conflict notice
    expect(workbenchDe).toContain("Bereits in anderem Slot aktiv:");

    // 2) MacroBoard before activating Boss Burst: ArmourBreak gap is open, Rapid Attacks duplicated
    const macroBeforeDe = renderToStaticMarkup(
      <MacroBoard
        build={buildWithVariants}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroBeforeDe).toContain("Build-weite Support-Übersicht");
    expect(macroBeforeDe).toContain("Fehlendes Setup:");
    expect(macroBeforeDe).toContain("Mehrfachbelegung erkannt");
    expect(macroBeforeDe).toContain("3 Varianten");

    // 3) Activate "Boss Burst" (which adds ArmourBreak and drops duplicate Rapid Attacks)
    const buildAfterActivate = setSlotActiveVariant(
      buildWithVariants,
      "slot-setup",
      "var-boss",
    );

    const macroAfterDe = renderToStaticMarkup(
      <MacroBoard
        build={buildAfterActivate}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroAfterDe).toContain("Aktiv:");
    expect(macroAfterDe).toContain("Boss Burst");
    expect(macroAfterDe).toContain("Aktive Producer → Consumer-Verbindungen");
    expect(macroAfterDe).not.toContain("Fehlendes Setup:");
    expect(macroAfterDe).toContain("Keine doppelten Supports");
    expect(macroAfterDe).toContain(armourBreakSupport.name);
  });

  it("renders PoE-2 SkillSocketBar with Str/Dex/Int/Hybrid color coding, empty sockets, lineage markers, and both Macro + Comparison views", () => {
    const lunarAssault = POE2_SKILLS.find((skill) => skill.id === "LunarAssault");
    const rapidAttacks = POE2_SUPPORTS.find(
      (support) => support.id === "RapidAttacksSupport",
    );
    const iceBite = POE2_SUPPORTS.find(
      (support) => support.id === "IceBiteSupport",
    );
    const elementalArmament = POE2_SUPPORTS.find(
      (support) => support.id === "ElementalArmamentSupport",
    );
    const lineageSupport = POE2_SUPPORTS.find((support) => support.isLineage);

    expect(lunarAssault).toBeDefined();
    expect(rapidAttacks).toBeDefined();
    expect(iceBite).toBeDefined();
    expect(elementalArmament).toBeDefined();
    expect(lineageSupport).toBeDefined();
    if (
      !lunarAssault ||
      !rapidAttacks ||
      !iceBite ||
      !elementalArmament ||
      !lineageSupport
    ) {
      return;
    }

    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    // 1) Standalone SkillSocketBar with hybrid skill + 3 attribute colors + 1 lineage + 1 empty socket
    const barHtmlEn = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[
          rapidAttacks.id,
          iceBite.id,
          elementalArmament.id,
          lineageSupport.id,
        ]}
        supportsById={supportsById}
        socketCount={5}
        density="macro"
        locale="en"
        messages={getUiMessages("en")}
        onEmptySocketClick={() => {}}
      />,
    );

    expect(barHtmlEn).toContain('data-testid="skill-socket-bar"');
    expect(barHtmlEn).toContain('data-socket-color="strInt"');
    expect(barHtmlEn).toContain('data-socket-color="dex"');
    expect(barHtmlEn).toContain('data-socket-color="int"');
    expect(barHtmlEn).toContain('data-socket-color="str"');
    expect(barHtmlEn).toContain('data-socket-lineage="true"');
    expect(barHtmlEn).toContain('data-socket-state="empty"');
    expect(barHtmlEn).toContain("LA");
    expect(barHtmlEn).toContain("RA");
    expect(barHtmlEn).toContain("IB");
    expect(barHtmlEn).toContain("EA");
    expect(barHtmlEn).toContain("Rapid Attacks I");
    expect(barHtmlEn).toContain("Ice Bite I");
    expect(barHtmlEn).toContain("Elemental Armament I");
    expect(barHtmlEn).toContain(
      "Empty support socket — click to configure supports",
    );

    // 2) Integrated in MacroBoard (SkillSlotCard) and SupportExplorerWorkbench (Workbench + VariantComparison)
    const build = createEmptyBuildPlan({
      id: "b-socket-bar",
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
              supportIds: [
                rapidAttacks.id,
                iceBite.id,
                elementalArmament.id,
              ],
            },
          ],
        },
      ],
    });

    const macroHtmlDe = renderToStaticMarkup(
      <MacroBoard
        build={build}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroHtmlDe).toContain('data-density="macro"');
    expect(macroHtmlDe).toContain("3 / 5 Supports");
    expect(macroHtmlDe).toContain(
      "Leerer Support-Socket – klicken, um Supports zu konfigurieren",
    );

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
    expect(workbenchHtmlDe).toContain('data-density="workbench"');
    expect(workbenchHtmlDe).toContain('data-density="comparison"');
    expect(workbenchHtmlDe).toContain("Support entfernen Rapid Attacks I");
  });

  it("renders the 5-axis SVG VariantRadarChart in MacroBoard (active variant only, full-width card) and Micro Workbench (1–3 variants overlaid) in EN & DE", () => {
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

    // 1) MacroBoard: full-width assigned skill card with active variant ONLY on the radar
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
    expect(macroHtmlEn).toContain('data-testid="macro-skill-radar"');
    expect(macroHtmlEn).toContain("md:col-span-2");
    expect(macroHtmlEn).toContain('data-radar-ring="neutral"');
    expect(macroHtmlEn).toContain('data-radar-variant="var-active"');
    expect(macroHtmlEn).not.toContain('data-radar-variant="var-boss"');
    expect(macroHtmlEn).not.toContain('data-radar-variant="var-control"');
    expect(macroHtmlEn).toContain("Active Support Profile");
    expect(macroHtmlEn).toContain("+38%");
    expect(macroHtmlEn).toContain("+15%");
    expect(macroHtmlEn).toContain("+20% Mana");
    expect(macroHtmlEn).toContain('role="img"');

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

  it("renders official PoE 2 WebP gem icons with lazy loading and clean monogram fallback (#31)", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    expect(lunarAssault.iconPath).toBe(
      "Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp",
    );
    expect(rapidAttacks.iconPath).toMatch(/\.webp$/);

    // 1) SkillSocketBar embeds lazy WebP <img> tags inside attribute rings alongside monogram base layer
    const barHtml = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id]}
        supportsById={supportsById}
        locale="en"
        messages={getUiMessages("en")}
      />,
    );

    const expectedSkillUrl = resolveGemIconUrl(lunarAssault.iconPath)!;
    const expectedSupportUrl = resolveGemIconUrl(rapidAttacks.iconPath)!;
    expect(expectedSkillUrl.startsWith(GEM_ICON_BASE_URL)).toBe(true);
    expect(barHtml).toContain(`src="${expectedSkillUrl}"`);
    expect(barHtml).toContain(`src="${expectedSupportUrl}"`);
    expect(barHtml).toContain('loading="lazy"');
    expect(barHtml).toContain('data-testid="gem-icon-monogram"');
    expect(barHtml).toContain("LA");
    expect(barHtml).toContain("RA");

    // 2) Fallback when iconPath is missing or invalid: renders monogram orb only (no broken <img>)
    const fallbackHtml = renderToStaticMarkup(
      <GemIconOrb iconPath={undefined} name="Lunar Assault" color="strInt" />,
    );
    expect(fallbackHtml).toContain('data-icon-state="fallback"');
    expect(fallbackHtml).toContain("LA");
    expect(fallbackHtml).not.toContain("<img");

    const invalidPathHtml = renderToStaticMarkup(
      <GemIconOrb iconPath="4k/" name="Arbiter's Reach" color="neutral" />,
    );
    expect(invalidPathHtml).toContain('data-icon-state="fallback"');
    expect(invalidPathHtml).toContain("AR");
    expect(invalidPathHtml).not.toContain("<img");

    // 3) SupportFamilyCard in SupportExplorerWorkbench renders compact GemIconBadge with WebP icons
    const build = createEmptyBuildPlan({
      id: "b-icons-1",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "var-1",
          variants: [{ id: "var-1", name: "Default", supportIds: [rapidAttacks.id] }],
        },
      ],
    });
    const workbenchHtml = renderToStaticMarkup(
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
    expect(workbenchHtml).toContain('data-testid="gem-icon-badge"');
    expect(workbenchHtml).toContain(`src="${expectedSupportUrl}"`);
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

  it("supports 1-click gem removal on SkillSocketBar icons & VariantComparisonCards while keeping MacroBoard read-only (#40)", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const iceBite = POE2_SUPPORTS.find((s) => s.id === "IceBiteSupport")!;
    const elementalArmament = POE2_SUPPORTS.find(
      (s) => s.id === "ElementalArmamentSupport",
    )!;
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    // 1) Removable SkillSocketBar renders clickable gem-icon with hover/focus X-overlay and no duplicate corner button
    const removableBarHtmlEn = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id, iceBite.id]}
        supportsById={supportsById}
        socketCount={5}
        density="workbench"
        locale="en"
        messages={getUiMessages("en")}
        onRemoveSupport={() => {}}
      />,
    );

    expect(removableBarHtmlEn).toContain('data-socket-removable="true"');
    expect(removableBarHtmlEn).toContain(
      'data-testid="support-socket-remove-overlay"',
    );
    expect(removableBarHtmlEn).toContain(
      'aria-label="Remove support Rapid Attacks I (Dexterity)"',
    );
    expect(removableBarHtmlEn).toContain("group-hover:opacity-100");
    expect(removableBarHtmlEn).toContain("group-focus-visible:opacity-100");
    // Exactly 2 filled socket icons + 2 remove overlays (no separate corner buttons)
    expect(
      removableBarHtmlEn.match(/data-testid="support-socket-filled"/g),
    ).toHaveLength(2);
    expect(
      removableBarHtmlEn.match(/data-testid="support-socket-remove-overlay"/g),
    ).toHaveLength(2);
    expect(removableBarHtmlEn).not.toContain("-right-1.5 -top-1.5");

    // 2) Direct click & bilingual tooltip hint verification on FilledSupportSocket
    const onRemove = vi.fn();
    const onDeactivateTooltip = vi.fn();
    const stopPropagation = vi.fn();
    const removableSocketTree = FilledSupportSocket({
      supportId: rapidAttacks.id,
      support: rapidAttacks,
      tooltipId: "tip-0",
      alignmentClass: "left-0",
      supportSizeClass: "h-12 w-12",
      exceedsLimit: false,
      isTooltipOpen: true,
      isHighlighted: true,
      hasExternalHighlight: false,
      isExternallyHighlighted: false,
      isExternallyDimmed: false,
      locale: "en",
      copy: getUiMessages("en").socketBar,
      onActivateTooltip: () => {},
      onDeactivateTooltip,
      onRemoveSupport: onRemove,
    });

    expect(isValidElement(removableSocketTree)).toBe(true);
    const socketChildren = (
      removableSocketTree as ReactElement<{ children: ReactElement[] }>
    ).props.children;
    const socketButton = socketChildren[0] as ReactElement<{
      onClick?: (event: { stopPropagation: () => void }) => void;
    }>;
    expect(typeof socketButton.props.onClick).toBe("function");
    socketButton.props.onClick?.({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onDeactivateTooltip).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(rapidAttacks.id);

    const removableTooltipEn = renderToStaticMarkup(
      <FilledSupportSocket
        supportId={rapidAttacks.id}
        support={rapidAttacks}
        tooltipId="tip-en"
        alignmentClass="left-0"
        supportSizeClass="h-12 w-12"
        exceedsLimit={false}
        isTooltipOpen={true}
        isHighlighted={true}
        hasExternalHighlight={false}
        isExternallyHighlighted={false}
        isExternallyDimmed={false}
        locale="en"
        copy={getUiMessages("en").socketBar}
        onActivateTooltip={() => {}}
        onDeactivateTooltip={() => {}}
        onRemoveSupport={() => {}}
      />,
    );
    expect(removableTooltipEn).toContain(
      'data-testid="support-socket-remove-hint"',
    );
    expect(removableTooltipEn).toContain("Click to remove");

    const removableTooltipDe = renderToStaticMarkup(
      <FilledSupportSocket
        supportId={rapidAttacks.id}
        support={rapidAttacks}
        tooltipId="tip-de"
        alignmentClass="left-0"
        supportSizeClass="h-12 w-12"
        exceedsLimit={false}
        isTooltipOpen={true}
        isHighlighted={true}
        hasExternalHighlight={false}
        isExternallyHighlighted={false}
        isExternallyDimmed={false}
        locale="de"
        copy={getUiMessages("de").socketBar}
        onActivateTooltip={() => {}}
        onDeactivateTooltip={() => {}}
        onRemoveSupport={() => {}}
      />,
    );
    expect(removableTooltipDe).toContain(
      'data-testid="support-socket-remove-hint"',
    );
    expect(removableTooltipDe).toContain("Klicken zum Entfernen");

    // Read-only FilledSupportSocket has no onClick handler, no overlay, and no remove tooltip hint
    const readOnlySocketTree = FilledSupportSocket({
      supportId: rapidAttacks.id,
      support: rapidAttacks,
      tooltipId: "tip-ro",
      alignmentClass: "left-0",
      supportSizeClass: "h-12 w-12",
      exceedsLimit: false,
      isTooltipOpen: true,
      isHighlighted: false,
      hasExternalHighlight: false,
      isExternallyHighlighted: false,
      isExternallyDimmed: false,
      locale: "en",
      copy: getUiMessages("en").socketBar,
      onActivateTooltip: () => {},
      onDeactivateTooltip: () => {},
    });
    const readOnlyButton = (
      readOnlySocketTree as ReactElement<{ children: ReactElement[] }>
    ).props.children[0] as ReactElement<{ onClick?: unknown }>;
    expect(readOnlyButton.props.onClick).toBeUndefined();

    const readOnlyTooltipHtml = renderToStaticMarkup(readOnlySocketTree);
    expect(readOnlyTooltipHtml).toContain('data-socket-removable="false"');
    expect(readOnlyTooltipHtml).not.toContain(
      'data-testid="support-socket-remove-overlay"',
    );
    expect(readOnlyTooltipHtml).not.toContain(
      'data-testid="support-socket-remove-hint"',
    );
    expect(readOnlyTooltipHtml).not.toContain("Click to remove");

    // 3) VariantComparisonCard in SupportExplorerWorkbench renders removable sockets for all variants
    const build = createEmptyBuildPlan({
      id: "b-remove-variants",
      name: "Frost Wolf",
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
              name: "Clear",
              supportIds: [rapidAttacks.id, iceBite.id],
            },
            {
              id: "var-boss",
              name: "Boss",
              supportIds: [elementalArmament.id, rapidAttacks.id],
            },
          ],
        },
      ],
    });

    const comparisonHtmlDe = renderToStaticMarkup(
      <SupportVariantComparisonPanel
        build={build}
        slot={build.skillSlots[0]!}
        skill={lunarAssault}
        supports={POE2_SUPPORTS}
        skillsById={new Map(POE2_SKILLS.map((s) => [s.id, s]))}
        supportsById={supportsById}
        editingVariantId="var-clear"
        missingMechanics={[]}
        locale="de"
        messages={getUiMessages("de")}
        onSelectEditingVariant={() => {}}
        onCreateVariant={() => {}}
        onDuplicateVariant={() => {}}
        onRenameVariant={() => {}}
        onDeleteVariant={() => {}}
        onActivateVariant={() => {}}
        onRemoveSupportFromVariant={() => {}}
      />,
    );

    // 2 supports in var-clear + 2 supports in var-boss = 4 removable sockets across both cards
    expect(
      comparisonHtmlDe.match(/data-socket-removable="true"/g),
    ).toHaveLength(4);
    expect(
      comparisonHtmlDe.match(/data-testid="support-socket-remove-overlay"/g),
    ).toHaveLength(4);
    expect(comparisonHtmlDe).toContain("Support entfernen Elemental Armament I");

    const workbenchHtmlEn = renderToStaticMarkup(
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
    // 2 in top workbench bar + 2 in var-clear card + 2 in var-boss card = 6 removable icons
    expect(workbenchHtmlEn.match(/data-socket-removable="true"/g)).toHaveLength(
      6,
    );

    // 4) Removing a support from a specific non-active variant only modifies that variant
    const slot = build.skillSlots[0]!;
    const nextBossSupports = removeSupportFromSlotVariant(
      slot,
      "var-boss",
      elementalArmament.id,
    );
    expect(nextBossSupports).toEqual([rapidAttacks.id]);

    const updatedBuild = setSlotVariantSupports(
      build,
      slot.id,
      "var-boss",
      nextBossSupports!,
    );
    const updatedSlot = updatedBuild.skillSlots[0]!;
    expect(updatedSlot.activeVariantId).toBe("var-clear");
    expect(
      updatedSlot.variants.find((v) => v.id === "var-clear")?.supportIds,
    ).toEqual([rapidAttacks.id, iceBite.id]);
    expect(
      updatedSlot.variants.find((v) => v.id === "var-boss")?.supportIds,
    ).toEqual([rapidAttacks.id]);

    // 5) MacroBoard / SkillSlotCard stays strictly read-only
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
    expect(macroHtmlEn).toContain('data-density="macro"');
    expect(macroHtmlEn).toContain('data-socket-removable="false"');
    expect(macroHtmlEn).not.toContain('data-socket-removable="true"');
    expect(macroHtmlEn).not.toContain(
      'data-testid="support-socket-remove-overlay"',
    );
    expect(macroHtmlEn).not.toContain("Remove support");
  });

  it("keeps all 5 support sockets in fixed positions without stretching regardless of socketCount", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const iceBite = POE2_SUPPORTS.find((s) => s.id === "IceBiteSupport")!;
    const elementalArmament = POE2_SUPPORTS.find(
      (s) => s.id === "ElementalArmamentSupport",
    )!;
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    // 1) Socket Limit 2 with 2 supports socketed: 2 filled (0,1) + 3 locked (2,3,4), compact fixed 5-column grid
    const limit2FullHtml = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id, iceBite.id]}
        supportsById={supportsById}
        socketCount={2}
        density="workbench"
        locale="en"
        messages={getUiMessages("en")}
        onRemoveSupport={() => {}}
      />,
    );

    expect(limit2FullHtml).toContain("w-fit");
    expect(limit2FullHtml).not.toContain("justify-around");
    expect(limit2FullHtml).toContain(
      "grid-template-columns:repeat(5, minmax(0, 1fr))",
    );
    expect(
      limit2FullHtml.match(/data-socket-state="filled"/g),
    ).toHaveLength(2);
    expect(
      limit2FullHtml.match(/data-socket-state="empty"/g),
    ).toBeNull();
    expect(
      limit2FullHtml.match(/data-socket-state="locked"/g),
    ).toHaveLength(3);
    expect(limit2FullHtml).toContain('data-socket-index="0"');
    expect(limit2FullHtml).toContain('data-socket-index="1"');
    expect(limit2FullHtml).toContain('data-socket-index="2"');
    expect(limit2FullHtml).toContain('data-socket-index="3"');
    expect(limit2FullHtml).toContain('data-socket-index="4"');
    expect(limit2FullHtml).toContain('aria-label="Locked Support Socket"');

    // 2) Socket Limit 3 with 1 support socketed (DE): 1 filled + 2 empty + 2 locked
    const limit3PartialDe = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id]}
        supportsById={supportsById}
        socketCount={3}
        density="comparison"
        locale="de"
        messages={getUiMessages("de")}
      />,
    );

    expect(
      limit3PartialDe.match(/data-socket-state="filled"/g),
    ).toHaveLength(1);
    expect(
      limit3PartialDe.match(/data-socket-state="empty"/g),
    ).toHaveLength(2);
    expect(
      limit3PartialDe.match(/data-socket-state="locked"/g),
    ).toHaveLength(2);
    expect(limit3PartialDe).toContain('aria-label="Gesperrter Support-Socket"');

    // 3) Socket Limit 2 with 3 supports socketed (over-limit): 3 filled + 2 locked
    const overLimitHtml = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id, iceBite.id, elementalArmament.id]}
        supportsById={supportsById}
        socketCount={2}
        density="workbench"
        layout="inline"
        locale="de"
        messages={getUiMessages("de")}
        secondaryContent={<div data-testid="inline-effects-slot">Effekte</div>}
      />,
    );

    expect(overLimitHtml).toContain('data-layout="inline"');
    expect(overLimitHtml).toContain('data-testid="skill-socket-meta-panel"');
    expect(overLimitHtml).toContain("lg:flex-row");
    expect(overLimitHtml).toContain("Supports");
    expect(overLimitHtml).toContain('data-testid="inline-effects-slot"');
    expect(
      overLimitHtml.match(/data-socket-state="filled"/g),
    ).toHaveLength(3);
    expect(overLimitHtml.match(/data-socket-state="empty"/g)).toBeNull();
    expect(
      overLimitHtml.match(/data-socket-state="locked"/g),
    ).toHaveLength(2);
  });

  it("renders App shell, BuildProfileCard, MacroBoard, and modals with Wraeclast design-system primitives and zero legacy slate surfaces (#53)", () => {
    const startHtml = renderToStaticMarkup(<App />);
    expect(startHtml).toContain("bg-surface-canvas");
    expect(startHtml).toContain('data-ui="segmented-control"');
    expect(startHtml).toContain('data-ui="section-panel"');
    expect(startHtml).not.toContain("bg-slate-");
    expect(startHtml).not.toContain("border-slate-");

    const build = createEmptyBuildPlan({
      id: "b-ds-53",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Freeze"],
    });

    const profileHtml = renderToStaticMarkup(
      <BuildProfileCard
        build={build}
        classes={POE2_CLASSES}
        locale="en"
        messages={getUiMessages("en")}
        onUpdateMeta={() => {}}
        onToggleFocusTag={() => {}}
        onClearAllFocusTags={() => {}}
        onDuplicateBuild={() => {}}
        onExportBuild={() => {}}
        onDeleteBuild={() => {}}
      />,
    );
    expect(profileHtml).toContain('data-ui="section-panel"');
    expect(profileHtml).toContain('data-ui="status-badge" data-variant="saved"');
    expect(profileHtml).toContain('data-ui="status-badge" data-variant="meta"');
    expect(profileHtml).toContain('data-ui="toggle-chip" data-selected="true"');
    expect(profileHtml).toContain('data-ui="text-input"');
    expect(profileHtml).toContain('data-ui="select"');
    expect(profileHtml).not.toContain("bg-slate-");
    // Only rounded-full allowed in BuildProfileCard is the 6px jade dot inside StatusBadge
    expect(
      profileHtml.match(/rounded-full/g),
    ).toHaveLength(1);

    const importExportHtml = renderToStaticMarkup(
      <ImportExportModal
        activeBuild={build}
        initialTab="export"
        locale="en"
        messages={getUiMessages("en")}
        onImportSuccess={() => {}}
        onClose={() => {}}
      />,
    );
    expect(importExportHtml).toContain('data-ui="segmented-control"');
    expect(importExportHtml).toContain('data-ui="button" data-variant="primary"');
    expect(importExportHtml).not.toContain("bg-slate-");

    const pickerHtml = renderToStaticMarkup(
      <TopDownSkillPickerModal
        role="clear"
        focusTags={build.focusTags}
        skills={POE2_SKILLS}
        locale="en"
        messages={getUiMessages("en")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    );
    expect(pickerHtml).toContain('data-ui="surface-card"');
    expect(pickerHtml).toContain(
      'data-ui="status-badge" data-variant="highlight"',
    );
    expect(pickerHtml).not.toContain("bg-slate-");
    expect(pickerHtml).not.toContain("rounded-full");
  });
});
