import {
  createProfilePlausibilityCatalogIndex,
  addSkillSlot,
  analyzeMacroCombos,
  assignSkillToSlot,
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
  exploreCompatibleSupports,
  GEM_ICON_BASE_URL,
  getBuildSlotBoardCategory,
  getSkillFocusLabel,
  inferDefaultSkillFocus,
  isSupportCompatible,
  MECHANIC_TAGS,
  resolveGemIconUrl,
  resolveLocalizedText,
  setSlotActiveVariant,
  setSlotVariantSupports,
  updateSkillSlotRole,
} from "@poe2-planner/domain";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ComboLoopView } from "./components/ComboLoopView";
import { GemIconOrb } from "./components/GemIconOrb";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
import { SkillSlotCard } from "./components/SkillSlotCard";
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
        catalog={createProfilePlausibilityCatalogIndex({ skills: POE2_SKILLS, supports: POE2_SUPPORTS })}
        onGoToBoard={() => {}}
        build={build}
        classes={POE2_CLASSES}
        locale="de"
        messages={getUiMessages("de")}
        onUpdateMeta={() => {}}
        onUpdateProfile={() => {}}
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
    expect(htmlDe).toContain("Importierte eigene Tags");
    expect(htmlDe).toContain("Vorschlag");
    expect(htmlDe).toContain("Hauptidentität");
    expect(htmlDe).toContain('data-option-value="identity"');
    expect(htmlDe).not.toContain("Einfrieren");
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

  it("renders free 2-section MacroBoard (Active Skills & Spirit/Buffs) with direct CTAs, 8 Werewolf reference skills, 60 Spirit budget, and 4-option focus Select in DE & EN (#60)", () => {
    const findByName = (name: string) => {
      const found = POE2_SKILLS.find((skill) => skill.name === name);
      expect(found, `Missing skill ${name}`).toBeDefined();
      return found!;
    };

    const shred = findByName("Shred");
    const lunarAssault = findByName("Lunar Assault");
    const crossSlash = findByName("Cross Slash");
    const arcticHowl = findByName("Arctic Howl");
    const pounce = findByName("Pounce");
    const frostBomb = findByName("Frost Bomb");
    const heraldOfIce = findByName("Herald of Ice");
    const overwhelmingPresence = findByName("Overwhelming Presence");
    const sampleSupport = POE2_SUPPORTS[0]!;

    // 1) Empty board: 2 areas, direct CTAs, zero 5-role placeholder boilerplate
    const emptyBuild = createEmptyBuildPlan({
      id: "b-empty",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
    });

    const emptyHtmlDe = renderToStaticMarkup(
      <MacroBoard
        build={emptyBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );

    expect(emptyHtmlDe).toContain("Makro-Board");
    expect(emptyHtmlDe).toContain("+ Skill hinzufügen");
    expect(emptyHtmlDe).toContain("+ Spirit-Skill");
    expect(emptyHtmlDe).toContain("Aktive Skills");
    expect(emptyHtmlDe).toContain("Spirit &amp; Dauerhafte Buffs");
    expect(emptyHtmlDe).toContain("0 Spirit reserviert");
    expect(emptyHtmlDe).toContain('data-testid="macro-section-active"');
    expect(emptyHtmlDe).toContain('data-testid="macro-section-spirit"');
    expect(emptyHtmlDe).not.toContain("Standard-5-Rollen anlegen");
    expect(emptyHtmlDe).not.toContain("+ Leerer Slot");

    // 2) Populated 8-skill Werewolf build: 6 Active + 2 Spirit (30 + 30 = 60 Spirit)
    let wolfBuild = createEmptyBuildPlan({
      id: "b-wolf-8",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Wolf", "Cold", "Freeze"],
    });

    const referenceSkills = [
      shred,
      lunarAssault,
      crossSlash,
      arcticHowl,
      pounce,
      frostBomb,
      heraldOfIce,
      overwhelmingPresence,
    ];
    for (const [index, skill] of referenceSkills.entries()) {
      wolfBuild = addSkillSlot(wolfBuild, {
        id: `slot-${index + 1}`,
        skillId: skill.id,
        skill,
      });
    }
    // Add a support variant on Lunar Assault to verify Active Supports & variant badge
    wolfBuild = {
      ...wolfBuild,
      skillSlots: wolfBuild.skillSlots.map((slot) =>
        slot.skillId === lunarAssault.id
          ? {
              ...slot,
              activeVariantId: "var-1",
              variants: [
                {
                  id: "var-1",
                  name: "Mapping",
                  supportIds: [sampleSupport.id],
                },
              ],
            }
          : slot,
      ),
    };

    const populatedHtmlDe = renderToStaticMarkup(
      <MacroBoard
        build={wolfBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );

    // Split into Active and Spirit sections in HTML to assert exact placement
    const spiritSectionStart = populatedHtmlDe.indexOf(
      'data-testid="macro-section-spirit"',
    );
    expect(spiritSectionStart).toBeGreaterThan(0);
    const activeSectionHtml = populatedHtmlDe.slice(0, spiritSectionStart);
    const spiritSectionHtml = populatedHtmlDe.slice(spiritSectionStart);

    for (const activeSkill of [
      shred,
      lunarAssault,
      crossSlash,
      arcticHowl,
      pounce,
      frostBomb,
    ]) {
      expect(activeSectionHtml).toContain(`data-skill-id="${activeSkill.id}"`);
      expect(spiritSectionHtml).not.toContain(
        `data-skill-id="${activeSkill.id}"`,
      );
    }

    for (const spiritSkill of [heraldOfIce, overwhelmingPresence]) {
      expect(spiritSectionHtml).toContain(`data-skill-id="${spiritSkill.id}"`);
      expect(activeSectionHtml).not.toContain(
        `data-skill-id="${spiritSkill.id}"`,
      );
    }

    // Spirit budget summary as flat StatusBadge + individual 30 Spirit badges
    expect(spiritSectionHtml).toContain(
      'data-variant="spirit" data-testid="macro-spirit-budget-badge"',
    );
    expect(spiritSectionHtml).toContain("60 Spirit reserviert");
    expect(spiritSectionHtml.match(/30 Spirit/g)).toHaveLength(2);

    // Compact 2-3 column responsive grid (no forced md:col-span-2)
    expect(populatedHtmlDe).toContain("md:grid-cols-2 xl:grid-cols-3");
    expect(populatedHtmlDe).not.toContain("md:col-span-2");

    // 4-option Focus selector only (no "spirit" focus option anywhere in any <select>)
    expect(populatedHtmlDe).toContain('<option value="clear"');
    expect(populatedHtmlDe).toContain('<option value="setup"');
    expect(populatedHtmlDe).toContain('<option value="payoff"');
    expect(populatedHtmlDe).toContain('<option value="utility"');
    expect(populatedHtmlDe).not.toContain('<option value="spirit"');

    // Active Supports summary still renders cleanly
    expect(populatedHtmlDe).toContain("Supports optimieren");
    expect(populatedHtmlDe).toContain("Mapping");
    expect(populatedHtmlDe).toContain(resolveLocalizedText(sampleSupport.localizedName, "de"));

    // English copy check
    const populatedHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={wolfBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(populatedHtmlEn).toContain("Active Skills");
    expect(populatedHtmlEn).toContain("Spirit &amp; Persistent Buffs");
    expect(populatedHtmlEn).toContain("60 Spirit reserved");
    expect(populatedHtmlEn).toContain("+ Add Skill");
    expect(populatedHtmlEn).toContain("+ Spirit Skill");
  });

  it("loads legacy builds with role='spirit' and empty placeholder slots without data loss, and updates category & focus on skill replacement (#60)", () => {
    const heraldOfIce = POE2_SKILLS.find((s) => s.name === "Herald of Ice")!;
    const lunarAssault = POE2_SKILLS.find((s) => s.name === "Lunar Assault")!;
    const skillsById = new Map(POE2_SKILLS.map((s) => [s.id, s]));

    const legacyBuild = createEmptyBuildPlan({
      id: "b-legacy-v1",
      name: "Legacy v1 Build",
      className: "Druid",
      skillSlots: [
        {
          id: "legacy-empty-active",
          role: "clear",
          variants: [],
        },
        {
          id: "legacy-empty-spirit",
          role: "spirit",
          variants: [],
        },
        {
          id: "legacy-spirit-filled",
          role: "spirit",
          skillId: heraldOfIce.id,
          variants: [],
        },
      ],
    });

    const htmlEn = renderToStaticMarkup(
      <MacroBoard
        build={legacyBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );

    expect(htmlEn).toContain('data-testid="skill-slot-empty-legacy-empty-active"');
    expect(htmlEn).toContain('data-testid="skill-slot-empty-legacy-empty-spirit"');
    expect(htmlEn).toContain("Herald of Ice");
    expect(htmlEn).toContain("30 Spirit reserved");
    // Legacy role="spirit" slot resolves to inferred focus and never renders a "spirit" option
    expect(htmlEn).toContain(
      `data-skill-focus="${inferDefaultSkillFocus(heraldOfIce)}"`,
    );
    expect(htmlEn).not.toContain('<option value="spirit"');

    // Replacing an active skill with a spirit skill updates both category and auto-inferred focus
    const replaced = assignSkillToSlot(
      createEmptyBuildPlan({
        id: "b-replace",
        name: "Replace Test",
        className: "Druid",
        skillSlots: [
          {
            id: "slot-1",
            role: "clear",
            skillId: lunarAssault.id,
            variants: [],
          },
        ],
      }),
      "slot-1",
      heraldOfIce.id,
      { skill: heraldOfIce },
    );

    const updatedSlot = replaced.skillSlots[0]!;
    expect(getBuildSlotBoardCategory(updatedSlot, skillsById)).toBe("spirit");
    expect(updatedSlot.role).toBe(inferDefaultSkillFocus(heraldOfIce));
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

    // 1) Render ComboLoopView with open Freeze gap (EN + DE) and verify MacroBoard no longer embeds ComboLoopView
    const macroGapHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={buildWithGap}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        comboAnalysis={gapAnalysis}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroGapHtmlEn).not.toContain("Combo Loop &amp; Synergies");
    expect(macroGapHtmlEn).not.toContain("Missing Setup:");
    expect(macroGapHtmlEn).toContain("Missing:");
    // BuildSupportOverview remains in MacroBoard as a sibling SectionPanel (not nested)
    const macroSectionCloseIdx = macroGapHtmlEn.indexOf("</section>");
    const supportOverviewIdx = macroGapHtmlEn.indexOf(
      'data-testid="build-support-overview"',
    );
    expect(macroSectionCloseIdx).toBeGreaterThan(0);
    expect(supportOverviewIdx).toBeGreaterThan(macroSectionCloseIdx);

    const gapHtmlEn = renderToStaticMarkup(
      <ComboLoopView
        analysis={gapAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(gapHtmlEn).toContain("Combo Loop &amp; Synergies");
    expect(gapHtmlEn).toContain("Missing Setup:");
    expect(gapHtmlEn).toContain("Freeze");
    expect(gapHtmlEn).toContain(firstSuggestedSkill.skill.name);

    const gapHtmlDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={gapAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(gapHtmlDe).toContain("Fehlendes Setup:");
    expect(gapHtmlDe).toContain("Einfrieren");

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

    const linkedAnalysis = analyzeMacroCombos(
      updatedBuild,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    const linkedComboHtmlEn = renderToStaticMarkup(
      <ComboLoopView
        analysis={linkedAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(linkedComboHtmlEn).toContain("Your Active Combo Loop");
    expect(linkedComboHtmlEn).toContain('data-testid="combo-flow-group-Freeze"');
    expect(linkedComboHtmlEn).toContain(firstSuggestedSkill.skill.name);
    expect(linkedComboHtmlEn).toContain(freezePayoffSkill.name);
    expect(linkedComboHtmlEn).not.toContain("Missing Setup:");

    const linkedMacroHtmlEn = renderToStaticMarkup(
      <MacroBoard
        build={updatedBuild}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        comboAnalysis={linkedAnalysis}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(linkedMacroHtmlEn).toContain("Produces:");
    expect(linkedMacroHtmlEn).toContain("Consumes:");
  });

  it("shows RPN-compatible support suggestions with direct Support Lab jump buttons, unused synergy outputs, empty state, and live self-combo updates (#65)", () => {
    // 0) Empty state when build has 0 skills
    const emptyAnalysis = analyzeMacroCombos(
      createEmptyBuildPlan({
        id: "b-combo-empty",
        name: "Empty",
        className: "Druid",
      }),
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
    );
    const emptyComboHtml = renderToStaticMarkup(
      <ComboLoopView
        analysis={emptyAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(emptyComboHtml).toContain('data-testid="combo-loop-empty"');
    expect(emptyComboHtml).toContain("No skills to analyze yet");
    expect(emptyComboHtml).toContain("Go to Macro Board");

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

    const unconsumedProducerSkill = POE2_SKILLS.find(
      (skill) =>
        skill.id !== matchedTrip.skill.id &&
        skill.produces.some(
          (m) =>
            m !== matchedTrip.mechanic &&
            !matchedTrip.skill.consumes.includes(m),
        ),
    );
    expect(unconsumedProducerSkill).toBeDefined();
    if (!unconsumedProducerSkill) return;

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
        {
          id: "slot-extra-producer",
          role: "clear",
          skillId: unconsumedProducerSkill.id,
          variants: [],
        },
      ],
    });

    const beforeAnalysis = analyzeMacroCombos(
      buildBeforeSupport,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    const beforeHtml = renderToStaticMarkup(
      <ComboLoopView
        analysis={beforeAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        initialExpandOptionalSynergies
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(beforeHtml).toContain("Or solve via Compatible Support");
    expect(beforeHtml).toContain("Best fit:");
    expect(beforeHtml).toContain(matchedTrip.skill.name);
    // Direct Support Lab jump button on compatible support suggestions
    expect(beforeHtml).toContain("combo-gap-open-support-lab-");
    // Unconsumed outputs are positively framed as Active Effects or separated as Unused Combo Resources
    const hasEffectsOrUnused =
      beforeHtml.includes('data-testid="combo-effects-section"') ||
      beforeHtml.includes('data-testid="combo-unused-resources-section"');
    expect(hasEffectsOrUnused).toBe(true);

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

    const afterAnalysis = analyzeMacroCombos(
      buildWithSupport,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    const afterComboHtml = renderToStaticMarkup(
      <ComboLoopView
        analysis={afterAnalysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(afterComboHtml).toContain("Your Active Combo Loop");
    expect(afterComboHtml).toContain("Self-Combo");
    expect(afterComboHtml).toContain(matchedTrip.support.name);

    const afterMacroHtml = renderToStaticMarkup(
      <MacroBoard
        build={buildWithSupport}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        comboAnalysis={afterAnalysis}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(afterMacroHtml).toContain("+Support");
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

  it("renders role-free TopDownSkillPickerModal with highlighted profile archetypes, Shapeshift subforms, and direct Spirit quick-entry (#60)", () => {
    const html = renderToStaticMarkup(
      <TopDownSkillPickerModal
        focusTags={["Shapeshift", "Wolf", "Cold"]}
        skills={POE2_SKILLS}
        locale="en"
        messages={getUiMessages("en")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    );

    expect(html).toContain("Add Skill");
    expect(html).not.toContain("Clear / Allrounder");
    expect(html).toContain("Shapeshift");
    expect(html).toContain("Matches Profile");
    expect(html).toContain("Bear (");
    expect(html).toContain("Wolf (");
    expect(html).toContain("Wyvern (");
    expect(html).toContain("Elemental Spells");
    expect(html).toContain("Melee");
    expect(html).toContain("All Skills");

    // Spirit quick-entry opens directly in the Spirit & Persistent Buffs archetype
    const spiritPickerHtml = renderToStaticMarkup(
      <TopDownSkillPickerModal
        initialArchetypeId="spiritBuffs"
        focusTags={["Shapeshift", "Wolf", "Cold"]}
        skills={POE2_SKILLS}
        locale="de"
        messages={getUiMessages("de")}
        onSelectSkill={() => {}}
        onClose={() => {}}
      />,
    );

    const heraldOfIce = POE2_SKILLS.find((s) => s.name === "Herald of Ice")!;
    const heraldDeName =
      resolveLocalizedText(heraldOfIce.localizedName, "de") ?? heraldOfIce.name;

    expect(spiritPickerHtml).toContain("Spirit-Skill hinzufügen");
    expect(spiritPickerHtml).toContain(heraldDeName);
    expect(spiritPickerHtml).toContain("Überwältigende Präsenz");
    expect(spiritPickerHtml).toContain("30 Spirit");
    expect(spiritPickerHtml).toContain('data-variant="spirit"');
    expect(spiritPickerHtml).toContain("← Alle Archetypen");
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

    // Full-view navigation & focus context header
    expect(htmlDe).toContain("← Zurück zum Makro-Board");
    expect(htmlDe).toContain(resolveLocalizedText(setupSkill.localizedName, "de"));
    expect(htmlDe).toContain("Fokus: Setup / Generator");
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
    expect(htmlDe).toContain("Empfohlen für Fokus");
    expect(htmlDe).toContain("Schaden");
    expect(htmlDe).toContain("Clear / AoE");
    expect(htmlDe).toContain("Kontrolle &amp; Synergie");
    expect(htmlDe).toContain("Komfort &amp; Defensive");

    // Cross-slot usage notice for Rapid Attacks used in Clear slot
    expect(htmlDe).toContain("Bereits genutzt in:");
    expect(htmlDe).toContain(resolveLocalizedText(otherSkill.localizedName, "de"));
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
    expect(workbenchHtmlDe).toContain("Support entfernen Schnelle Angriffe I");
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
    expect(expandedCardHtmlEn).toContain("+38%");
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

    expect(removableTooltipEn).toContain("Core Effects");
    expect(removableTooltipEn).toContain("+15% increased Speed");

    const iceBiteII = POE2_SUPPORTS.find((s) => s.id === "IceBiteSupportTwo")!;
    const removableTooltipDe = renderToStaticMarkup(
      <FilledSupportSocket
        supportId={iceBiteII.id}
        support={iceBiteII}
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
    expect(removableTooltipDe).toContain("Kernwirkung");
    expect(removableTooltipDe).toContain("+30% added Cold Damage");
    expect(removableTooltipDe).toContain("+50% Duration");
    expect(removableTooltipDe).toContain("Klicken zum Entfernen");

    // Read-only FilledSupportSocket has no onClick handler, no overlay, and no remove tooltip hint
    const readOnlySocketTree = FilledSupportSocket({
      supportId: rapidAttacks.id,
      support: { ...rapidAttacks, effects: [] },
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
    expect(readOnlyTooltipHtml).not.toContain("Core Effects");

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
    expect(comparisonHtmlDe).toContain("Support entfernen Elementare Bewaffnung I");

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
        catalog={createProfilePlausibilityCatalogIndex({ skills: POE2_SKILLS, supports: POE2_SUPPORTS })}
        onGoToBoard={() => {}}
        build={build}
        classes={POE2_CLASSES}
        locale="en"
        messages={getUiMessages("en")}
        onUpdateMeta={() => {}}
        onUpdateProfile={() => {}}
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

  it("renders smart gap suggestions on PO Werwolf build with weapon filter, weapon-swap toggle, grouped support families, trigger conditions, and best-fit slot buttons (#72)", () => {
    const werwolfPlan = createEmptyBuildPlan({
      id: "b-werwolf-72-ui",
      name: "Frost Wolf Reference",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee"],
      skillSlots: [
        {
          id: "slot-lunar",
          role: "utility",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Default",
              supportIds: ["LastingFrostSupport", "ColdExposureSupport"],
            },
          ],
        },
        {
          id: "slot-howl",
          role: "setup",
          skillId: "WolfArcticHowl",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["LastingFrostSupport"] },
          ],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: "WolfShred",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["RageSupport"] },
          ],
        },
        { id: "slot-pounce", role: "utility", skillId: "WolfPounce", variants: [] },
        { id: "slot-herald", role: "payoff", skillId: "HeraldOfIce", variants: [] },
        {
          id: "slot-cross",
          role: "payoff",
          skillId: "WolfCrossSlash",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["BitingFrostSupport"] },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(
      werwolfPlan,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    // 1) Optional synergy expanded state (weapon-swap & other-slots collapsed) in German
    const htmlDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        initialExpandOptionalSynergies
        {...NOOP_COMBO_HANDLERS}
      />,
    );

    const flowSectionStartDe = htmlDe.indexOf('data-testid="combo-flow-section"');
    const optionalCardStartDe = htmlDe.indexOf(
      'data-testid="combo-optional-card-EnduranceCharge"',
    );
    const effectsSectionStartDe = htmlDe.indexOf(
      'data-testid="combo-effects-section"',
    );
    expect(flowSectionStartDe).toBeGreaterThan(0);
    expect(optionalCardStartDe).toBeGreaterThan(flowSectionStartDe);
    expect(effectsSectionStartDe).toBeGreaterThan(optionalCardStartDe);
    const gapCardHtmlDe = htmlDe.slice(optionalCardStartDe, effectsSectionStartDe);

    // Weapon filter hides Mace/Shield skills by default and shows honest notice + ToggleChip
    expect(gapCardHtmlDe).toContain(
      'data-testid="combo-gap-no-weapon-skill-EnduranceCharge"',
    );
    expect(gapCardHtmlDe).toContain(
      "Kein passender Skill für deine aktuelle Waffe.",
    );
    expect(gapCardHtmlDe).toContain(
      'data-testid="combo-gap-weapon-swap-toggle-EnduranceCharge"',
    );
    expect(gapCardHtmlDe).toContain("Auch Waffenwechsel-Skills anzeigen");
    expect(gapCardHtmlDe).not.toContain("Knochenbrechen");
    expect(gapCardHtmlDe).not.toContain("Magmabarriere");

    // Support families grouped cleanly (2 families instead of 5 raw rows)
    expect(gapCardHtmlDe).toContain(
      'data-testid="combo-gap-support-family-EnduranceCharge-Enduring Impact"',
    );
    expect(gapCardHtmlDe).toContain(
      'data-testid="combo-gap-support-family-EnduranceCharge-Break Endurance"',
    );
    expect(gapCardHtmlDe).toContain("I / II");
    expect(gapCardHtmlDe).toContain("T1–T4");
    expect(gapCardHtmlDe).toContain("Armour Break I / II / III");

    // 1-line trigger condition info in DE
    expect(gapCardHtmlDe).toContain("Heavy Stun");
    expect(gapCardHtmlDe).toContain("Full Armour Break");

    // Only 2 recommended slot buttons per family (= 4 direct Support Lab buttons total, not 30!)
    const directLabButtons =
      gapCardHtmlDe.match(/data-testid="combo-gap-open-support-lab-/g) ?? [];
    expect(directLabButtons).toHaveLength(4);
    expect(gapCardHtmlDe).toContain("Empfohlen für Setup");
    expect(gapCardHtmlDe).toContain("Empfohlen für Utility");
    expect(gapCardHtmlDe).toContain("+ 4 weitere Skills ▾");
    // Herald of Ice (Spirit) must not be directly shown in the gap card when collapsed
    expect(gapCardHtmlDe).not.toContain("Herold des Eises");

    // Design system guard: rounded-full only on small status dots, never on buttons or text pills
    const roundedFullMatches = gapCardHtmlDe.match(/rounded-full/g) ?? [];
    const dotMatches = gapCardHtmlDe.match(/h-1\.5 w-1\.5[^"]*rounded-full/g) ?? [];
    expect(roundedFullMatches.length).toBe(dotMatches.length);

    // 2) Toggled weapon-swap skills + expanded other compatible slots (DE + EN)
    const expandedDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        initialExpandOptionalSynergies
        initialShowWeaponSwap
        initialExpandOtherSlots
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(expandedDe).toContain(
      'data-testid="combo-gap-weapon-swap-skills-EnduranceCharge"',
    );
    expect(expandedDe).toContain("Erfordert Waffenwechsel");
    expect(expandedDe).toContain("Knochenbrechen");
    expect(expandedDe).toContain("Streitkolben");
    expect(expandedDe).toContain("Magmabarriere");
    expect(expandedDe).toContain("Schild");
    expect(expandedDe).toContain(
      'data-testid="combo-gap-support-other-slots-EnduranceCharge-Enduring Impact"',
    );
    expect(expandedDe).toContain("Weniger anzeigen ▴");
    expect(expandedDe).toContain("Weitere kompatible Skills:");
    expect(expandedDe).toContain("· Spirit");

    const expandedEn = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={TEST_SKILLS_BY_ID}
        supportsById={TEST_SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        initialExpandOptionalSynergies
        initialShowWeaponSwap
        initialExpandOtherSlots
        {...NOOP_COMBO_HANDLERS}
      />,
    );
    expect(expandedEn).toContain("No matching skill for your current weapon.");
    expect(expandedEn).toContain("Show weapon-swap skills");
    expect(expandedEn).toContain("Requires weapon swap");
    expect(expandedEn).toContain("· Mace");
    expect(expandedEn).toContain("· Shield");
    expect(expandedEn).toContain("Grants an Endurance Charge on Heavy Stun.");
    expect(expandedEn).toContain(
      "Grants an Endurance Charge on Full Armour Break.",
    );
    expect(expandedEn).toContain("Recommended for Setup");
    expect(expandedEn).toContain("Recommended for Utility");
    expect(expandedEn).toContain("Other compatible skills:");
  });
});
