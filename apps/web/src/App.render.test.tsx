import {
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORT_LABELS } from "virtual:poe2-support-labels";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import { TopDownSkillPickerModal } from "./components/TopDownSkillPickerModal";
import { getUiMessages } from "./i18n/messages";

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

    expect(html).toContain(`&quot;schemaVersion&quot;: ${BUILD_PLAN_SCHEMA_VERSION}`);
    expect(html).toContain("Storm Weaver");
    expect(html).toContain("Download .json");
  });

  it("loads skills and support labels from generated data via virtual modules", () => {
    expect(POE2_SKILLS.length).toBeGreaterThan(500);
    expect(POE2_SUPPORT_LABELS.length).toBeGreaterThan(600);
  });

  it("renders MacroBoard with all 5 roles, 1-click default slots CTA, and assigned skill cards in German", () => {
    const sampleSkill = POE2_SKILLS.find((skill) =>
      skill.tags.includes("wolf"),
    );
    const sampleSupport = POE2_SUPPORT_LABELS[0];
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
        supportLabels={POE2_SUPPORT_LABELS}
        locale="de"
        messages={getUiMessages("de")}
        onCreateDefaultSlots={() => {}}
        onAddEmptySlot={() => {}}
        onAddSlotWithSkill={() => {}}
        onAssignSkill={() => {}}
        onChangeSlotRole={() => {}}
        onClearSkillSlot={() => {}}
        onRemoveSlot={() => {}}
        onOptimizeSupports={() => {}}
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
        supportLabels={POE2_SUPPORT_LABELS}
        locale="de"
        messages={getUiMessages("de")}
        onCreateDefaultSlots={() => {}}
        onAddEmptySlot={() => {}}
        onAddSlotWithSkill={() => {}}
        onAssignSkill={() => {}}
        onChangeSlotRole={() => {}}
        onClearSkillSlot={() => {}}
        onRemoveSlot={() => {}}
        onOptimizeSupports={() => {}}
      />,
    );

    expect(populatedHtml).toContain(sampleSkill.name);
    expect(populatedHtml).toContain("Supports optimieren");
    expect(populatedHtml).toContain("Mapping");
    expect(populatedHtml).toContain(sampleSupport.name);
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
});
