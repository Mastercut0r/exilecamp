import {
  analyzeMacroCombos,
  getSkillRoleMeta,
  resolveLocalizedText,
  SKILL_ROLES,
  type BuildPlan,
  type BuildSkillSlot,
  type ComboLink,
  type MechanicTag,
  type SkillDefinition,
  type SkillRole,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import { BuildSupportOverview } from "./BuildSupportOverview";
import { MacroComboOverview } from "./MacroComboOverview";
import { SkillSlotCard, type SlotComboSummary } from "./SkillSlotCard";
import { TopDownSkillPickerModal } from "./TopDownSkillPickerModal";
import { Button, Callout, SectionPanel, StatusBadge } from "./ui";

interface MacroBoardProps {
  readonly build: BuildPlan;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onCreateDefaultSlots: () => void;
  readonly onAddEmptySlot: (role: SkillRole) => void;
  readonly onAddSlotWithSkill: (role: SkillRole, skillId: string) => void;
  readonly onQuickAddSetupSkill: (skillId: string, skillName: string) => void;
  readonly onAssignSkill: (slotId: string, skillId: string) => void;
  readonly onChangeSlotRole: (slotId: string, role: SkillRole) => void;
  readonly onClearSkillSlot: (slotId: string) => void;
  readonly onRemoveSlot: (slotId: string) => void;
  readonly onOptimizeSupports: (slot: BuildSkillSlot, skillName: string) => void;
}

type PickerTarget =
  | {
      readonly mode: "existingSlot";
      readonly slotId: string;
      readonly role: SkillRole;
      readonly currentSkillId?: string;
    }
  | { readonly mode: "newSlot"; readonly role: SkillRole };

const ROLE_ACCENT_DOT: Record<SkillRole, string> = {
  clear: "bg-accent-brass-bright",
  setup: "bg-accent-frost",
  payoff: "bg-accent-crimson",
  utility: "bg-accent-jade",
  spirit: "bg-accent-lineage",
};

const MAX_SKILL_SUGGESTIONS = 6;
const MAX_SUPPORT_SUGGESTIONS = 5;

export function MacroBoard({
  build,
  skills,
  supports,
  locale,
  messages,
  onCreateDefaultSlots,
  onAddEmptySlot,
  onAddSlotWithSkill,
  onQuickAddSetupSkill,
  onAssignSkill,
  onChangeSlotRole,
  onClearSkillSlot,
  onRemoveSlot,
  onOptimizeSupports,
}: MacroBoardProps) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  useEffect(() => {
    setPickerTarget(null);
  }, [build.id]);

  const skillsById = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skill])),
    [skills],
  );
  const supportsById = useMemo(
    () => new Map(supports.map((support) => [support.id, support])),
    [supports],
  );

  const comboAnalysis = useMemo(
    () =>
      analyzeMacroCombos(
        build,
        { skills, supports },
        {
          maxSkillSuggestions: MAX_SKILL_SUGGESTIONS,
          maxSupportSuggestions: MAX_SUPPORT_SUGGESTIONS,
        },
      ),
    [build, skills, supports],
  );

  const slotComboSummariesById = useMemo(() => {
    const outgoingBySlot = new Map<string, ComboLink[]>();
    const incomingBySlot = new Map<string, ComboLink[]>();
    const missingBySlot = new Map<string, Set<MechanicTag>>();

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

    for (const gap of comboAnalysis.missingMechanics) {
      for (const slotId of gap.consumerSlotIds) {
        const set = missingBySlot.get(slotId);
        if (set) {
          set.add(gap.mechanic);
        } else {
          missingBySlot.set(slotId, new Set([gap.mechanic]));
        }
      }
    }

    const summaries = new Map<string, SlotComboSummary>();
    for (const resolved of comboAnalysis.slots) {
      summaries.set(resolved.slotId, {
        resolved,
        outgoingLinks: outgoingBySlot.get(resolved.slotId) ?? [],
        incomingLinks: incomingBySlot.get(resolved.slotId) ?? [],
        missingMechanics: missingBySlot.get(resolved.slotId) ?? new Set(),
      });
    }
    return summaries;
  }, [comboAnalysis]);

  const assignedCount = build.skillSlots.filter(
    (slot) => slot.skillId !== undefined,
  ).length;
  const totalSlots = build.skillSlots.length;
  const presentRoles = new Set(build.skillSlots.map((slot) => slot.role));
  const hasMissingStandardRoles = SKILL_ROLES.some(
    (role) => !presentRoles.has(role),
  );

  function handleOpenPickerForSlot(slotId: string) {
    const slot = build.skillSlots.find((item) => item.id === slotId);
    if (!slot) return;
    setPickerTarget({
      mode: "existingSlot",
      slotId: slot.id,
      role: slot.role,
      ...(slot.skillId ? { currentSkillId: slot.skillId } : {}),
    });
  }

  function handleSelectSkillFromPicker(skillId: string) {
    if (!pickerTarget) return;
    if (pickerTarget.mode === "existingSlot") {
      onAssignSkill(pickerTarget.slotId, skillId);
    } else {
      onAddSlotWithSkill(pickerTarget.role, skillId);
    }
    setPickerTarget(null);
  }

  return (
    <SectionPanel
      aria-labelledby="macro-board-heading"
      title={
        <span id="macro-board-heading">{messages.macroBoard.sectionTitle}</span>
      }
      subtitle={messages.macroBoard.sectionSubtitle}
      headerMeta={
        <StatusBadge
          variant="meta"
          items={[
            `${assignedCount} / ${totalSlots} ${messages.macroBoard.skillsAssignedLabel}`,
          ]}
        />
      }
      headerAction={
        hasMissingStandardRoles ? (
          <Button variant="secondary" size="sm" onClick={onCreateDefaultSlots}>
            {totalSlots === 0
              ? messages.macroBoard.createDefaultSlotsButton
              : messages.macroBoard.fillMissingRolesButton}
          </Button>
        ) : undefined
      }
      padding="md"
    >
      {/* Helpful 1-click onboarding callout when the board has 0 slots */}
      {totalSlots === 0 && (
        <Callout
          tone="brass"
          title={messages.macroBoard.emptyBoardHeading}
          className="mb-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-ink-secondary">
              {messages.macroBoard.emptyBoardDescription}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={onCreateDefaultSlots}
              className="shrink-0"
            >
              {messages.macroBoard.createDefaultSlotsButton}
            </Button>
          </div>
        </Callout>
      )}

      {/* Live Producer -> Consumer Combo Overview & Gap Hints */}
      <MacroComboOverview
        analysis={comboAnalysis}
        skillsById={skillsById}
        supportsById={supportsById}
        locale={locale}
        messages={messages}
        onQuickAddSetupSkill={onQuickAddSetupSkill}
      />

      {/* Build-Wide Active Supports Overview */}
      <BuildSupportOverview
        build={build}
        skillsById={skillsById}
        supports={supports}
        supportsById={supportsById}
        locale={locale}
        messages={messages}
      />

      {/* Role sections */}
      <div className="mt-5 space-y-4">
        {SKILL_ROLES.map((role) => {
          const roleMeta = getSkillRoleMeta(role);
          const roleLabel =
            resolveLocalizedText(roleMeta.label, locale) ?? role;
          const roleDescription =
            resolveLocalizedText(roleMeta.description, locale) ?? "";
          const roleSlots = build.skillSlots.filter(
            (slot) => slot.role === role,
          );

          return (
            <div
              key={role}
              className="rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/55 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${ROLE_ACCENT_DOT[role]}`}
                    />
                    <h3 className="text-sm font-semibold text-ink-primary sm:text-base">
                      {roleLabel}
                    </h3>
                    <StatusBadge
                      variant="meta"
                      items={[String(roleSlots.length)]}
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
                    {roleDescription}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setPickerTarget({ mode: "newSlot", role })}
                  >
                    {messages.macroBoard.addAndPickSkill}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onAddEmptySlot(role)}
                  >
                    {messages.macroBoard.addEmptySlot}
                  </Button>
                </div>
              </div>

              {roleSlots.length === 0 ? (
                <p className="mt-3 text-sm italic text-ink-muted">
                  {messages.macroBoard.emptyRoleHint}
                </p>
              ) : (
                <div className="mt-3.5 grid gap-4 md:grid-cols-2">
                  {roleSlots.map((slot) => (
                    <SkillSlotCard
                      key={slot.id}
                      slot={slot}
                      skill={
                        slot.skillId ? skillsById.get(slot.skillId) : undefined
                      }
                      skillsById={skillsById}
                      supportsById={supportsById}
                      comboSummary={slotComboSummariesById.get(slot.id)}
                      locale={locale}
                      messages={messages}
                      onPickSkill={handleOpenPickerForSlot}
                      onChangeRole={onChangeSlotRole}
                      onClearSkill={onClearSkillSlot}
                      onRemoveSlot={onRemoveSlot}
                      onOptimizeSupports={onOptimizeSupports}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Top-Down Skill Picker Modal */}
      {pickerTarget !== null && (
        <TopDownSkillPickerModal
          role={pickerTarget.role}
          currentSkillId={
            pickerTarget.mode === "existingSlot"
              ? pickerTarget.currentSkillId
              : undefined
          }
          focusTags={build.focusTags}
          skills={skills}
          locale={locale}
          messages={messages}
          onSelectSkill={handleSelectSkillFromPicker}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </SectionPanel>
  );
}
