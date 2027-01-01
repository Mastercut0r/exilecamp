import {
  createEmptyBuildPlan,
  GEM_ICON_BASE_URL,
  resolveGemIconUrl,
  setSlotVariantSupports,
} from "@poe2-planner/domain";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { GemIconOrb } from "./GemIconOrb";
import { MacroBoard } from "./MacroBoard";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import { FilledSupportSocket, SkillSocketBar } from "./SkillSocketBar";
import {
  removeSupportFromSlotVariant,
  SupportExplorerWorkbench,
} from "./SupportExplorerWorkbench";
import { SupportVariantComparisonPanel } from "./SupportVariantComparisonPanel";

const NOOP_MACRO_HANDLERS = {
  onAddSkill: () => {},
  onAssignSkill: () => {},
  onChangeSlotFocus: () => {},
  onRemoveSlot: () => {},
  onOptimizeSupports: () => {},
} as const;

describe("SkillSocketBar", () => {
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
    expect(removableTooltipDe).toContain("+30 % zusätzlicher Kälteschaden");
    expect(removableTooltipDe).toContain("+50 % Dauer");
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

  it("renders localized skill core effects, phase labels, and 20% quality bonus in tooltips (#144)", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const rollingSlam = POE2_SKILLS.find((s) => s.id === "RollingSlam")!;

    const deHtml = renderToStaticMarkup(
      <SkillCoreEffectsSection
        skill={lunarAssault}
        locale="de"
        copy={getUiMessages("de").socketBar}
      />,
    );
    expect(deHtml).toContain('data-testid="skill-core-effects"');
    expect(deHtml).toContain("Kernwirkung");
    expect(deHtml).toContain("St. 1–20");
    expect(deHtml).toContain(
      "Wandelt 80% des physischen Schadens in Kälteschaden um",
    );
    expect(deHtml).toContain("240–506% mehr Einfrierungsaufbau");
    expect(deHtml).toContain(
      "240–506% mehr Magnitude von verursachtem Unterkühlen",
    );
    expect(deHtml).toContain('data-testid="skill-quality-effects"');
    expect(deHtml).toContain("Qualitätsbonus (20 %)");
    expect(deHtml).toContain(
      "Verursacht 20% des physischen Schadens als Kälteschaden",
    );

    const enHtml = renderToStaticMarkup(
      <SkillCoreEffectsSection
        skill={lunarAssault}
        locale="en"
        copy={getUiMessages("en").socketBar}
      />,
    );
    expect(enHtml).toContain("Core Effects");
    expect(enHtml).toContain("Lv. 1–20");
    expect(enHtml).toContain("Converts 80% of Physical damage to Cold damage");
    expect(enHtml).toContain("240–506% more Freeze Buildup");
    expect(enHtml).toContain("Quality Bonus (20%)");
    expect(enHtml).toContain("Gains 20% of Physical damage as Cold damage");

    // Multi-phase skill displays phase headers cleanly
    const multiPhaseHtml = renderToStaticMarkup(
      <SkillCoreEffectsSection
        skill={rollingSlam}
        locale="en"
        copy={getUiMessages("en").socketBar}
      />,
    );
    expect(multiPhaseHtml).toContain("First Slam");
    expect(multiPhaseHtml).toContain("Second Slam");
    expect(multiPhaseHtml).toContain("50% more Stun buildup");

    // Truncation keeps tooltips compact while preserving Quality Bonus
    const truncatedHtml = renderToStaticMarkup(
      <SkillCoreEffectsSection
        skill={lunarAssault}
        locale="de"
        copy={getUiMessages("de").socketBar}
        maxLines={2}
      />,
    );
    expect(truncatedHtml).toContain("+1 weitere Effekte");
    expect(truncatedHtml).toContain("Qualitätsbonus (20 %)");
  });

  it("renders a dedicated jump button on support chips when onSelectSupport is provided without affecting the remove X button", () => {
    const lunarAssault = POE2_SKILLS.find((s) => s.id === "LunarAssault")!;
    const rapidAttacks = POE2_SUPPORTS.find(
      (s) => s.id === "RapidAttacksSupport",
    )!;
    const supportsById = new Map(POE2_SUPPORTS.map((s) => [s.id, s]));

    const interactiveHtmlDe = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id]}
        supportsById={supportsById}
        socketCount={5}
        density="comparison"
        locale="de"
        messages={getUiMessages("de")}
        onSelectSupport={() => {}}
        onRemoveSupport={() => {}}
      />,
    );

    expect(interactiveHtmlDe).toContain(
      `data-testid="socket-bar-support-chip-${rapidAttacks.id}"`,
    );
    expect(interactiveHtmlDe).toContain(
      `data-testid="socket-bar-support-jump-${rapidAttacks.id}"`,
    );
    expect(interactiveHtmlDe).toContain(
      'title="Klicken, um zur Support-Karte zu scrollen"',
    );
    expect(interactiveHtmlDe).toContain("Support entfernen");

    const nonInteractiveHtml = renderToStaticMarkup(
      <SkillSocketBar
        skill={lunarAssault}
        skillDisplayName={lunarAssault.name}
        supportIds={[rapidAttacks.id]}
        supportsById={supportsById}
        socketCount={5}
        density="macro"
        locale="en"
        messages={getUiMessages("en")}
      />,
    );

    expect(nonInteractiveHtml).toContain(
      `data-testid="socket-bar-support-chip-${rapidAttacks.id}"`,
    );
    expect(nonInteractiveHtml).not.toContain(
      `data-testid="socket-bar-support-jump-${rapidAttacks.id}"`,
    );
  });
});
