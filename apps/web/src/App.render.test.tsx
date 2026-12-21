import {
  analyzeMacroCombos,
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
  isSupportCompatible,
  MECHANIC_TAGS,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import { SupportExplorerWorkbench } from "./components/SupportExplorerWorkbench";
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
});
