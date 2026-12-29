// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  type BuildPlan,
  type BuildSkillSlot,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { SupportExplorerWorkbench } from "./SupportExplorerWorkbench";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const LUNAR_BLESSING = POE2_SKILLS.find(
  (skill) => skill.id === "WolfLunarBlessing",
)!;
const FROST_BOMB = POE2_SKILLS.find((skill) => skill.id === "FrostBomb")!;

const TEST_CATALOG = POE2_SUPPORTS.filter((support) =>
  [
    "EfficiencySupportTwo",
    "CooldownRecoverySupportTwo",
    "ProlongedDurationSupport",
    "ProlongedDurationSupportTwo",
  ].includes(support.id),
);

function normalizeSpaces(text: string | null | undefined): string {
  return (text ?? "").replaceAll("\u00a0", " ");
}

function clickElement(element: HTMLElement | null): void {
  expect(element).not.toBeNull();
  act(() => {
    element!.click();
  });
}

describe("Lunar Blessing × Prolonged Duration UI (#200)", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    document.body.innerHTML = "";
  });

  function mountWorkbench(options: {
    readonly build: BuildPlan;
    readonly slot: BuildSkillSlot;
    readonly skill: SkillDefinition;
    readonly locale: SupportedLocale;
    readonly catalog?: readonly SupportDefinition[];
    readonly onUpdateSlotSupports?: ReturnType<typeof vi.fn>;
  }) {
    const catalog = options.catalog ?? TEST_CATALOG;
    act(() => {
      root.render(
        <SupportExplorerWorkbench
          build={options.build}
          slot={options.slot}
          skill={options.skill}
          skills={POE2_SKILLS}
          supports={catalog}
          locale={options.locale}
          messages={getUiMessages(options.locale)}
          onBackToMacroBoard={vi.fn()}
          onSelectSlot={vi.fn()}
          onUpdateSlotSupports={options.onUpdateSlotSupports ?? vi.fn()}
          onCreateVariant={vi.fn()}
          onDuplicateVariant={vi.fn()}
          onRenameVariant={vi.fn()}
          onDeleteVariant={vi.fn()}
          onActivateVariant={vi.fn()}
        />,
      );
    });
  }

  it("reproduces Lunar Blessing + Efficiency II + Cooldown II + Prolonged Duration II in DE and EN with collapsed and expanded details", () => {
    const build = createEmptyBuildPlan({
      id: "lunar-repro",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          skillId: LUNAR_BLESSING.id,
          role: "utility",
          activeVariantId: "standard",
          variants: [
            {
              id: "standard",
              name: "Standard",
              supportIds: [
                "EfficiencySupportTwo",
                "CooldownRecoverySupportTwo",
                "ProlongedDurationSupportTwo",
              ],
            },
          ],
        },
      ],
    });

    // 1. German (DE)
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: LUNAR_BLESSING,
      locale: "de",
    });

    const variantCard = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-standard"]',
    )!;
    expect(variantCard).not.toBeNull();

    // Collapse details first to verify compact variant overview works even with closed details
    const detailsToggle = variantCard.querySelector<HTMLButtonElement>(
      '[data-testid="variant-details-toggle-standard"]',
    );
    expect(detailsToggle).not.toBeNull();
    if (detailsToggle?.getAttribute("aria-expanded") === "true") {
      clickElement(detailsToggle);
    }
    expect(detailsToggle?.getAttribute("aria-expanded")).toBe("false");
    expect(
      variantCard.querySelector(
        '[data-testid="lunar-duration-example-details-standard"]',
      ),
    ).toBeNull();

    // Collapsed details: compact variant overview has "+35%" + "Dauer" and the example trigger
    const summaryPill = variantCard.querySelector<HTMLElement>(
      '[data-testid="socket-summary-pill-comparison-duration"]',
    );
    expect(normalizeSpaces(summaryPill?.textContent)).toContain("+35%");
    expect(normalizeSpaces(summaryPill?.textContent)).toContain("Dauer");

    const summaryTrigger = variantCard.querySelector<HTMLButtonElement>(
      '[data-testid="lunar-duration-example-summary-comparison"]',
    );
    expect(summaryTrigger).not.toBeNull();

    clickElement(summaryTrigger);
    const tooltipText = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(tooltipText).toContain("5 s Basisdauer plus 0,2 s je verbrauchtem Rausch");
    expect(tooltipText).toContain("Gem-Modifikator (+35 %)");
    expect(tooltipText).toContain("Offene Modellannahme:");
    expect(tooltipText).toContain("5,00 s");
    expect(tooltipText).toContain("6,75 s");
    expect(tooltipText).toContain("11,00 s");
    expect(tooltipText).toContain("12,75 s");
    expect(tooltipText).toContain("+15,9 %");
    expect(tooltipText).toContain("gegenüber einem freien Sockel +1,75 s");
    expect(tooltipText).toContain("gegenüber Verlängerte Dauer I nur +0,25 s");
    expect(tooltipText).toContain("14,85 s");

    // Assumption appears BEFORE the example numbers
    expect(tooltipText.indexOf("Offene Modellannahme:")).toBeLessThan(
      tooltipText.indexOf("6,75 s"),
    );

    // Escape closes the tooltip
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();

    // Open Details ("Spielgefühl & Hinweise"): localized "+35 % Dauer" + same context
    clickElement(detailsToggle);
    expect(detailsToggle?.getAttribute("aria-expanded")).toBe("true");

    const detailsText = normalizeSpaces(variantCard.textContent);
    expect(detailsText).toContain("+35 % Dauer");
    expect(detailsText).not.toContain("+35% Duration");

    const detailsTrigger = variantCard.querySelector<HTMLButtonElement>(
      '[data-testid="lunar-duration-example-details-standard"]',
    );
    expect(detailsTrigger).not.toBeNull();
    clickElement(detailsTrigger);

    const detailsTooltipText = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(detailsTooltipText).toContain("12,75 s");
    expect(detailsTooltipText).toContain("+15,9 %");
    // No duplicate explanation inside one tooltip
    expect(detailsTooltipText.split("Offene Modellannahme:").length - 1).toBe(1);

    // 2. English (EN)
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: LUNAR_BLESSING,
      locale: "en",
    });

    const enSummaryTrigger = host.querySelector<HTMLButtonElement>(
      '[data-testid="variant-card-standard"] [data-testid="lunar-duration-example-summary-comparison"]',
    );
    clickElement(enSummaryTrigger);
    const enTooltip = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(enTooltip).toContain("5 s base duration plus 0.2 s per Rage spent");
    expect(enTooltip).toContain("gem modifier (+35%)");
    expect(enTooltip).toContain("12.75 s");
    expect(enTooltip).toContain("+15.9%");
    expect(enTooltip).toContain("14.85 s");
  });

  it("keeps two simultaneously visible variants on their own socketed stages and isolates card preview without activating non-editing variants", () => {
    const build = createEmptyBuildPlan({
      id: "lunar-two-variants",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          skillId: LUNAR_BLESSING.id,
          role: "utility",
          activeVariantId: "var-a",
          variants: [
            {
              id: "var-a",
              name: "Variante I",
              supportIds: ["ProlongedDurationSupport"],
            },
            {
              id: "var-b",
              name: "Variante II",
              supportIds: ["ProlongedDurationSupportTwo"],
            },
          ],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: LUNAR_BLESSING,
      locale: "de",
    });

    const cardA = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-var-a"]',
    )!;
    const cardB = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-var-b"]',
    )!;
    expect(cardA.dataset.editing).toBe("true");
    expect(cardB.dataset.editing).toBe("false");

    // Variant A shows Stage I (+30% -> 6,50 s / 12,50 s / +13,6 %)
    clickElement(
      cardA.querySelector<HTMLButtonElement>(
        '[data-testid="lunar-duration-example-summary-comparison"]',
      ),
    );
    const tooltipA = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(tooltipA).toContain("6,50 s");
    expect(tooltipA).toContain("12,50 s");
    expect(tooltipA).toContain("+13,6 %");

    // Close Variant A's tooltip, then open tooltip on non-editing Variant B: shows Stage II (+35%) and does NOT switch editing!
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    clickElement(
      cardB.querySelector<HTMLButtonElement>(
        '[data-testid="lunar-duration-example-summary-comparison"]',
      ),
    );
    const tooltipB = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(tooltipB).toContain("6,75 s");
    expect(tooltipB).toContain("12,75 s");
    expect(tooltipB).toContain("+15,9 %");
    expect(cardA.dataset.editing).toBe("true");
    expect(cardB.dataset.editing).toBe("false");

    // Close tooltip, then preview Stage II on the Support Card while Variant A still has Stage I socketed
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    const stageTwoButton = host.querySelector<HTMLButtonElement>(
      'button[data-option-value="ProlongedDurationSupportTwo"]',
    );
    clickElement(stageTwoButton);

    // Card preview trigger now shows Stage II (6,75 s / 12,75 s)
    clickElement(
      host.querySelector<HTMLButtonElement>(
        '[data-testid="lunar-duration-example"]',
      ),
    );
    const cardTooltip = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(cardTooltip).toContain("6,75 s");
    expect(cardTooltip).toContain("12,75 s");

    // Close card preview tooltip, then verify Variant A's compact overview STILL shows Stage I (6,50 s / 12,50 s)
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    clickElement(
      cardA.querySelector<HTMLButtonElement>(
        '[data-testid="lunar-duration-example-summary-comparison"]',
      ),
    );
    const stillStageOneTooltip = normalizeSpaces(
      document.querySelector('[role="tooltip"]')?.textContent,
    );
    expect(stillStageOneTooltip).toContain("6,50 s");
    expect(stillStageOneTooltip).toContain("12,50 s");
  });

  it("updates on removal and omits the Rage hint for other Duration skills like Frost Bomb", () => {
    const emptyBuild = createEmptyBuildPlan({
      id: "lunar-empty",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          skillId: LUNAR_BLESSING.id,
          role: "utility",
          activeVariantId: "standard",
          variants: [{ id: "standard", name: "Standard", supportIds: [] }],
        },
        {
          id: "slot-frost",
          skillId: FROST_BOMB.id,
          role: "setup",
          activeVariantId: "frost-std",
          variants: [
            {
              id: "frost-std",
              name: "Standard",
              supportIds: ["ProlongedDurationSupportTwo"],
            },
          ],
        },
      ],
    });

    // After removing Prolonged Duration from Lunar Blessing, summary trigger disappears, card trigger stays available
    mountWorkbench({
      build: emptyBuild,
      slot: emptyBuild.skillSlots[0]!,
      skill: LUNAR_BLESSING,
      locale: "de",
    });
    expect(
      host.querySelector(
        '[data-testid="lunar-duration-example-summary-comparison"]',
      ),
    ).toBeNull();
    expect(
      host.querySelector('[data-testid="lunar-duration-example"]'),
    ).not.toBeNull();

    // Switching slot to Frost Bomb: no Rage hint anywhere
    mountWorkbench({
      build: emptyBuild,
      slot: emptyBuild.skillSlots[1]!,
      skill: FROST_BOMB,
      locale: "de",
    });
    expect(
      host.querySelector('[data-testid="lunar-duration-example"]'),
    ).toBeNull();
    expect(
      host.querySelector(
        '[data-testid="lunar-duration-example-summary-comparison"]',
      ),
    ).toBeNull();
    expect(
      host.querySelector(
        '[data-testid="lunar-duration-example-details-frost-std"]',
      ),
    ).toBeNull();
  });

  it("separates Prolonged Duration's contribution from the combined duration sum when multiple duration sources are socketed", () => {
    const extraDurationSupport: SupportDefinition = {
      ...TEST_CATALOG.find(
        (support) => support.id === "ProlongedDurationSupport",
      )!,
      id: "SyntheticExtraDurationSupport",
      name: "Extra Duration",
      localizedName: { en: "Extra Duration", de: "Zusatzdauer" },
      gemFamily: "Extra Duration",
      constantStats: [
        { id: "skill_effect_duration_+%", value: 20 },
      ],
      effects: [
        {
          kind: "duration",
          value: 20,
          statId: "skill_effect_duration_+%",
          label: "+20% Duration",
        },
      ],
    };

    const build = createEmptyBuildPlan({
      id: "lunar-multi-duration",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-lunar",
          skillId: LUNAR_BLESSING.id,
          role: "utility",
          activeVariantId: "multi",
          variants: [
            {
              id: "multi",
              name: "Multi",
              supportIds: [
                "ProlongedDurationSupportTwo",
                "SyntheticExtraDurationSupport",
              ],
            },
          ],
        },
      ],
    });

    mountWorkbench({
      build,
      slot: build.skillSlots[0]!,
      skill: LUNAR_BLESSING,
      locale: "de",
      catalog: [...TEST_CATALOG, extraDurationSupport],
    });

    const summaryPill = host.querySelector<HTMLElement>(
      '[data-testid="variant-card-multi"] [data-testid="socket-summary-pill-comparison-duration"]',
    );
    expect(normalizeSpaces(summaryPill?.textContent)).toContain("+55%");
    expect(normalizeSpaces(summaryPill?.textContent)).toContain("Dauer");

    const trigger = host.querySelector<HTMLButtonElement>(
      '[data-testid="variant-card-multi"] [data-testid="lunar-duration-example-summary-comparison"]',
    );
    clickElement(trigger);

    const multiNote = normalizeSpaces(
      document.querySelector(
        '[data-testid="lunar-duration-example-summary-comparison-multi-source"]',
      )?.textContent,
    );
    expect(multiNote).toContain("Verlängerte Dauer II: +35 %");
    expect(multiNote).toContain("+55% Dauer");
  });
});
