import {
  exploreCompatibleSupports,
  SCALING_GLOSSARY_KEYS,
} from "@poe2-planner/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { POE2_SCALING_GLOSSARY } from "virtual:poe2-scaling-glossary";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import {
  computeTooltipViewportPosition,
  TOOLTIP_OFFSET_PX,
  TOOLTIP_VIEWPORT_MARGIN,
} from "./InfoTooltip";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";
import { SupportFamilyCard } from "./SupportFamilyCard";

describe("InfoTooltip viewport collision positioning", () => {
  const viewport = { width: 1280, height: 720 };
  const tooltip = { width: 288, height: 140 };

  it("keeps preferred top placement when sufficient vertical space exists", () => {
    const pos = computeTooltipViewportPosition(
      { top: 320, bottom: 344, left: 500, right: 620, width: 120, height: 24 },
      tooltip,
      viewport,
      "top",
    );

    expect(pos.placement).toBe("top");
    expect(pos.top).toBe(320 - tooltip.height - TOOLTIP_OFFSET_PX);
    expect(pos.left).toBe(Math.round(500 + 60 - tooltip.width / 2));
  });

  it("flips from top to bottom near the top viewport edge", () => {
    const pos = computeTooltipViewportPosition(
      { top: 24, bottom: 48, left: 500, right: 620, width: 120, height: 24 },
      tooltip,
      viewport,
      "top",
    );

    expect(pos.placement).toBe("bottom");
    expect(pos.top).toBe(48 + TOOLTIP_OFFSET_PX);
  });

  it("flips from bottom to top near the bottom viewport edge", () => {
    const pos = computeTooltipViewportPosition(
      { top: 680, bottom: 704, left: 500, right: 620, width: 120, height: 24 },
      tooltip,
      viewport,
      "bottom",
    );

    expect(pos.placement).toBe("top");
    expect(pos.top).toBe(680 - tooltip.height - TOOLTIP_OFFSET_PX);
  });

  it("clamps horizontal position inside viewport margins near left and right edges", () => {
    const leftEdge = computeTooltipViewportPosition(
      { top: 320, bottom: 344, left: 4, right: 64, width: 60, height: 24 },
      tooltip,
      viewport,
      "top",
    );
    expect(leftEdge.left).toBe(TOOLTIP_VIEWPORT_MARGIN);

    const rightEdge = computeTooltipViewportPosition(
      {
        top: 320,
        bottom: 344,
        left: 1220,
        right: 1276,
        width: 56,
        height: 24,
      },
      tooltip,
      viewport,
      "top",
    );
    expect(rightEdge.left).toBe(
      viewport.width - tooltip.width - TOOLTIP_VIEWPORT_MARGIN,
    );
  });
});

describe("ScalingGlossaryTooltip & SupportFamilyCard integration", () => {
  it("loads the full generated scaling glossary via virtual module", () => {
    expect(POE2_SCALING_GLOSSARY).toHaveLength(SCALING_GLOSSARY_KEYS.length);
  });

  it("renders accessible localized tooltips in EN and DE including category badge and rule of thumb", () => {
    const enHtml = renderToStaticMarkup(
      <ScalingGlossaryBadge
        glossaryKey="moreDamage"
        locale="en"
        messages={getUiMessages("en")}
        defaultOpen
      >
        +35% more Damage
      </ScalingGlossaryBadge>,
    );

    expect(enHtml).toContain('role="tooltip"');
    expect(enHtml).toContain("aria-describedby=");
    expect(enHtml).toContain("border-dotted");
    expect(enHtml).toContain("ui-popover-frame");
    expect(enHtml).toContain("font-display");
    expect(enHtml).toContain("More Damage (Multiplicative)");
    expect(enHtml).toContain("Multiplicative");
    expect(enHtml).toContain("Rule of thumb");

    const deHtml = renderToStaticMarkup(
      <ScalingGlossaryBadge
        glossaryKey="gemLevel"
        locale="de"
        messages={getUiMessages("de")}
        defaultOpen
      >
        +1 to Skill Gem Level
      </ScalingGlossaryBadge>,
    );

    expect(deHtml).toContain('role="tooltip"');
    expect(deHtml).toContain("+Skill-Gem-Stufe");
    expect(deHtml).toContain("Basis-Skalierung");
    expect(deHtml).toContain("Faustregel");
  });

  it("renders distinct tooltips for multiplicative less vs additive reduced penalties", () => {
    const lessHtml = renderToStaticMarkup(
      <ScalingGlossaryBadge
        glossaryKey="lessDamage"
        locale="de"
        messages={getUiMessages("de")}
        defaultOpen
      >
        -20% less Damage
      </ScalingGlossaryBadge>,
    );
    const reducedHtml = renderToStaticMarkup(
      <ScalingGlossaryBadge
        glossaryKey="reducedDamage"
        locale="de"
        messages={getUiMessages("de")}
        defaultOpen
      >
        -20% reduced Damage
      </ScalingGlossaryBadge>,
    );

    expect(lessHtml).toContain("Weniger Schaden");
    expect(lessHtml).toContain("Multiplikativer Malus");
    expect(reducedHtml).toContain("Verringerter Schaden");
    expect(reducedHtml).toContain("Additiver Malus");
  });

  it("renders glossary triggers on SupportFamilyCard effect, drawback, and mana badges without clutter at rest", () => {
    const skillsById = new Map(POE2_SKILLS.map((s) => [s.id, s]));
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    const heavySwing = POE2_SUPPORTS.find(
      (s) => s.id === "MeleePhysicalDamageSupport",
    );
    expect(heavySwing).toBeDefined();

    const meleeSkill = POE2_SKILLS.find((s) => s.id === "BearMaul");
    expect(meleeSkill).toBeDefined();

    const explored = exploreCompatibleSupports(
      meleeSkill!,
      "payoff",
      POE2_SUPPORTS,
      { lineage: "include" },
    );
    const heavyGroup = explored.groups.find((group) =>
      group.variants.some((v) => v.support.id === heavySwing!.id),
    );
    expect(heavyGroup).toBeDefined();

    const cardHtml = renderToStaticMarkup(
      <SupportFamilyCard
        group={heavyGroup!}
        socketLimit={5}
        socketedCount={0}
        skillsById={skillsById}
        supportsById={supportsById}
        locale="de"
        messages={getUiMessages("de")}
        onSocketSupport={() => {}}
        onUnsocketSupport={() => {}}
      />,
    );

    // Trigger badges carry accessible glossary hooks and flat InfoTrigger dotted underline indicators
    expect(cardHtml).toContain('data-ui="surface-card"');
    expect(cardHtml).toContain('data-testid="scaling-glossary-trigger-moreDamage"');
    expect(cardHtml).toContain('data-testid="scaling-glossary-trigger-lessSpeed"');
    expect(cardHtml).toContain(
      'data-testid="scaling-glossary-trigger-manaMultiplier"',
    );
    expect(cardHtml).toContain("border-dotted");
    expect(cardHtml).toContain("cursor-help");
    expect(cardHtml).toContain('data-ui="callout"');
    expect(cardHtml).toContain('data-ui="button"');
    // Misleading edit-icon Feel Note badge is removed
    expect(cardHtml).not.toContain("✎ ");
    // At rest, no tooltip popovers are rendered into the card DOM
    expect(cardHtml).not.toContain('role="tooltip"');
  });
});
