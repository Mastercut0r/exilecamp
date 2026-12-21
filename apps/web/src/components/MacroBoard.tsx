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
  clear: "bg-amber-400",
  setup: "bg-sky-400",
  payoff: "bg-rose-400",
  utility: "bg-emerald-400",
  spirit: "bg-cyan-400",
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
    <section
      aria-labelledby="macro-board-heading"
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/20 sm:p-6"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="macro-board-heading"
              className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl"
            >
              {messages.macroBoard.sectionTitle}
            </h2>
            <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-mono text-slate-300">
              {assignedCount} / {totalSlots}{" "}
              {messages.macroBoard.skillsAssignedLabel}
            </span>
          </div>
          <p className="text-sm text-slate-400">
            {messages.macroBoard.sectionSubtitle}
          </p>
        </div>

        {hasMissingStandardRoles && (
          <button
            type="button"
            onClick={onCreateDefaultSlots}
            className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/25"
          >
            {totalSlots === 0
              ? messages.macroBoard.createDefaultSlotsButton
              : messages.macroBoard.fillMissingRolesButton}
          </button>
        )}
      </div>

      {/* Helpful 1-click onboarding callout when the board has 0 slots */}
      {totalSlots === 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3.5">
          <div>
            <p className="text-sm font-semibold text-amber-200">
              {messages.macroBoard.emptyBoardHeading}
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              {messages.macroBoard.emptyBoardDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateDefaultSlots}
            className="shrink-0 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            {messages.macroBoard.createDefaultSlotsButton}
          </button>
        </div>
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
      <div className="mt-6 space-y-5">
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
              className="rounded-xl border border-slate-800/90 bg-slate-950/45 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full ${ROLE_ACCENT_DOT[role]}`}
                    />
                    <h3 className="text-sm font-semibold text-slate-100">
                      {roleLabel}
                    </h3>
                    <span className="rounded-md border border-slate-800 bg-slate-900 px-1.5 py-0.2 text-[11px] font-mono text-slate-400">
                      {roleSlots.length}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {roleDescription}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPickerTarget({ mode: "newSlot", role })}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/20"
                  >
                    {messages.macroBoard.addAndPickSkill}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddEmptySlot(role)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
                  >
                    {messages.macroBoard.addEmptySlot}
                  </button>
                </div>
              </div>

              {roleSlots.length === 0 ? (
                <p className="mt-3 text-xs italic text-slate-500">
                  {messages.macroBoard.emptyRoleHint}
                </p>
              ) : (
                <div className="mt-3.5 grid gap-3 md:grid-cols-2">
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
    </section>
  );
}
