import {
  analyzeMacroCombos,
  createProfilePlausibilityCatalogIndex,
  type ProfilePlausibilityCatalogIndex,
  calculateBuildSpiritSummary,
  getBuildSlotBoardCategory,
  getSkillBoardCategoryMeta,
  hasDamageSkill,
  resolveLocalizedText,
  SKILL_BOARD_CATEGORIES,
  type BuildPlan,
  type BuildProfileUpdate,
  type BuildSkillSlot,
  type ComboLink,
  type ComboPassiveLink,
  type MacroComboAnalysis,
  type MechanicTag,
  type PlannedPassiveBonuses,
  type SkillArchetypeId,
  type SkillBoardCategory,
  type SkillDefinition,
  type SkillFocus,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import { BoardAssessment } from "./BoardAssessment";
import { BuildSupportOverview } from "./BuildSupportOverview";
import { SkillSlotCard, type SlotComboSummary } from "./SkillSlotCard";
import { TopDownSkillPickerModal } from "./TopDownSkillPickerModal";
import { Button, Callout, SectionPanel, StatusBadge, SurfaceCard } from "./ui";

interface MacroBoardProps {
  readonly onUpdateProfile?: (patch: BuildProfileUpdate) => void;
  readonly onGoToProfile?: () => void;
  readonly onGoToAscendancies?: () => void;
  readonly catalog?: ProfilePlausibilityCatalogIndex;
  readonly build: BuildPlan;
  /** Damage bonuses of the tree plan. Absent without any. */
  readonly plannedPassives?: PlannedPassiveBonuses | undefined;
  /** Skills that the planned ascendancy nodes grant. Absent while unknown. */
  readonly grantedSkillIds?: ReadonlySet<string> | undefined;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly comboAnalysis?: MacroComboAnalysis;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onAddSkill: (skillId: string) => void;
  readonly onAssignSkill: (slotId: string, skillId: string) => void;
  readonly onChangeSlotFocus: (slotId: string, focus: SkillFocus) => void;
  readonly onRemoveSlot: (slotId: string) => void;
  readonly onOptimizeSupports: (slot: BuildSkillSlot, skillName: string) => void;
}

type PickerTarget =
  | {
      readonly mode: "existingSlot";
      readonly slotId: string;
      readonly currentSkillId?: string;
      readonly initialArchetypeId?: SkillArchetypeId | null;
    }
  | {
      readonly mode: "newSkill";
      readonly initialArchetypeId?: SkillArchetypeId | null;
    };

const CATEGORY_ACCENT_DOT: Record<SkillBoardCategory, string> = {
  active: "bg-accent-brass-bright",
  spirit: "bg-accent-frost",
};

export function MacroBoard({
  build,
  plannedPassives,
  grantedSkillIds,
  onUpdateProfile,
  onGoToProfile,
  onGoToAscendancies,
  catalog: suppliedCatalog,
  skills,
  supports,
  comboAnalysis: externalComboAnalysis,
  locale,
  messages,
  onAddSkill,
  onAssignSkill,
  onChangeSlotFocus,
  onRemoveSlot,
  onOptimizeSupports,
}: MacroBoardProps) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  useEffect(() => {
    setPickerTarget(null);
  }, [build.id]);

  const catalog = useMemo(
    () =>
      suppliedCatalog ?? createProfilePlausibilityCatalogIndex({ skills, supports }),
    [suppliedCatalog, skills, supports],
  );
  const { skillsById, supportsById } = catalog;

  const fallbackComboAnalysis = useMemo(
    () =>
      externalComboAnalysis ??
      analyzeMacroCombos(
        build,
        { skills, supports, passives: catalog.passives },
        {
          maxSkillSuggestions: 0,
          maxSupportSuggestions: 0,
        },
      ),
    [externalComboAnalysis, build, skills, supports, catalog],
  );
  const comboAnalysis = externalComboAnalysis ?? fallbackComboAnalysis;

  const canCompareAscendancies = useMemo(
    () => !build.meta.ascendancyName && hasDamageSkill(build, { skills, supports }),
    [build, skills, supports],
  );

  const spiritSummary = useMemo(
    () => calculateBuildSpiritSummary(build, skillsById),
    [build, skillsById],
  );

  const slotsByCategory = useMemo(() => {
    const active: BuildSkillSlot[] = [];
    const spirit: BuildSkillSlot[] = [];

    for (const slot of build.skillSlots) {
      const category = getBuildSlotBoardCategory(slot, skillsById);
      if (category === "spirit") {
        spirit.push(slot);
      } else {
        active.push(slot);
      }
    }

    return { active, spirit } as const;
  }, [build.skillSlots, skillsById]);

  const existingSkillIds = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of build.skillSlots) {
      if (slot.skillId) {
        ids.add(slot.skillId);
      }
    }
    return ids;
  }, [build.skillSlots]);

  const slotComboSummariesById = useMemo(() => {
    const outgoingBySlot = new Map<string, ComboLink[]>();
    const incomingBySlot = new Map<string, ComboLink[]>();
    const missingBySlot = new Map<string, Set<MechanicTag>>();
    const passiveLinksBySlot = new Map<string, ComboPassiveLink[]>();

    for (const link of comboAnalysis.links) {
      const outgoing = outgoingBySlot.get(link.producerSlotId);
      if (outgoing) {
        outgoing.push(link);
      } else {
        outgoingBySlot.set(link.producerSlotId, [link]);
      }

      const incoming = incomingBySlot.get(link.consumerSlotId);
      if (incoming) {
        incoming.push(link);
      } else {
        incomingBySlot.set(link.consumerSlotId, [link]);
      }
    }

    for (const gap of comboAnalysis.gaps) {
      for (const slotId of gap.consumerSlotIds) {
        missingBySlot.set(
          slotId,
          new Set([...(missingBySlot.get(slotId) ?? []), ...gap.mechanics]),
        );
      }
    }

    for (const link of comboAnalysis.passiveLinks) {
      for (const { slotId } of link.consumers) {
        passiveLinksBySlot.set(slotId, [...(passiveLinksBySlot.get(slotId) ?? []), link]);
      }
    }

    const summaries = new Map<string, SlotComboSummary>();
    for (const resolved of comboAnalysis.slots) {
      summaries.set(resolved.slotId, {
        resolved,
        outgoingLinks: outgoingBySlot.get(resolved.slotId) ?? [],
        incomingLinks: incomingBySlot.get(resolved.slotId) ?? [],
        passiveLinks: passiveLinksBySlot.get(resolved.slotId) ?? [],
        missingMechanics: missingBySlot.get(resolved.slotId) ?? new Set(),
      });
    }
    return summaries;
  }, [comboAnalysis]);

  const assignedActiveCount = slotsByCategory.active.filter(
    (slot) => slot.skillId !== undefined,
  ).length;
  const assignedSpiritCount = slotsByCategory.spirit.filter(
    (slot) => slot.skillId !== undefined,
  ).length;
  const assignedCount = assignedActiveCount + assignedSpiritCount;

  function handleOpenPickerForSlot(slotId: string) {
    const slot = build.skillSlots.find((item) => item.id === slotId);
    if (!slot) return;
    const category = getBuildSlotBoardCategory(slot, skillsById);
    setPickerTarget({
      mode: "existingSlot",
      slotId: slot.id,
      ...(slot.skillId ? { currentSkillId: slot.skillId } : {}),
      ...(!slot.skillId && category === "spirit"
        ? { initialArchetypeId: "spiritBuffs" as const }
        : {}),
    });
  }

  function handleSelectSkillFromPicker(skillId: string) {
    if (!pickerTarget) return;
    if (pickerTarget.mode === "existingSlot") {
      onAssignSkill(pickerTarget.slotId, skillId);
    } else {
      onAddSkill(skillId);
    }
    setPickerTarget(null);
  }

  const copy = messages.macroBoard;

  return (
    <div className="space-y-5">
      <SectionPanel
        aria-labelledby="macro-board-heading"
        title={<span id="macro-board-heading">{copy.sectionTitle}</span>}
        subtitle={copy.sectionSubtitle}
        headerMeta={
          <StatusBadge
            variant="meta"
            items={[
              `${assignedCount} ${
                assignedCount === 1
                  ? copy.skillsCountSingular
                  : copy.skillsCountPlural
              }`,
              assignedActiveCount > 0
                ? `${assignedActiveCount} ${copy.activeCountSuffix}`
                : null,
              assignedSpiritCount > 0
                ? `${assignedSpiritCount} ${copy.spiritCountSuffix}`
                : null,
            ]}
          />
        }
        headerAction={
          <Button
            variant="primary"
            size="sm"
            data-testid="macro-add-skill-button"
            onClick={() => setPickerTarget({ mode: "newSkill" })}
          >
            {copy.addSkillButton}
          </Button>
        }
        padding="md"
      >
        <BoardAssessment
          onUpdateProfile={onUpdateProfile}
          onGoToProfile={onGoToProfile}
          onPickSkill={() => setPickerTarget({ mode: "newSkill" })}
          key={build.id}
          build={build}
          catalog={catalog}
          locale={locale}
          messages={messages}
        />
        {canCompareAscendancies && (
          <Callout tone="frost" dataTestId="macro-ascendancy-hint" className="mb-5">
            <p>{copy.ascendancyHint}</p>
            <Button size="sm" className="mt-2" onClick={onGoToAscendancies}>
              {copy.ascendancyHintAction}
            </Button>
          </Callout>
        )}
        {/* Two Automatic PoE 2 Board Sections: Active Skills & Spirit / Persistent Buffs */}
        <div className="space-y-5">
        {SKILL_BOARD_CATEGORIES.map((category) => {
          const categoryMeta = getSkillBoardCategoryMeta(category);
          const categoryLabel =
            resolveLocalizedText(categoryMeta.label, locale) ?? category;
          const categoryDescription =
            resolveLocalizedText(categoryMeta.description, locale) ?? "";
          const categorySlots = slotsByCategory[category];
          const isSpiritSection = category === "spirit";

          return (
            <section
              key={category}
              data-testid={`macro-section-${category}`}
              aria-labelledby={`macro-section-heading-${category}`}
              className="rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/55 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${CATEGORY_ACCENT_DOT[category]}`}
                      />
                      <h3
                        id={`macro-section-heading-${category}`}
                        className="text-sm font-semibold text-ink-primary sm:text-base"
                      >
                        {categoryLabel}
                      </h3>
                    </div>

                    <StatusBadge
                      variant="meta"
                      items={[String(categorySlots.length)]}
                    />

                    {isSpiritSection &&
                      (spiritSummary.totalReservedSpirit > 0 ? (
                        <StatusBadge
                          variant="spirit"
                          dataTestId="macro-spirit-budget-badge"
                        >
                          {spiritSummary.totalReservedSpirit}{" "}
                          {copy.spiritReservedSuffix}
                        </StatusBadge>
                      ) : (
                        <StatusBadge
                          variant="meta"
                          dataTestId="macro-spirit-budget-badge"
                          items={[`0 ${copy.spiritReservedSuffix}`]}
                        />
                      ))}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
                    {categoryDescription}
                  </p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  data-testid={
                    isSpiritSection
                      ? "macro-add-spirit-skill-button"
                      : "macro-section-add-active-button"
                  }
                  onClick={() =>
                    setPickerTarget({
                      mode: "newSkill",
                      ...(isSpiritSection
                        ? { initialArchetypeId: "spiritBuffs" as const }
                        : {}),
                    })
                  }
                >
                  {isSpiritSection
                    ? copy.addSpiritSkillButton
                    : copy.addSkillButton}
                </Button>
              </div>

              {categorySlots.length === 0 ? (
                <SurfaceCard
                  variant="empty"
                  padding="md"
                  className="mt-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-ink-primary">
                      {isSpiritSection
                        ? copy.emptySpiritTitle
                        : copy.emptyActiveTitle}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {isSpiritSection
                        ? copy.emptySpiritDescription
                        : copy.emptyActiveDescription}
                    </p>
                  </div>
                  <Button
                    variant={isSpiritSection ? "secondary" : "primary"}
                    size="sm"
                    onClick={() =>
                      setPickerTarget({
                        mode: "newSkill",
                        ...(isSpiritSection
                          ? { initialArchetypeId: "spiritBuffs" as const }
                          : {}),
                      })
                    }
                    className="shrink-0"
                  >
                    {isSpiritSection
                      ? copy.addSpiritSkillButton
                      : copy.addSkillButton}
                  </Button>
                </SurfaceCard>
              ) : (
                <div className="mt-3.5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {categorySlots.map((slot) => (
                    <SkillSlotCard
                      key={slot.id}
                      build={build}
                      plannedPassives={plannedPassives}
                      slot={slot}
                      grantedSkillIds={grantedSkillIds}
                      skill={
                        slot.skillId ? skillsById.get(slot.skillId) : undefined
                      }
                      skillsById={skillsById}
                      supportsById={supportsById}
                      comboSummary={slotComboSummariesById.get(slot.id)}
                      locale={locale}
                      messages={messages}
                      onGoToAscendancies={onGoToAscendancies}
                      onPickSkill={handleOpenPickerForSlot}
                      onChangeFocus={onChangeSlotFocus}
                      onRemoveSlot={onRemoveSlot}
                      onOptimizeSupports={onOptimizeSupports}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
        </div>
      </SectionPanel>

      {/* Build-Wide Active Supports Overview (sibling panel on canvas — no nested SectionPanel) */}
      <BuildSupportOverview
        build={build}
        skillsById={skillsById}
        supports={supports}
        supportsById={supportsById}
        locale={locale}
        messages={messages}
      />

      {/* Direct, Role-Free Top-Down Skill Picker Modal */}
      {pickerTarget !== null && (
        <TopDownSkillPickerModal
          mode={pickerTarget.mode === "existingSlot" ? "replace" : "add"}
          initialArchetypeId={pickerTarget.initialArchetypeId ?? null}
          currentSkillId={
            pickerTarget.mode === "existingSlot"
              ? pickerTarget.currentSkillId
              : undefined
          }
          existingSkillIds={existingSkillIds}
          focusTags={build.focusTags}
          skills={skills}
          locale={locale}
          messages={messages}
          onSelectSkill={handleSelectSkillFromPicker}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}
