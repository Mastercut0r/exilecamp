import {
  analyzeMacroCombos,
  createEmptyBuildPlan,
  type BuildPlan,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { ComboLoopView } from "./ComboLoopView";
import { WorkspaceNavBar } from "./WorkspaceNavBar";

const SKILLS_BY_ID = new Map(POE2_SKILLS.map((skill) => [skill.id, skill]));
const SUPPORTS_BY_ID = new Map(
  POE2_SUPPORTS.map((support) => [support.id, support]),
);

const NOOP_HANDLERS = {
  onQuickAddSetupSkill: () => {},
  onOpenSupportLabForSlot: () => {},
  onGoToMacroBoard: () => {},
} as const;

function createWerwolfReferenceBuild(): BuildPlan {
  return createEmptyBuildPlan({
    id: "b-werwolf-73",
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
        variants: [{ id: "v1", name: "Default", supportIds: ["RageSupport"] }],
      },
      {
        id: "slot-pounce",
        role: "utility",
        skillId: "WolfPounce",
        variants: [],
      },
      {
        id: "slot-herald",
        role: "payoff",
        skillId: "HeraldOfIce",
        variants: [],
      },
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
}

describe("ComboLoopView redesign & WorkspaceNavBar pulse alignment (#73)", () => {
  it("renders the PO Werwolf reference build with positive-first hierarchy, 2 SVG flow cards, 0 core gaps, calm optional Endurance Charge, and 4 positive active effects (DE & EN)", () => {
    const werwolfBuild = createWerwolfReferenceBuild();
    const analysis = analyzeMacroCombos(
      werwolfBuild,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    expect(analysis.activeSynergyCount).toBe(2);
    expect(analysis.coreGaps).toHaveLength(0);
    expect(analysis.optionalSynergies.map((g) => g.id)).toEqual([
      "EnduranceCharge",
    ]);
    expect(analysis.activeEffects.map((e) => e.mechanic)).toEqual([
      "Chill",
      "Empower",
      "Exposure",
      "Rage",
    ]);
    expect(analysis.unusedResources).toHaveLength(0);

    // 1) WorkspaceNavBar Build-Pulse is green / healthy (0 false alarms!)
    const navHtmlDe = renderToStaticMarkup(
      <WorkspaceNavBar
        build={werwolfBuild}
        activeTab="combos"
        assignedSkillsCount={6}
        activeSupportLabSkillName="Lunar Assault"
        activeSupportLabSocketCount={2}
        activeCombosCount={analysis.activeSynergyCount}
        missingCombosCount={analysis.coreGaps.length}
        optionalSynergiesCount={analysis.optionalSynergies.length}
        messages={getUiMessages("de")}
        onSelectTab={() => {}}
        onJumpToComboGaps={() => {}}
      />,
    );
    expect(navHtmlDe).not.toContain('data-testid="workspace-pulse-gaps"');
    expect(navHtmlDe).toContain('data-testid="workspace-pulse-healthy"');
    expect(navHtmlDe).toContain("2 aktive Synergien");

    const navHtmlEn = renderToStaticMarkup(
      <WorkspaceNavBar
        build={werwolfBuild}
        activeTab="combos"
        assignedSkillsCount={6}
        activeSupportLabSkillName="Lunar Assault"
        activeSupportLabSocketCount={2}
        activeCombosCount={analysis.activeSynergyCount}
        missingCombosCount={analysis.coreGaps.length}
        optionalSynergiesCount={analysis.optionalSynergies.length}
        messages={getUiMessages("en")}
        onSelectTab={() => {}}
        onJumpToComboGaps={() => {}}
      />,
    );
    expect(navHtmlEn).not.toContain('data-testid="workspace-pulse-gaps"');
    expect(navHtmlEn).toContain('data-testid="workspace-pulse-healthy"');
    expect(navHtmlEn).toContain("2 active synergies");

    // 2) ComboLoopView in German (default collapsed optional card)
    const htmlDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={SKILLS_BY_ID}
        supportsById={SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_HANDLERS}
      />,
    );

    // Honest header metrics
    expect(htmlDe).toContain('data-testid="combo-summary-active"');
    expect(htmlDe).toContain("2 aktive Synergien");
    expect(htmlDe).toContain('data-testid="combo-summary-covered"');
    expect(htmlDe).toContain("Alle Kern-Setups abgedeckt");
    expect(htmlDe).toContain('data-testid="combo-summary-optional"');
    expect(htmlDe).toContain("1 optionale Synergie");
    expect(htmlDe).toContain('data-testid="combo-summary-effects"');
    expect(htmlDe).toContain("4 aktive Effekte");
    expect(htmlDe).not.toContain('data-testid="combo-summary-gaps"');
    expect(htmlDe).not.toContain('data-testid="combo-summary-unused"');

    // Section order: Active Flow -> Optional Synergies -> Active Effects (NO Core Gaps, NO Unused Resources)
    const flowIdx = htmlDe.indexOf('data-testid="combo-flow-section"');
    const optionalIdx = htmlDe.indexOf('data-testid="combo-optional-section"');
    const effectsIdx = htmlDe.indexOf('data-testid="combo-effects-section"');
    expect(flowIdx).toBeGreaterThan(0);
    expect(optionalIdx).toBeGreaterThan(flowIdx);
    expect(effectsIdx).toBeGreaterThan(optionalIdx);
    expect(htmlDe).not.toContain('data-testid="combo-gaps-section"');
    expect(htmlDe).not.toContain(
      'data-testid="combo-unused-resources-section"',
    );
    expect(htmlDe).not.toContain("Ungenutztes Synergie-Potenzial");

    // Section 1: 2 graphic SVG flow cards (Freeze & Mark) with GemIconOrb, clickable nodes & 1-line consumer summaries
    expect(htmlDe).toContain('data-testid="combo-flow-group-Freeze"');
    expect(htmlDe).toContain('data-testid="combo-flow-svg-Freeze"');
    expect(htmlDe).toContain('data-testid="combo-flow-group-Mark"');
    expect(htmlDe).toContain('data-testid="combo-flow-svg-Mark"');
    expect(htmlDe).toContain('data-testid="gem-icon-orb"');
    expect(htmlDe).toContain(
      'data-testid="combo-flow-producer-Freeze-slot-lunar"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-producer-Freeze-slot-howl"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-consumer-Freeze-slot-shred"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-consumer-summary-Freeze-slot-shred"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-consumer-summary-Freeze-slot-cross"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-consumer-summary-Freeze-slot-herald"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-flow-consumer-summary-Mark-slot-cross"',
    );
    expect(htmlDe).toContain("Eissplitter");
    expect(htmlDe).toContain("Eis-Explosion");

    // Section 3: Calm compact collapsed Endurance Charge for Arctic Howl
    expect(htmlDe).toContain(
      'data-testid="combo-optional-card-EnduranceCharge"',
    );
    expect(htmlDe).toContain(
      'data-testid="combo-optional-toggle-EnduranceCharge"',
    );
    expect(htmlDe).toContain("Optionen anzeigen ▾");
    expect(htmlDe).toContain(
      'data-testid="combo-optional-consumer-reason-EnduranceCharge-slot-howl"',
    );
    expect(htmlDe).toContain("funktioniert aber auch ohne");
    expect(htmlDe).not.toContain(
      'data-testid="combo-optional-details-EnduranceCharge"',
    );

    // Section 4: Positive Active Buffs, Debuffs & Control (Chill, Empower, Exposure, Rage)
    expect(htmlDe).toContain("Aktive Stärkungen, Schwächungen &amp; Kontrolle");
    expect(htmlDe).toContain(
      "Diese Effekte wendet dein Build bereits automatisch an – kein zusätzlicher Consumer nötig.",
    );
    expect(htmlDe).toContain('data-testid="combo-active-effect-Chill"');
    expect(htmlDe).toContain('data-testid="combo-active-effect-Empower"');
    expect(htmlDe).toContain('data-testid="combo-active-effect-Exposure"');
    expect(htmlDe).toContain('data-testid="combo-active-effect-Rage"');
    expect(htmlDe).toContain('data-testid="combo-hybrid-note-Rage"');
    expect(htmlDe).toContain("Wirkt passiv · optional konsumierbar");

    // 3) English copy check
    const htmlEn = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={SKILLS_BY_ID}
        supportsById={SUPPORTS_BY_ID}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_HANDLERS}
      />,
    );
    expect(htmlEn).toContain("2 active synergies");
    expect(htmlEn).toContain("All core setups covered");
    expect(htmlEn).toContain("Your Active Combo Loop");
    expect(htmlEn).toContain("Optional Synergies &amp; Optimizations");
    expect(htmlEn).toContain("Works fine without it");
    expect(htmlEn).toContain("Show options ▾");
    expect(htmlEn).toContain("Active Buffs, Debuffs &amp; Control");
    expect(htmlEn).toContain(
      "Your build applies these effects automatically — no extra consumer needed.",
    );
    expect(htmlEn).toContain("Active passively · optionally consumable");
    expect(htmlEn).not.toContain("Unused Synergy Potential");

    // 4) Design system guard: rounded-full is strictly limited to GemIconOrb/GemIconBadge and tiny 6px status/focus dots
    const allRoundedFullTags =
      htmlDe.match(/<[^>]*class="[^"]*rounded-full[^"]*"[^>]*>/g) ?? [];
    for (const tag of allRoundedFullTags) {
      const isGemOrbOrBadge =
        tag.includes('data-testid="gem-icon-orb"') ||
        tag.includes('data-testid="gem-icon-badge"') ||
        tag.includes('data-testid="gem-icon-image"');
      const isTinyDot = tag.includes("h-1.5 w-1.5");
      expect(
        isGemOrbOrBadge || isTinyDot,
        `Unexpected rounded-full element in ComboLoopView: ${tag}`,
      ).toBe(true);
    }
  });

  it("renders Section 2 (Core Gaps with 'Why?' explanation) directly below Section 1 (Active Flow), and cleanly separates isolated Unused Combo Resources", () => {
    // Build with:
    // - Active synergy: Pounce -> Mark -> Cross Slash
    // - Core gap: Cross Slash (+ Biting Frost I) consumes Freeze with NO Freeze producer
    // - Unused combo resource: a skill producing PowerCharge without any PowerCharge consumer
    const powerChargeProducer = POE2_SKILLS.find(
      (skill) =>
        skill.produces.includes("PowerCharge") &&
        !skill.produces.includes("Freeze") &&
        !skill.consumes.includes("PowerCharge"),
    );
    expect(powerChargeProducer).toBeDefined();
    if (!powerChargeProducer) return;

    const coreGapBuild = createEmptyBuildPlan({
      id: "b-core-gap-73",
      name: "Core Gap Test",
      className: "Druid",
      focusTags: ["Cold", "Melee"],
      skillSlots: [
        {
          id: "slot-pounce",
          role: "utility",
          skillId: "WolfPounce",
          variants: [],
        },
        {
          id: "slot-cross",
          role: "payoff",
          skillId: "WolfCrossSlash",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["BitingFrostSupport"] },
          ],
        },
        {
          id: "slot-power",
          role: "setup",
          skillId: powerChargeProducer.id,
          variants: [],
        },
      ],
    });

    const analysis = analyzeMacroCombos(
      coreGapBuild,
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );

    expect(analysis.activeSynergies).toContain("Mark");
    expect(analysis.coreGaps.some((g) => g.id === "Freeze")).toBe(true);
    expect(
      analysis.unusedResources.some((r) => r.mechanic === "PowerCharge"),
    ).toBe(true);

    // WorkspaceNavBar reports the real core gap alert
    const navHtmlEn = renderToStaticMarkup(
      <WorkspaceNavBar
        build={coreGapBuild}
        activeTab="combos"
        assignedSkillsCount={3}
        activeSupportLabSkillName="Cross Slash"
        activeSupportLabSocketCount={1}
        activeCombosCount={analysis.activeSynergyCount}
        missingCombosCount={analysis.coreGaps.length}
        optionalSynergiesCount={analysis.optionalSynergies.length}
        messages={getUiMessages("en")}
        onSelectTab={() => {}}
        onJumpToComboGaps={() => {}}
      />,
    );
    expect(navHtmlEn).toContain('data-testid="workspace-pulse-gaps"');
    expect(navHtmlEn).toContain("Setup Gap");

    // ComboLoopView renders Section 1 (Active Flow) ABOVE Section 2 (Core Gaps) ABOVE Section 4B (Unused Combo Resources)
    const htmlDe = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={SKILLS_BY_ID}
        supportsById={SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_HANDLERS}
      />,
    );

    const flowIdx = htmlDe.indexOf('data-testid="combo-flow-section"');
    const gapsIdx = htmlDe.indexOf('data-testid="combo-gaps-section"');
    const unusedIdx = htmlDe.indexOf(
      'data-testid="combo-unused-resources-section"',
    );
    expect(flowIdx).toBeGreaterThan(0);
    expect(gapsIdx).toBeGreaterThan(flowIdx);
    expect(unusedIdx).toBeGreaterThan(gapsIdx);

    // Core gap displays explicit "Why?" explanation directly on consumer
    expect(htmlDe).toContain('data-testid="combo-gap-card-Freeze"');
    expect(htmlDe).toContain(
      'data-testid="combo-gap-consumer-reason-Freeze-slot-cross"',
    );
    expect(htmlDe).toContain("Beißender Frost I");

    // Unused combo resource is cleanly separated from Active Effects
    expect(htmlDe).toContain("Ungenutzte Kombo-Ressourcen");
    expect(htmlDe).toContain('data-testid="combo-unused-resource-PowerCharge"');
  });

  it("shows equally good effects as one gap that names them all (#374)", () => {
    const analysis = analyzeMacroCombos(
      createEmptyBuildPlan({
        id: "b-374",
        name: "Combat Frenzy",
        className: "Druid",
        skillSlots: [{ id: "slot", role: "utility", skillId: "CombatFrenzy", variants: [] }],
      }),
      { skills: POE2_SKILLS, supports: POE2_SUPPORTS },
      { maxSkillSuggestions: 6, maxSupportSuggestions: 5 },
    );
    const text = renderToStaticMarkup(
      <ComboLoopView
        analysis={analysis}
        skillsById={SKILLS_BY_ID}
        supportsById={SUPPORTS_BY_ID}
        locale="de"
        messages={getUiMessages("de")}
        {...NOOP_HANDLERS}
      />,
    ).replace(/<[^>]+>/g, "");
    expect(text).toContain("1 offene Setup-Lücke");
    expect(text).toContain("Fehlendes Setup: Elektrisieren, Einfrieren oder Festsetzen");
    expect(text).toContain("Einer dieser Effekte genügt.");
  });
});
