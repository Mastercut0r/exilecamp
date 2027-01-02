import {
  getDisplayName,
  getSkillFocusLabel,
  resolveLocalizedText,
  resolveSkillFocus,
  type ComboDependencySeverity,
  type ComboMechanicSource,
  type ComboPassiveLink,
  type LocalizedText,
  type MechanicTag,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SkillFocus,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { GemIconBadge } from "./GemIconOrb";

export const FOCUS_ACCENT_DOT: Record<SkillFocus, string> = {
  clear: "bg-accent-brass-bright",
  setup: "bg-accent-frost",
  payoff: "bg-accent-crimson",
  utility: "bg-accent-jade",
};

export interface FlowParticipant {
  readonly slotId: string;
  readonly skill: SkillDefinition | undefined;
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly supportNames: readonly string[];
  readonly isSelfLoop: boolean;
  readonly usageSummary?: LocalizedText;
  readonly severity?: ComboDependencySeverity;
}

export function resolveSkillName(
  skillId: string,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string {
  const skill = skillsById.get(skillId);
  if (!skill) return skillId;
  return resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
}

export function resolveSupportName(
  supportId: string,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): string {
  const support = supportsById.get(supportId);
  if (!support) return supportId;
  return resolveLocalizedText(support.localizedName, locale) ?? support.name;
}

export function getSupportSourceNames(
  sources: readonly ComboMechanicSource[],
  supportsById: ReadonlyMap<string, SupportDefinition>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): readonly string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const source of sources) {
    let name: string | undefined;
    if (source.kind === "support") {
      name = resolveSupportName(source.supportId, supportsById, locale);
    } else if (source.kind === "socketedSkill") {
      name = resolveSkillName(source.skillId, skillsById, locale);
    }
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

export function resolveSlotDisplay(
  slotId: string,
  resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): {
  readonly skill: SkillDefinition | undefined;
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly fullLabel: string;
} {
  const slot = resolvedSlotsById.get(slotId);
  if (!slot) {
    return {
      skill: undefined,
      skillName: slotId,
      focus: "clear",
      focusLabel: getSkillFocusLabel("clear", locale),
      fullLabel: slotId,
    };
  }
  const skill = skillsById.get(slot.skillId);
  const skillName = resolveSkillName(slot.skillId, skillsById, locale);
  const focus = resolveSkillFocus(slot.role, skill);
  const focusLabel = getSkillFocusLabel(focus, locale);
  return {
    skill,
    skillName,
    focus,
    focusLabel,
    fullLabel: `${skillName} (${focusLabel})`,
  };
}

/** An allocated passive as the source. Flat, because there is nothing to click. */
export function FlowPassiveNode({
  link: { mechanic, passive },
  locale,
  messages,
}: {
  readonly link: ComboPassiveLink;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}) {
  const copy = messages.profile.overview;
  return (
    <div
      data-testid={`combo-flow-passive-${mechanic}-${passive.id}`}
      className="space-y-1 py-1 md:pr-3"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="text-sm font-semibold text-ink-primary">
          {getDisplayName(passive, locale)}
        </span>
        <span className="text-[11px] text-ink-muted">
          {passive.planned ? copy.ascendancySource : copy.treeSource}
        </span>
      </p>
      <p className="text-xs leading-snug text-ink-secondary">{copy.trigger[passive.trigger]}</p>
    </div>
  );
}

export interface FlowSkillNodeProps {
  readonly role: "producer" | "consumer";
  readonly mechanic: MechanicTag;
  readonly participant: FlowParticipant;
  readonly isPureSelfLoop: boolean;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onOpenSupportLabForSlot: (slotId: string) => void;
}

export function FlowSkillNode({
  role,
  mechanic,
  participant,
  isPureSelfLoop,
  locale,
  messages,
  onOpenSupportLabForSlot,
}: FlowSkillNodeProps) {
  const copy = messages.comboOverview;
  const usageText = participant.usageSummary
    ? (resolveLocalizedText(participant.usageSummary, locale) ??
      participant.usageSummary.en)
    : undefined;

  const hasExtraRows =
    participant.supportNames.length > 0 || (role === "consumer" && Boolean(usageText));

  return (
    <button
      type="button"
      data-testid={`combo-flow-${role}-${mechanic}-${participant.slotId}`}
      onClick={() => onOpenSupportLabForSlot(participant.slotId)}
      title={`${copy.openSupportLabAction}: ${participant.skillName} (${participant.focusLabel})`}
      aria-label={`${copy.openSupportLabAction}: ${participant.skillName} (${participant.focusLabel})`}
      className={`ui-flow-node group flex w-full ${hasExtraRows ? "items-start" : "items-center"} gap-3 px-3 py-2.5 text-left`}
    >
      <GemIconBadge
        gem={participant.skill}
        name={participant.skillName}
        size="sm"
        kind="skill"
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-sm font-semibold text-ink-primary transition-colors group-hover:text-[#f7f0e2]">
              {participant.skillName}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[participant.focus]}`}
              />
              <span>{participant.focusLabel}</span>
            </span>
            {role === "consumer" && !isPureSelfLoop && participant.isSelfLoop && (
              <span className="font-mono text-[11px] text-accent-jade">
                ↻ {copy.selfComboBadge}
              </span>
            )}
          </div>

          <span
            aria-hidden="true"
            className="shrink-0 font-mono text-xs text-ink-muted transition-colors group-hover:text-accent-brass-bright"
          >
            →
          </span>
        </div>

        {participant.supportNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {participant.supportNames.map((supportName) => (
              <span
                key={`${participant.slotId}-${supportName}`}
                className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-[11px] font-medium text-[#8be0ac]"
              >
                + {supportName}
              </span>
            ))}
          </div>
        )}

        {role === "consumer" && usageText && (
          <p
            data-testid={`combo-flow-consumer-summary-${mechanic}-${participant.slotId}`}
            className="text-xs leading-snug text-ink-secondary"
          >
            {usageText}
          </p>
        )}
      </div>
    </button>
  );
}
