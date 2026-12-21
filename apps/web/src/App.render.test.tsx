import {
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ImportExportModal } from "./components/ImportExportModal";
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
});
