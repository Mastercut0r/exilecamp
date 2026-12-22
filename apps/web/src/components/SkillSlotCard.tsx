import {
  evaluateSupportVariant,
  getActiveSupportVariant,
  getKeySkillTags,
  getSkillRoleLabel,
  MAX_SUPPORT_SOCKETS,
  normalizeVariantToRadarProfile,
  resolveLocalizedText,
  SKILL_ROLES,
  type BuildSkillSlot,
  type ComboLink,
  type ComboMechanicSource,
  type MechanicTag,
  type RadarAxisKey,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SkillRole,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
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
  readonly missingMechanics: ReadonlySet<MechanicTag>;
}

interface SkillSlotCardProps {
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition | undefined;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly comboSummary?: SlotComboSummary;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onPickSkill: (slotId: string) => void;
  readonly onChangeRole: (slotId: string, role: SkillRole) => void;
  readonly onClearSkill: (slotId: string) => void;
  readonly onRemoveSlot: (slotId: string) => void;
  readonly onOptimizeSupports: (slot: BuildSkillSlot, skillName: string) => void;
}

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
  locale: SupportedLocale,
): readonly string[] {
  const names: string[] = [];
  for (const source of sources) {
    if (source.kind !== "support") continue;
    const support = supportsById.get(source.supportId);
    names.push(
      support
        ? (resolveLocalizedText(support.localizedName, locale) ?? support.name)
        : source.supportId,
    );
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
  slot,
  skill,
  skillsById,
  supportsById,
  comboSummary,
  locale,
  messages,
  onPickSkill,
  onChangeRole,
  onClearSkill,
  onRemoveSlot,
  onOptimizeSupports,
}: SkillSlotCardProps) {
  const roleLabel = getSkillRoleLabel(slot.role, locale);
  const activeVariant = getActiveSupportVariant(slot);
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
    });
    return normalizeVariantToRadarProfile(evaluation);
  }, [
    slot.skillId,
    slot.id,
    activeVariant,
    supportsById,
    skill,
    messages.supportExplorer.defaultVariantName,
  ]);

  const highlightedSupportIds = useMemo(() => {
    if (!focusedRadarAxis || !activeRadarProfile) return undefined;
    return new Set(
      activeRadarProfile.byKey[focusedRadarAxis].contributorSupportIds,
    );
  }, [focusedRadarAxis, activeRadarProfile]);

  if (!slot.skillId) {
    return (
      <SurfaceCard
        as="article"
        variant="empty"
        padding="md"
        className="flex flex-col justify-between gap-4 transition-colors hover:border-border-brass"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <StatusBadge variant="highlight">{roleLabel}</StatusBadge>
            <p className="mt-2 text-sm font-medium text-ink-secondary">
              {messages.macroBoard.emptySlotLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <Select
              size="sm"
              aria-label={messages.macroBoard.roleSelectAria}
              value={slot.role}
              onChange={(event) =>
                onChangeRole(slot.id, event.target.value as SkillRole)
              }
            >
              {SKILL_ROLES.map((role) => (
                <option key={role} value={role}>
                  {getSkillRoleLabel(role, locale)}
                </option>
              ))}
            </Select>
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
  const keyTags = skill ? getKeySkillTags(skill, 5) : [];
  const remainingTagCount = skill
    ? Math.max(0, skill.tags.length - keyTags.length)
    : 0;

  const activeSupportIds = activeVariant?.supportIds ?? [];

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
      className="flex flex-col justify-between gap-4 transition-colors hover:border-border-brass-dim sm:p-5 md:col-span-2"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] lg:items-stretch xl:grid-cols-[minmax(0,1.1fr)_minmax(480px,600px)]">
        <div className="space-y-3.5">
          {/* Card top row: Skill name + Role switcher */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="truncate text-lg font-semibold text-ink-primary">
                  {resolvedSkillName}
                </h4>
                {skill?.spiritReservation !== undefined &&
                  skill.spiritReservation > 0 && (
                    <span className="rounded-[var(--radius-chip)] bg-accent-frost/[0.13] px-1.5 py-0.5 font-mono text-xs font-medium text-[#9bd0f0]">
                      {skill.spiritReservation} {messages.macroBoard.spiritUnit}
                    </span>
                  )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <StatusBadge variant="highlight">{roleLabel}</StatusBadge>
                {skill && (
                  <StatusBadge variant="meta" items={[skill.gemType]} />
                )}
              </div>
            </div>

            <Select
              size="sm"
              aria-label={messages.macroBoard.roleSelectAria}
              value={slot.role}
              onChange={(event) =>
                onChangeRole(slot.id, event.target.value as SkillRole)
              }
            >
              {SKILL_ROLES.map((role) => (
                <option key={role} value={role}>
                  {getSkillRoleLabel(role, locale)}
                </option>
              ))}
            </Select>
          </div>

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
            <div className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset/75 px-3.5 py-2.5">
              <div className="font-display text-[11px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
                {comboCopy.slotMechanicsHeading}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {producesEntries.map((entry) => {
                  const mechanicLabel = getMechanicLabel(
                    entry.mechanic,
                    locale,
                  );
                  const matchingLinks = (
                    comboSummary?.outgoingLinks ?? []
                  ).filter((link) => link.mechanic === entry.mechanic);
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
                  const mechanicLabel = getMechanicLabel(
                    entry.mechanic,
                    locale,
                  );
                  const isMissing =
                    comboSummary?.missingMechanics.has(entry.mechanic) ?? false;
                  const matchingLinks = (
                    comboSummary?.incomingLinks ?? []
                  ).filter((link) => link.mechanic === entry.mechanic);
                  const producers = uniqueStrings(
                    matchingLinks.map((link) =>
                      link.isSelfLink
                        ? comboCopy.slotSelfTarget
                        : resolveSkillDisplayName(
                            link.producerSkillId,
                            skillsById,
                            locale,
                          ),
                    ),
                  );
                  const supportSources = resolveSupportSourceNames(
                    entry.sources,
                    supportsById,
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
                        {isMissing
                          ? `${comboCopy.slotMissingPrefix}:`
                          : `${comboCopy.slotConsumesPrefix}:`}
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
          <div className="rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/90 p-3.5 shadow-[inset_0_1px_4px_rgba(0,0,0,0.45)]">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-display text-[11px] font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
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
                  `${activeSupportIds.length} / ${MAX_SUPPORT_SOCKETS} ${messages.macroBoard.supportsCountSuffix}`,
                ]}
              />
            </div>

            <SkillSocketBar
              skill={skill}
              skillDisplayName={resolvedSkillName}
              supportIds={activeSupportIds}
              supportsById={supportsById}
              socketCount={MAX_SUPPORT_SOCKETS}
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
          </div>
        </div>

        {/* Right column: Active Variant Radar Profile */}
        {activeRadarProfile && (
          <VariantRadarChart
            series={[{ profile: activeRadarProfile, isActive: true }]}
            skillName={resolvedSkillName}
            mode="macro"
            locale={locale}
            messages={messages}
            supportsById={supportsById}
            onFocusedAxisChange={setFocusedRadarAxis}
          />
        )}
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
            variant="ghost"
            size="sm"
            onClick={() => onClearSkill(slot.id)}
          >
            {messages.macroBoard.clearSkillButton}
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
