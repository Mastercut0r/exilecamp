import {
  createEmptyBuildPlan,
  summarizeVariantMechanics,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { MacroBoard } from "./MacroBoard";
import {
  DEFAULT_COMPARISON_MAX_PILLS,
  DEFAULT_WORKBENCH_MAX_PILLS,
  SocketMechanicsSummaryBar,
} from "./SocketMechanicsSummaryBar";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

const SUPPORTS_BY_ID = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

const NOOP_MACRO_HANDLERS = {
  onAddSkill: () => {},
  onAssignSkill: () => {},
  onChangeSlotFocus: () => {},
  onRemoveSlot: () => {},
  onOptimizeSupports: () => {},
} as const;

describe("SocketMechanicsSummaryBar (#43)", () => {
  it("renders nothing for an empty variant (0 supports)", () => {
    const emptySummary = summarizeVariantMechanics(
      { id: "v-empty", name: "Empty", supportIds: [] },
      SUPPORTS_BY_ID,
    );

    const html = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={emptySummary}
        supportsById={SUPPORTS_BY_ID}
        density="workbench"
        locale="en"
        messages={getUiMessages("en")}
      />,
    );

    expect(html).toBe("");
  });

  it("enforces max visible pill limits and renders overflow pills for workbench (6) and comparison (4)", () => {
    // 7+ distinct active buckets: hitDamage, gemLevel, addedDamage, speed, area, additionalProjectiles, mana
    const supportIds = [
      "MeleePhysicalDamageSupport", // +35% more dmg, -10% less speed
      "ConcentratedAreaSupport", // +30% more dmg, -50% area
      "ColdMasterySupport", // +1 gem level
      "BrutalitySupport", // +25% extra, +20% mana
      "MultishotSupport", // +2 proj, -35% less dmg, -20% less speed
    ];
    const summary = summarizeVariantMechanics(
      { id: "v-full", name: "Full", supportIds },
      SUPPORTS_BY_ID,
    );
    expect(summary.buckets.length).toBeGreaterThan(DEFAULT_WORKBENCH_MAX_PILLS);

    const workbenchHtmlEn = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={summary}
        supportsById={SUPPORTS_BY_ID}
        density="workbench"
        locale="en"
        messages={getUiMessages("en")}
        defaultOpenOverflow
      />,
    );
    expect(workbenchHtmlEn).toContain(
      `data-visible-buckets="${DEFAULT_WORKBENCH_MAX_PILLS}"`,
    );
    const workbenchHiddenCount =
      summary.buckets.length - DEFAULT_WORKBENCH_MAX_PILLS;
    expect(workbenchHtmlEn).toContain(`+${workbenchHiddenCount} more`);
    expect(workbenchHtmlEn).toContain("Additional active mechanics");

    const workbenchHtmlDe = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={summary}
        supportsById={SUPPORTS_BY_ID}
        density="workbench"
        locale="de"
        messages={getUiMessages("de")}
      />,
    );
    expect(workbenchHtmlDe).toContain(`+${workbenchHiddenCount} weitere`);

    const comparisonHtml = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={summary}
        supportsById={SUPPORTS_BY_ID}
        density="comparison"
        locale="de"
        messages={getUiMessages("de")}
      />,
    );
    const comparisonHiddenCount =
      summary.buckets.length - DEFAULT_COMPARISON_MAX_PILLS;
    expect(comparisonHtml).toContain(
      `data-visible-buckets="${DEFAULT_COMPARISON_MAX_PILLS}"`,
    );
    expect(comparisonHtml).toContain(`data-testid="socket-summary-overflow-comparison"`);
    expect(comparisonHtml).toContain(`+${comparisonHiddenCount}`);
    // Comparison cards stay super-compact: "+N" without "weitere"
    expect(comparisonHtml).not.toContain(`+${comparisonHiddenCount} weitere`);
  });

  it("renders combined tooltip with scaling glossary explanation (#42) and multiplicative support breakdown in EN and DE", () => {
    const supportIds = [
      "MeleePhysicalDamageSupport", // Heavy Swing +35%
      "ConcentratedAreaSupport", // Concentrated Area +30%
      "ColdMasterySupport", // Cold Mastery +1 Gem Lvl
    ];
    const summary = summarizeVariantMechanics(
      { id: "v-boss", name: "Boss", supportIds },
      SUPPORTS_BY_ID,
    );

    const enHtml = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={summary}
        supportsById={SUPPORTS_BY_ID}
        density="workbench"
        locale="en"
        messages={getUiMessages("en")}
        defaultOpenBucketId="hitDamage"
      />,
    );

    // 1) Scaling glossary explanation (#42)
    expect(enHtml).toContain('role="tooltip"');
    expect(enHtml).toContain("More Damage (Multiplicative)");
    expect(enHtml).toContain("Rule of thumb");
    // 2) Per-support breakdown + multiplicative formula
    expect(enHtml).toContain("Contributing Supports");
    expect(enHtml).toContain(
      "Heavy Swing +35% × Concentrated Area +30% = ",
    );
    expect(enHtml).toContain("×1.76");
    // Separate +Gem Level pill
    expect(enHtml).toContain("+1");
    expect(enHtml).toContain("Gem Lvl");

    const deHtml = renderToStaticMarkup(
      <SocketMechanicsSummaryBar
        summary={summary}
        supportsById={SUPPORTS_BY_ID}
        density="workbench"
        locale="de"
        messages={getUiMessages("de")}
        defaultOpenBucketId="gemLevel"
      />,
    );

    expect(deHtml).toContain("+Skill-Gem-Stufe");
    expect(deHtml).toContain("Basis-Skalierung");
    expect(deHtml).toContain("Beitragende Supports");
    expect(deHtml).toContain("Kältebeherrschung");
    expect(deHtml).toContain("Gem-Stufe");
  });

  it("names the part of the damage a bonus works on instead of a formula (#255)", () => {
    const summary = summarizeVariantMechanics(
      {
        id: "v-types",
        name: "Types",
        supportIds: ["MeleePhysicalDamageSupport", "ConcentratedAreaSupport"],
      },
      SUPPORTS_BY_ID,
      { skill: POE2_SKILLS.find((skill) => skill.id === "LunarAssault")! },
    );
    const render = (locale: "en" | "de") =>
      renderToStaticMarkup(
        <SocketMechanicsSummaryBar
          summary={summary}
          supportsById={SUPPORTS_BY_ID}
          density="workbench"
          locale={locale}
          messages={getUiMessages(locale)}
          defaultOpenBucketId="hitDamage"
        />,
      );
    // 1.07 (Heavy Swing on 20% physical damage) x 1.30 (Concentrated Area)
    expect(render("en")).toContain("×1.39");
    expect(render("en")).toContain("applies to 20% of the damage");
    expect(render("de")).toContain("wirkt auf 20 % des Schadens");
    expect(render("en")).not.toContain("socket-summary-formula-hitDamage");
  });

  it("integrates into SupportExplorerWorkbench and VariantComparisonCard while leaving MacroBoard SkillSlotCard untouched", () => {
    const skill = POE2_SKILLS.find((s) => s.id === "BearMaul") ?? POE2_SKILLS[0]!;
    const build = createEmptyBuildPlan({
      id: "b-summary-integration",
      name: "Bear Slam",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: skill.id,
          activeVariantId: "var-boss",
          variants: [
            {
              id: "var-boss",
              name: "Boss Burst",
              supportIds: [
                "MeleePhysicalDamageSupport",
                "ConcentratedAreaSupport",
                "ColdMasterySupport",
              ],
            },
            {
              id: "var-clear",
              name: "Smooth Clear",
              supportIds: ["RapidAttacksSupport", "MagnifiedAreaSupport"],
            },
            {
              id: "var-empty",
              name: "Empty",
              supportIds: [],
            },
          ],
        },
      ],
    });

    // Workbench + Comparison cards render the compact summary bars
    const workbenchHtml = renderToStaticMarkup(
      <SupportExplorerWorkbench
        build={build}
        slot={build.skillSlots[0]!}
        skill={skill}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        onBackToMacroBoard={() => {}}
        onSelectSlot={() => {}}
        onUpdateSlotSupports={() => {}}
      />,
    );

    // Workbench container renders the workbench bar for active editing variant
    expect(workbenchHtml).toContain(
      'data-testid="socket-mechanics-summary-workbench"',
    );
    expect(workbenchHtml).toContain("×1.76");
    expect(workbenchHtml).toContain("+1");
    // Variant comparison cards render comparison bars for populated variants only (2 populated, 1 empty -> 2 occurrences)
    const comparisonMatches = workbenchHtml.match(
      /data-testid="socket-mechanics-summary-comparison"/g,
    );
    expect(comparisonMatches).toHaveLength(2);
    // Smooth Clear variant shows Speed & AoE pills directly on card
    expect(workbenchHtml).toContain("+15%");
    expect(workbenchHtml).toContain("+35%");
    // At rest, no tooltip popovers are rendered
    expect(workbenchHtml).not.toContain('role="tooltip"');

    // MacroBoard (SkillSlotCard) must stay intentionally calm: NO socket summary bars!
    const macroHtml = renderToStaticMarkup(
      <MacroBoard
        build={build}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale="en"
        messages={getUiMessages("en")}
        {...NOOP_MACRO_HANDLERS}
      />,
    );
    expect(macroHtml).not.toContain("socket-mechanics-summary-");
  });
});
