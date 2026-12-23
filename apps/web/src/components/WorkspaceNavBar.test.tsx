import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { getUiMessages } from "../i18n/messages";
import { PassiveTreePreview } from "./PassiveTreePreview";
import { WorkspaceNavBar } from "./WorkspaceNavBar";

describe("WorkspaceNavBar & PassiveTreePreview", () => {
  it("does not render WorkspaceNavBar on the empty startscreen when no build exists", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).not.toContain('data-testid="workspace-nav-bar"');
  });

  it("renders all 5 WAI-ARIA workspace tabs with live telemetry and combo-gap pulse alert", () => {
    const build = createEmptyBuildPlan({
      id: "build-nav-en",
      name: "Shred Shaman",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee"],
    });

    const html = renderToStaticMarkup(
      <WorkspaceNavBar
        build={build}
        activeTab="macro"
        assignedSkillsCount={3}
        activeSupportLabSkillName="Maul"
        activeSupportLabSocketCount={2}
        activeCombosCount={1}
        missingCombosCount={2}
        messages={getUiMessages("en")}
        onSelectTab={() => {}}
        onJumpToComboGaps={() => {}}
      />,
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('data-testid="workspace-tab-profile"');
    expect(html).toContain('data-testid="workspace-tab-macro"');
    expect(html).toContain('data-testid="workspace-tab-combos"');
    expect(html).toContain('data-testid="workspace-tab-supports"');
    expect(html).toContain('data-testid="workspace-tab-tree"');
    expect(html).toContain('id="workspace-tab-macro"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("Build Profile");
    expect(html).toContain("Macro Board");
    expect(html).toContain("Combo Loop");
    expect(html).toContain("Support Lab");
    expect(html).toContain("· Maul");
    expect(html).toContain("Passive Tree");
    expect(html).toContain("Soon");
    expect(html).toContain("Druid · Shaman");
    expect(html).toContain("3 Tags");
    expect(html).toContain('data-testid="workspace-pulse-gaps"');
    expect(html).toContain("Setup Gaps");
    // No cryptic unexplained status dots inside tab buttons
    expect(html).not.toContain("bg-accent-jade shadow-[0_0_6px_rgba(94,194,133,0.8)]");
    expect(html).not.toContain("bg-accent-brass/75");
  });

  it("renders healthy combo StatusBadge when no gaps exist and hides quick profile button on profile tab", () => {
    const baseBuild = createEmptyBuildPlan({
      id: "build-nav-de",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Cold"],
    });
    const build = {
      ...baseBuild,
      meta: {
        ...baseBuild.meta,
        importedNodeIds: [101, 102, 103],
      },
    };

    const html = renderToStaticMarkup(
      <WorkspaceNavBar
        build={build}
        activeTab="profile"
        assignedSkillsCount={2}
        activeSupportLabSkillName={null}
        activeSupportLabSocketCount={null}
        activeCombosCount={2}
        missingCombosCount={0}
        optionalSynergiesCount={1}
        messages={getUiMessages("de")}
        onSelectTab={() => {}}
        onJumpToComboGaps={() => {}}
      />,
    );

    expect(html).toContain("Build-Profil");
    expect(html).toContain("Makro-Board");
    expect(html).toContain("Kombo-Loop");
    expect(html).toContain("Support-Labor");
    expect(html).toContain("Passiver Baum");
    expect(html).not.toContain('data-testid="workspace-quick-profile-context"');
    expect(html).not.toContain('data-testid="workspace-pulse-gaps"');
    expect(html).toContain('data-testid="workspace-pulse-healthy"');
    expect(html).toContain("2 aktive Synergien");
    // Shows imported node count with explicit unit instead of "Bald"
    expect(html).toContain("· 3 Nodes");
    expect(html).not.toContain(">Bald<");
  });

  it("renders PassiveTreePreview in English and German with active build context", () => {
    const baseBuild = createEmptyBuildPlan({
      id: "build-tree-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold"],
    });
    const build = {
      ...baseBuild,
      meta: {
        ...baseBuild.meta,
        importedNodeIds: [1, 2, 3, 4],
      },
    };

    const htmlEn = renderToStaticMarkup(
      <PassiveTreePreview
        build={build}
        locale="en"
        messages={getUiMessages("en")}
        onGoToProfile={() => {}}
        onGoToMacroBoard={() => {}}
      />,
    );
    expect(htmlEn).toContain("Passive Tree · Notable-Advisor");
    expect(htmlEn).toContain("Milestone 2 · Coming Soon");
    expect(htmlEn).toContain("Druid · Shaman");
    expect(htmlEn).toContain("4 Nodes");

    const htmlDe = renderToStaticMarkup(
      <PassiveTreePreview
        build={build}
        locale="de"
        messages={getUiMessages("de")}
        onGoToProfile={() => {}}
        onGoToMacroBoard={() => {}}
      />,
    );
    expect(htmlDe).toContain("Passiver Baum · Notable-Advisor");
    expect(htmlDe).toContain("Meilenstein 2 · In Planung");
    expect(htmlDe).toContain("Gestaltwandeln");
    expect(htmlDe).toContain("Kälte");
  });
});
