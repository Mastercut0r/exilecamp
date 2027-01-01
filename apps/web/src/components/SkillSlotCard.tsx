import {
  evaluateSupportVariant,
  getActiveSupportVariant,
  getDisplayName,
  getKeySkillTags,
  getSkillFocusLabel,
  getVariantSocketedSkillIds,
  normalizeVariantToRadarProfile,
  resolveLocalizedText,
  resolveSkillFocus,
  resolveSlotSocketLimit,
  SKILL_FOCUSES,
  type BuildPlan,
  type BuildSkillSlot,
  type ComboLink,
  type ComboMechanicSource,
  type ComboPassiveLink,
  type MechanicTag,
  type PlannedPassiveBonuses,
  type RadarAxisKey,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SkillFocus,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { SKILL_LEVEL_INDEX } from "../skill-level-index";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { SkillSocketBar } from "./SkillSocketBar";
import { VariantRadarChart } from "./VariantRadarChart";
import {
  Button,
  Callout,
  Select,
  StatusBadge,
  SurfaceCard,
  type InfoTriggerTone,
} from "./ui";

export interface SlotComboSummary {
  readonly resolved: ResolvedBuildSlotMechanics;
  readonly outgoingLinks: readonly ComboLink[];
  readonly incomingLinks: readonly ComboLink[];
  /** Needs of the slot that an allocated passive covers. */
  readonly passiveLinks: readonly ComboPassiveLink[];
  readonly missingMechanics: ReadonlySet<MechanicTag>;
}

interface SkillSlotCardProps {
  readonly build: BuildPlan;
  /** Damage bonuses of the tree plan. Absent without any. */
  readonly plannedPassives?: PlannedPassiveBonuses | undefined;
  readonly slot: BuildSkillSlot;
  /** Skills that the planned ascendancy nodes grant. Absent while unknown. */
  readonly grantedSkillIds?: ReadonlySet<string> | undefined;
  readonly skill: SkillDefinition | undefined;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly comboSummary?: SlotComboSummary;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly defaultRadarExpanded?: boolean;
  readonly onGoToAscendancies?: (() => void) | undefined;
  readonly onPickSkill: (slotId: string) => void;
  readonly onChangeFocus: (slotId: string, focus: SkillFocus) => void;
  readonly onRemoveSlot: (slotId: string) => void;
  readonly onOptimizeSupports: (slot: BuildSkillSlot, skillName: string) => void;
}

const FOCUS_ACCENT_DOT: Record<SkillFocus, string> = {
  clear: "bg-accent-brass-bright",
  setup: "bg-accent-frost",
  payoff: "bg-accent-crimson",
  utility: "bg-accent-jade",
};

function getTagInfoTone(tag: string): InfoTriggerTone {
  switch (tag) {
    case "fire":
      return "crimson";
    case "cold":
      return "frost";
    case "lightning":
      return "brass";
    case "shapeshift":
    case "bear":
    case "wolf":
    case "wyvern":
      return "jade";
    default:
      return "neutral";
  }
}

function formatTagLabel(tag: string): string {
  if (tag.length === 0) return tag;
  return tag.charAt(0).toUpperCase() + tag.slice(1);
}

function resolveSkillDisplayName(
  skillId: string,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string {
  const skill = skillsById.get(skillId);
  if (!skill) return skillId;
  return resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
}

function resolveSupportSourceNames(
  sources: readonly ComboMechanicSource[],
  supportsById: ReadonlyMap<string, SupportDefinition>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): readonly string[] {
  const names: string[] = [];
  for (const source of sources) {
    if (source.kind === "support") {
      const support = supportsById.get(source.supportId);
      names.push(
        support
          ? (resolveLocalizedText(support.localizedName, locale) ??
              support.name)
          : source.supportId,
      );
    } else if (source.kind === "socketedSkill") {
      names.push(resolveSkillDisplayName(source.skillId, skillsById, locale));
    }
  }
  return names;
}

function uniqueStrings(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function SkillSlotCard({
  build,
  plannedPassives,
  slot,
  grantedSkillIds,
  skill,
  skillsById,
  supportsById,
  comboSummary,
  locale,
  messages,
  defaultRadarExpanded = false,
  onGoToAscendancies,
  onPickSkill,
  onChangeFocus,
  onRemoveSlot,
  onOptimizeSupports,
}: SkillSlotCardProps) {
  const effectiveFocus = resolveSkillFocus(slot.role, skill);
  const activeVariant = getActiveSupportVariant(slot);
  const [isRadarExpanded, setIsRadarExpanded] = useState(defaultRadarExpanded);
  const [focusedRadarAxis, setFocusedRadarAxis] = useState<RadarAxisKey | null>(
    null,
  );

  const activeRadarProfile = useMemo(() => {
    if (!slot.skillId) return null;
    const variantForRadar = activeVariant ?? {
      id: `${slot.id}-baseline`,
      name: messages.supportExplorer.defaultVariantName,
      supportIds: [],
    };
    const evaluation = evaluateSupportVariant(variantForRadar, supportsById, {
      ...(skill ? { skill } : {}),
      skillLevels: SKILL_LEVEL_INDEX,
      buildContext: {
        plan: build,
        currentSlotId: slot.id,
        skillsById,
        passives: plannedPassives,
      },
    });
    return normalizeVariantToRadarProfile(evaluation);
  }, [
    slot.skillId,
    slot.id,
    activeVariant,
    supportsById,
    skillsById,
    build,
    plannedPassives,
    skill,
    messages.supportExplorer.defaultVariantName,
  ]);

  const highlightedSupportIds = useMemo(() => {
    if (!isRadarExpanded || !focusedRadarAxis || !activeRadarProfile) {
      return undefined;
    }
    return new Set(
      activeRadarProfile.byKey[focusedRadarAxis].contributorSupportIds,
    );
  }, [isRadarExpanded, focusedRadarAxis, activeRadarProfile]);

  // Legacy empty placeholder slot (from older saved JSON builds): cleanly fillable or removable
  if (!slot.skillId) {
    return (
      <SurfaceCard
        as="article"
        variant="empty"
        padding="md"
        data-testid={`skill-slot-empty-${slot.id}`}
        className="flex flex-col justify-between gap-4 transition-colors hover:border-border-brass"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <StatusBadge
              variant="meta"
              items={[messages.macroBoard.emptySlotLabel]}
            />
            <div className="mt-2 flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[effectiveFocus]}`}
              />
              <Select
                size="sm"
                aria-label={messages.macroBoard.focusSelectAria}
                data-testid={`skill-focus-select-${slot.id}`}
                value={effectiveFocus}
                onChange={(event) =>
                  onChangeFocus(slot.id, event.target.value as SkillFocus)
                }
              >
                {SKILL_FOCUSES.map((focus) => (
                  <option key={focus} value={focus}>
                    {getSkillFocusLabel(focus, locale)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemoveSlot(slot.id)}
            aria-label={messages.macroBoard.removeSlotAria}
            title={messages.macroBoard.removeSlotButton}
            className="!px-2 text-ink-muted hover:text-accent-crimson"
          >
            ✕
          </Button>
        </div>

        <Button
          variant="secondary"
          size="md"
          fullWidth
          onClick={() => onPickSkill(slot.id)}
        >
          {messages.macroBoard.chooseSkillButton}
        </Button>
      </SurfaceCard>
    );
  }

  const resolvedSkillName = skill
    ? (resolveLocalizedText(skill.localizedName, locale) ?? skill.name)
    : slot.skillId;
  const keyTags = skill ? getKeySkillTags(skill, 4) : [];
  const remainingTagCount = skill
    ? Math.max(0, skill.tags.length - keyTags.length)
    : 0;

  // Without the tree, the planner trusts that the node is still planned.
  const isGranted = grantedSkillIds?.has(slot.skillId) ?? slot.grantedByAscendancy;

  const activeSupportIds = activeVariant?.supportIds ?? [];
  const activeSocketedSkillIds = getVariantSocketedSkillIds(activeVariant);
  const totalOccupiedSockets =
    activeSupportIds.length + activeSocketedSkillIds.length;
  const hasActiveSupports = activeSupportIds.length > 0;
  const showRadarControl =
    activeRadarProfile !== null && (hasActiveSupports || defaultRadarExpanded);

  const producesEntries = comboSummary?.resolved.produces ?? [];
  const consumesEntries = comboSummary?.resolved.consumes ?? [];
  const hasComboMechanics =
    producesEntries.length > 0 || consumesEntries.length > 0;
  const comboCopy = messages.comboOverview;

  return (
    <SurfaceCard
      as="article"
      variant="default"
      padding="md"
      id={`board-slot-${slot.id}`}
      tabIndex={-1}
      data-testid={`skill-slot-card-${slot.id}`}
      data-skill-id={slot.skillId}
      data-skill-focus={effectiveFocus}
      className="focus:outline-2 focus:outline-offset-2 focus:outline-accent-brass-bright flex flex-col justify-between gap-3.5 transition-colors hover:border-border-brass-dim"
    >
      <div className="space-y-3">
        {/* Card header: Skill identity + individual Spirit cost + 1-click Focus selector */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h4 className="min-w-0 text-base font-semibold leading-snug text-ink-primary">
              {resolvedSkillName}
            </h4>
            {skill?.spiritReservation !== undefined &&
              skill.spiritReservation > 0 && (
                <StatusBadge
                  variant="spirit"
                  dataTestId={`skill-spirit-cost-${slot.id}`}
                  className="shrink-0 pt-0.5"
                >
                  {skill.spiritReservation} {messages.macroBoard.spiritUnit}
                </StatusBadge>
              )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {skill ? (
              <StatusBadge variant="meta" items={[skill.gemType]} />
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[effectiveFocus]}`}
              />
              <span className="text-[11px] font-medium text-ink-muted">
                {messages.macroBoard.focusLabel}
              </span>
              <Select
                size="sm"
                aria-label={messages.macroBoard.focusSelectAria}
                data-testid={`skill-focus-select-${slot.id}`}
                value={effectiveFocus}
                onChange={(event) =>
                  onChangeFocus(slot.id, event.target.value as SkillFocus)
                }
              >
                {SKILL_FOCUSES.map((focus) => (
                  <option key={focus} value={focus}>
                    {getSkillFocusLabel(focus, locale)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {isGranted ? (
          <StatusBadge variant="highlight" dataTestId={`skill-granted-${slot.id}`}>
            {messages.macroBoard.grantedByAscendancy}
          </StatusBadge>
        ) : (
          slot.grantedByAscendancy && (
            <Callout tone="crimson" dataTestId={`skill-ungranted-${slot.id}`}>
              <p>{messages.macroBoard.ungrantedSkill}</p>
              <Button size="sm" className="mt-2" onClick={onGoToAscendancies}>
                {messages.macroBoard.ungrantedSkillAction}
              </Button>
            </Callout>
          )
        )}

        {/* Unknown skill warning (e.g., from an outdated JSON import) */}
        {!skill && (
          <Callout tone="crimson">
            {messages.macroBoard.unknownSkillWarning}
          </Callout>
        )}

        {/* Most important tags */}
        {keyTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {keyTags.map((tag) => (
              <IngameKeywordBadge
                key={tag}
                tag={tag}
                tone={getTagInfoTone(tag)}
                locale={locale}
                messages={messages}
              >
                {formatTagLabel(tag)}
              </IngameKeywordBadge>
            ))}
            {remainingTagCount > 0 && (
              <StatusBadge variant="meta" items={[`+${remainingTagCount}`]} />
            )}
          </div>
        )}

        {/* Combo mechanics & link badges */}
        {hasComboMechanics && (
          <div className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset/75 px-3 py-2">
            <div className="font-display text-[10px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
              {comboCopy.slotMechanicsHeading}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {producesEntries.map((entry) => {
                const mechanicLabel = getMechanicLabel(entry.mechanic, locale);
                const matchingLinks = (comboSummary?.outgoingLinks ?? []).filter(
                  (link) => link.mechanic === entry.mechanic,
                );
                const isLinked = matchingLinks.length > 0;
                const targets = uniqueStrings(
                  matchingLinks.map((link) =>
                    link.isSelfLink
                      ? comboCopy.slotSelfTarget
                      : resolveSkillDisplayName(
                          link.consumerSkillId,
                          skillsById,
                          locale,
                        ),
                  ),
                );
                const supportSources = resolveSupportSourceNames(
                  entry.sources,
                  supportsById,
                  skillsById,
                  locale,
                );

                return (
                  <IngameKeywordBadge
                    key={`produces-${entry.mechanic}`}
                    mechanic={entry.mechanic}
                    tone={isLinked ? "jade" : "neutral"}
                    locale={locale}
                    messages={messages}
                    extraContent={
                      supportSources.length > 0 ? (
                        <span>
                          {comboCopy.viaSupportPrefix}{" "}
                          <strong className="text-[#9bd0f0]">
                            {supportSources.join(", ")}
                          </strong>
                        </span>
                      ) : undefined
                    }
                    className="flex-wrap gap-1"
                  >
                    <span className="opacity-80">
                      {comboCopy.slotProducesPrefix}:
                    </span>{" "}
                    <span>{mechanicLabel}</span>
                    {isLinked && (
                      <span className="ml-1 text-accent-jade">
                        → {targets.join(", ")}
                      </span>
                    )}
                    {supportSources.length > 0 && (
                      <span className="ml-1 text-[#9bd0f0]">
                        +{comboCopy.slotViaSupportSuffix}
                      </span>
                    )}
                  </IngameKeywordBadge>
                );
              })}

              {consumesEntries.map((entry) => {
                const mechanicLabel = getMechanicLabel(entry.mechanic, locale);
                const isMissing =
                  comboSummary?.missingMechanics.has(entry.mechanic) ?? false;
                const matchingLinks = (comboSummary?.incomingLinks ?? []).filter(
                  (link) => link.mechanic === entry.mechanic,
                );
                const producers = uniqueStrings([
                  ...matchingLinks.map((link) =>
                    link.isSelfLink
                      ? comboCopy.slotSelfTarget
                      : resolveSkillDisplayName(
                          link.producerSkillId,
                          skillsById,
                          locale,
                        ),
                  ),
                  ...(comboSummary?.passiveLinks ?? [])
                    .filter((link) => link.mechanic === entry.mechanic)
                    .map((link) => getDisplayName(link.passive, locale)),
                ]);
                const supportSources = resolveSupportSourceNames(
                  entry.sources,
                  supportsById,
                  skillsById,
                  locale,
                );

                return (
                  <IngameKeywordBadge
                    key={`consumes-${entry.mechanic}`}
                    mechanic={entry.mechanic}
                    tone={isMissing ? "brass" : "jade"}
                    locale={locale}
                    messages={messages}
                    extraContent={
                      supportSources.length > 0 ? (
                        <span>
                          {comboCopy.viaSupportPrefix}{" "}
                          <strong className="text-accent-brass-bright">
                            {supportSources.join(", ")}
                          </strong>
                        </span>
                      ) : undefined
                    }
                    className="flex-wrap gap-1"
                  >
                    <span className="opacity-85">
                      {comboCopy.slotConsumesPrefix}:
                    </span>{" "}
                    <span>{mechanicLabel}</span>
                    {!isMissing && producers.length > 0 && (
                      <span className="ml-1 text-accent-jade">
                        ← {producers.join(", ")}
                      </span>
                    )}
                    {supportSources.length > 0 && (
                      <span className="ml-1 text-accent-brass-bright">
                        +{comboCopy.slotViaSupportSuffix}
                      </span>
                    )}
                  </IngameKeywordBadge>
                );
              })}
            </div>
          </div>
        )}

        {/* Active support socket bar (PoE-2 capsule container) */}
        <div className="rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/90 p-3 shadow-[inset_0_1px_4px_rgba(0,0,0,0.45)]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-display text-[10px] font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
                {messages.macroBoard.supportsSummaryHeading}
              </span>
              {activeVariant && activeVariant.name.trim().length > 0 && (
                <StatusBadge variant="socketed">
                  {messages.macroBoard.activeVariantPrefix}{" "}
                  {activeVariant.name}
                </StatusBadge>
              )}
            </div>

            <StatusBadge
              variant="meta"
              items={[
                slot.variants.length > 1
                  ? `${slot.variants.length} ${
                      slot.variants.length === 1
                        ? messages.macroBoard.variantsCountSingular
                        : messages.macroBoard.variantsCountPlural
                    }`
                  : null,
                `${totalOccupiedSockets} / ${resolveSlotSocketLimit(slot)} ${messages.macroBoard.supportsCountSuffix}`,
              ]}
            />
          </div>

          <SkillSocketBar
            skill={skill}
            skillDisplayName={resolvedSkillName}
            supportIds={activeSupportIds}
            supportsById={supportsById}
            socketedSkillIds={activeSocketedSkillIds}
            skillsById={skillsById}
            socketCount={resolveSlotSocketLimit(slot)}
            density="macro"
            locale={locale}
            messages={messages}
            highlightedSupportIds={highlightedSupportIds}
            onEmptySocketClick={
              skill
                ? () => onOptimizeSupports(slot, resolvedSkillName)
                : undefined
            }
            emptyHint={messages.macroBoard.noSupportsYet}
          />

          {showRadarControl && (
            <div className="mt-2.5 border-t border-border-hairline pt-2">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={isRadarExpanded}
                data-testid={`skill-radar-toggle-${slot.id}`}
                onClick={() => {
                  setIsRadarExpanded((prev) => {
                    if (prev) setFocusedRadarAxis(null);
                    return !prev;
                  });
                }}
                className="!h-6 !px-1.5 text-xs"
              >
                <span aria-hidden="true" className="text-[10px]">
                  {isRadarExpanded ? "▾" : "▸"}
                </span>
                <span>
                  {isRadarExpanded
                    ? messages.macroBoard.radarToggleClose
                    : messages.macroBoard.radarToggleOpen}
                </span>
              </Button>

              {isRadarExpanded && activeRadarProfile && (
                <div className="mt-2">
                  <VariantRadarChart
                    series={[{ profile: activeRadarProfile, isActive: true }]}
                    skillName={resolvedSkillName}
                    mode="macro"
                    locale={locale}
                    messages={messages}
                    supportsById={supportsById}
                    onFocusedAxisChange={setFocusedRadarAxis}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3">
        <Button
          variant="primary"
          size="sm"
          disabled={!skill}
          onClick={() => onOptimizeSupports(slot, resolvedSkillName)}
        >
          {messages.macroBoard.optimizeSupportsButton}
        </Button>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPickSkill(slot.id)}
          >
            {messages.macroBoard.changeSkillButton}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => onRemoveSlot(slot.id)}
            aria-label={messages.macroBoard.removeSlotAria}
            title={messages.macroBoard.removeSlotButton}
            className="!px-2"
          >
            ✕
          </Button>
        </div>
      </div>
    </SurfaceCard>
  );
}
