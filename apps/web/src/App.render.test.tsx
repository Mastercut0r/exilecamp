import {
  addSkillSlot,
  analyzeMacroCombos,
  assignSkillToSlot,
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  getBuildSlotBoardCategory,
  inferDefaultSkillFocus,
  isSupportCompatible,
  MECHANIC_TAGS,
  resolveLocalizedText,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_CLASSES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { App } from "./App";
import { BuildProfileCard } from "./components/BuildProfileCard";
import { ComboLoopView } from "./components/ComboLoopView";
import { ImportExportModal } from "./components/ImportExportModal";
import { MacroBoard } from "./components/MacroBoard";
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
  it("renders the English startscreen by default when no builds exist", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Exile Camp");
    expect(html).toContain("Path of Exile 2 Build Planner");
    expect(html).toContain("exile-camp.svg");
    expect(html).toContain("Create your first build");
    expect(html).toContain("Import Build JSON");
    expect(html).toContain("Druid");
    expect(html).toContain("Sorceress");
    expect(html).toContain("Grinding Gear Games");
    expect(html).toContain("Source code: GPLv3");
    expect(html).toContain("https://github.com/Mastercut0r/exilecamp");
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
        onGoToAscendancies={() => {}}
        build={build}
        isSaved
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
    expect(htmlDe).toContain("Lokal gespeichert");
    expect(htmlDe).not.toContain("Nicht gespeichert");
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
        builds={[build]}
        initialTab="export"
        skills={[]}
        supports={[]}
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
