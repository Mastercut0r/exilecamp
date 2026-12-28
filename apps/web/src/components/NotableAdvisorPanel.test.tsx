// @vitest-environment jsdom
import {
  addPlannedPassiveTarget,
  buildPassiveTreeIndex,
  clearPlannedPassiveTargets,
  createEmptyBuildPlan,
  removePlannedPassiveTarget,
  type BuildPlan,
  type GeneratedTreeDataset,
  type PassiveNode,
} from "@poe2-planner/domain";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { NotableAdvisorPanel } from "./NotableAdvisorPanel";

const SYNTHETIC_NODES: readonly PassiveNode[] = [
  {
    id: 1,
    name: "DRUID",
    kind: "classStart",
    classesStart: ["Druid"],
    stats: [],
    neighbors: [10, 30],
    x: 0,
    y: 0,
  },
  {
    id: 10,
    name: "Attribute",
    kind: "small",
    stats: ["+5 to any Attribute"],
    neighbors: [1, 11, 15],
    x: 40,
    y: 0,
  },
  {
    id: 11,
    name: "Cold Reach",
    kind: "small",
    stats: ["12% increased Cold Damage"],
    neighbors: [10, 12],
    x: 80,
    y: 0,
  },
  {
    id: 12,
    name: "Frostbite Core",
    localizedName: { en: "Frostbite Core", de: "Frostbiss-Kern" },
    kind: "notable",
    stats: ["30% increased Cold Damage", "25% increased Freeze Buildup"],
    neighbors: [11, 13],
    x: 120,
    y: 0,
  },
  {
    id: 13,
    name: "Winter Step",
    kind: "small",
    stats: ["10% increased Attack Speed"],
    neighbors: [12, 14],
    x: 160,
    y: 0,
  },
  {
    id: 14,
    name: "Glacial Apex",
    localizedName: { en: "Glacial Apex", de: "Eisiger Gipfel" },
    kind: "notable",
    stats: ["35% increased Cold Damage with Attacks", "20% increased Freeze Duration"],
    neighbors: [13],
    x: 200,
    y: 0,
  },
  {
    id: 15,
    name: "Side Context",
    kind: "small",
    stats: ["8% increased Maximum Life"],
    neighbors: [10],
    x: 40,
    y: 45,
  },
  {
    id: 30,
    name: "Iron Bark",
    kind: "small",
    stats: ["15% increased Armour"],
    neighbors: [1, 31],
    x: 0,
    y: -50,
  },
  {
    id: 31,
    name: "Stone Aegis",
    localizedName: { en: "Stone Aegis", de: "Stein-Ägis" },
    kind: "notable",
    stats: ["45% increased Armour", "+30 to maximum Life"],
    neighbors: [30, 32],
    x: 0,
    y: -100,
  },
  {
    id: 32,
    name: "Avatar of Frost",
    kind: "keystone",
    stats: ["All Damage contributes to Freeze Buildup", "Cannot inflict Ignite"],
    neighbors: [31],
    x: 40,
    y: -130,
  },
  {
    id: 99,
    name: "Kaom's Blessing",
    localizedName: { en: "Kaom's Blessing", de: "Kaoms Segen" },
    kind: "notable",
    anointOnly: true,
    recipe: ["Ferocity", "Fear", "Isolation"],
    stats: ["25% increased Cold Damage", "15% increased Area of Effect"],
    neighbors: [],
    x: -100,
    y: 100,
  },
];

const SYNTHETIC_TREE: GeneratedTreeDataset = {
  meta: {
    schemaVersion: 1,
    sourceRepo: "test/synthetic",
    sourceRef: "test",
    treeVersion: "test",
  },
  classes: [{ name: "Druid", startNodeId: 1, ascendancies: ["Shaman"] }],
  bounds: { minX: -120, maxX: 220, minY: -150, maxY: 120 },
  nodes: SYNTHETIC_NODES,
};

const SYNTHETIC_INDEX = buildPassiveTreeIndex(SYNTHETIC_TREE);

let mountedRoot: Root | null = null;
let mountedContainer: HTMLDivElement | null = null;

afterEach(() => {
  if (mountedRoot) {
    act(() => {
      mountedRoot?.unmount();
    });
    mountedRoot = null;
  }
  if (mountedContainer) {
    mountedContainer.remove();
    mountedContainer = null;
  }
});

function mountAdvisor(initialBuild: BuildPlan, locale: "de" | "en" = "de") {
  mountedContainer = document.createElement("div");
  document.body.appendChild(mountedContainer);
  mountedRoot = createRoot(mountedContainer);

  function Harness() {
    const [build, setBuild] = useState<BuildPlan>(initialBuild);
    return (
      <NotableAdvisorPanel
        treeIndex={SYNTHETIC_INDEX}
        build={build}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale={locale}
        messages={getUiMessages(locale)}
        onPlanTarget={(target) =>
          setBuild((prev) => addPlannedPassiveTarget(prev, target))
        }
        onRemovePlannedTarget={(targetNodeId, _name, idx) =>
          setBuild((prev) => removePlannedPassiveTarget(prev, targetNodeId, idx))
        }
        onClearPlannedTargets={() =>
          setBuild((prev) => clearPlannedPassiveTargets(prev))
        }
        onGoToProfile={() => {}}
        onGoToMacroBoard={() => {}}
      />
    );
  }

  act(() => {
    mountedRoot?.render(<Harness />);
  });
  return mountedContainer;
}

describe("NotableAdvisorPanel", () => {
  it("renders ranked notables with understandable value tiers, SVG path preview, and interactive node stats inspection", () => {
    const build = createEmptyBuildPlan({
      id: "b-adv-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Cold", "Freeze"],
    });

    const container = mountAdvisor(build, "de");

    // Top recommendation should be Frostbite Core (dist 3) with German name & value tier
    const frostCard = container.querySelector('[data-testid="notable-card-12"]');
    expect(frostCard).not.toBeNull();
    expect(frostCard?.textContent).toContain("Frostbiss-Kern");
    expect(frostCard?.textContent).toContain("+3 Pkt");
    expect(frostCard?.textContent).toContain("Sehr hohe Ausbeute");
    expect(frostCard?.textContent).toContain("30% increased Cold Damage");

    // SVG preview renders path edges and nodes
    const svg = container.querySelector('[data-testid="notable-path-svg"]');
    expect(svg).not.toBeNull();
    expect(svg?.querySelectorAll('[data-edge-role="path"]').length).toBe(3);

    // Travel summary explains intermediate attribute + small passive nodes
    const travelSummary = container.querySelector(
      '[data-testid="notable-path-travel-summary"]',
    );
    expect(travelSummary?.textContent).toContain("1× Attribut-Knoten");
    expect(travelSummary?.textContent).toContain("1× kleiner Passive");

    // Clicking a travel node inside the SVG updates the Node Inspector with its stats
    const travelNode = container.querySelector('[data-testid="svg-node-11"]');
    expect(travelNode).not.toBeNull();
    act(() => {
      travelNode?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const inspector = container.querySelector(
      '[data-testid="notable-path-node-inspector"]',
    );
    expect(inspector?.textContent).toContain("Cold Reach");
    expect(inspector?.textContent).toContain("12% increased Cold Damage");
    expect(inspector?.textContent).toContain("Schritt 2 von 3");
  });

  it("plans a notable into plannedNodes, sums points, and shrinks remaining distances live", () => {
    const build = createEmptyBuildPlan({
      id: "b-adv-2",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Cold", "Freeze"],
    });

    const container = mountAdvisor(build, "de");

    // Initially Glacial Apex (node 14) is 5 points away (10 -> 11 -> 12 -> 13 -> 14)
    expect(
      container.querySelector('[data-testid="notable-distance-14"]')?.textContent,
    ).toBe("+5 Pkt");

    // Click "Einplanen" on Frostbite Core (node 12, +3 pts)
    const planBtn = container.querySelector(
      '[data-testid="notable-plan-btn-12"]',
    ) as HTMLButtonElement | null;
    expect(planBtn).not.toBeNull();
    act(() => {
      planBtn?.click();
    });

    // Planned route now lists Frostbite Core (+3 Pkt) and total 3 Punkte
    expect(
      container.querySelector('[data-testid="notable-planned-total"]')?.textContent,
    ).toContain("3 Punkte gesamt");
    expect(
      container.querySelector('[data-testid="planned-step-12"]')?.textContent,
    ).toContain("Frostbiss-Kern");

    // Live Multi-Source BFS shrinks Glacial Apex (node 14) from +5 Pkt -> +2 Pkt!
    expect(
      container.querySelector('[data-testid="notable-distance-14"]')?.textContent,
    ).toBe("+2 Pkt");

    // Removing the planned step restores Glacial Apex back to +5 Pkt
    const removeBtn = container.querySelector(
      '[data-testid="remove-planned-step-12"]',
    ) as HTMLButtonElement | null;
    expect(removeBtn).not.toBeNull();
    act(() => {
      removeBtn?.click();
    });

    expect(
      container.querySelector('[data-testid="notable-distance-14"]')?.textContent,
    ).toBe("+5 Pkt");
    expect(
      container.querySelector('[data-testid="planned-step-12"]'),
    ).toBeNull();
  });

  it("supports filtering by goal direction, Keystones, and Anoint-Only (with recipe)", () => {
    const build = createEmptyBuildPlan({
      id: "b-adv-3",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: ["Cold", "Freeze"],
    });

    const container = mountAdvisor(build, "de");

    // Filter by Defense -> Stone Aegis (31) stays, Frostbite Core (12) is filtered out
    const defenseChip = container.querySelector(
      '[data-testid="notable-goal-chip-defense"]',
    ) as HTMLButtonElement | null;
    expect(defenseChip).not.toBeNull();
    act(() => {
      defenseChip?.click();
    });
    expect(container.querySelector('[data-testid="notable-card-31"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="notable-card-12"]')).toBeNull();

    // Reset filters, then switch to Keystones
    const resetBtn = container.querySelector(
      '[data-testid="notable-reset-filters-button"]',
    ) as HTMLButtonElement | null;
    act(() => {
      resetBtn?.click();
    });

    const keystoneTab = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Keystones",
    );
    expect(keystoneTab).toBeDefined();
    act(() => {
      keystoneTab?.click();
    });
    expect(container.querySelector('[data-testid="notable-card-32"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="notable-card-12"]')).toBeNull();

    // Switch to Anoint-Only -> shows Kaom's Blessing + recipe
    const anointTab = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.includes("Anoint-Only"),
    );
    expect(anointTab).toBeDefined();
    act(() => {
      anointTab?.click();
    });
    const anointCard = container.querySelector('[data-testid="anoint-card-99"]');
    expect(anointCard).not.toBeNull();
    expect(anointCard?.textContent).toContain("Kaoms Segen");
    expect(anointCard?.textContent).toContain("Ferocity + Fear + Isolation");
  });
});
