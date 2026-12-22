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

function getTagToneClass(tag: string): string {
  switch (tag) {
    case "fire":
      return "border-orange-500/35 bg-orange-500/10 text-orange-200";
    case "cold":
      return "border-sky-500/35 bg-sky-500/10 text-sky-200";
    case "lightning":
      return "border-indigo-400/35 bg-indigo-500/10 text-indigo-200";
    case "chaos":
      return "border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-200";
    case "physical":
      return "border-stone-500/40 bg-stone-500/15 text-stone-200";
    case "shapeshift":
    case "bear":
    case "wolf":
    case "wyvern":
      return "border-emerald-500/35 bg-emerald-500/10 text-emerald-200";
    default:
      return "border-slate-700 bg-slate-800/80 text-slate-300";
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
      <article className="flex flex-col justify-between gap-4 rounded-xl border border-dashed border-slate-700/90 bg-slate-950/55 p-4 transition hover:border-amber-500/45">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-slate-200">
              {roleLabel}
            </span>
            <p className="mt-2 text-sm font-medium text-slate-300">
              {messages.macroBoard.emptySlotLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label={messages.macroBoard.roleSelectAria}
              value={slot.role}
              onChange={(event) =>
                onChangeRole(slot.id, event.target.value as SkillRole)
              }
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300 focus:border-amber-400 focus:outline-none"
            >
              {SKILL_ROLES.map((role) => (
                <option key={role} value={role}>
                  {getSkillRoleLabel(role, locale)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onRemoveSlot(slot.id)}
              aria-label={messages.macroBoard.removeSlotAria}
              title={messages.macroBoard.removeSlotButton}
              className="rounded-md p-1 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
            >
              ✕
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onPickSkill(slot.id)}
          className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/20"
        >
          {messages.macroBoard.chooseSkillButton}
        </button>
      </article>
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
    <article className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/85 p-5 shadow-md shadow-black/25 transition hover:border-slate-700 md:col-span-2">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] xl:grid-cols-[minmax(0,1.1fr)_minmax(480px,600px)] lg:items-stretch">
        <div className="space-y-3.5">
          {/* Card top row: Skill name + Role switcher */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="truncate text-lg font-semibold text-slate-50">
                {resolvedSkillName}
              </h4>
              {skill?.spiritReservation !== undefined &&
                skill.spiritReservation > 0 && (
                  <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-200">
                    {skill.spiritReservation} {messages.macroBoard.spiritUnit}
                  </span>
                )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-200">
                {roleLabel}
              </span>
              {skill && (
                <span className="text-slate-400">· {skill.gemType}</span>
              )}
            </div>
          </div>

          <select
            aria-label={messages.macroBoard.roleSelectAria}
            value={slot.role}
            onChange={(event) =>
              onChangeRole(slot.id, event.target.value as SkillRole)
            }
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300 focus:border-amber-400 focus:outline-none"
          >
            {SKILL_ROLES.map((role) => (
              <option key={role} value={role}>
                {getSkillRoleLabel(role, locale)}
              </option>
            ))}
          </select>
        </div>

        {/* Unknown skill warning (e.g., from an outdated JSON import) */}
        {!skill && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-200">
            {messages.macroBoard.unknownSkillWarning}
          </p>
        )}

        {/* Most important tags */}
        {keyTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {keyTags.map((tag) => (
              <IngameKeywordBadge
                key={tag}
                tag={tag}
                locale={locale}
                messages={messages}
                className={`rounded-md border px-2 py-0.5 text-xs font-medium ${getTagToneClass(tag)}`}
              >
                {formatTagLabel(tag)}
              </IngameKeywordBadge>
            ))}
            {remainingTagCount > 0 && (
              <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs text-slate-400">
                +{remainingTagCount}
              </span>
            )}
          </div>
        )}

        {/* Combo mechanics & link badges */}
        {hasComboMechanics && (
          <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              {comboCopy.slotMechanicsHeading}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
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
                  locale,
                );

                return (
                  <IngameKeywordBadge
                    key={`produces-${entry.mechanic}`}
                    mechanic={entry.mechanic}
                    locale={locale}
                    messages={messages}
                    extraContent={
                      supportSources.length > 0 ? (
                        <span>
                          {comboCopy.viaSupportPrefix}{" "}
                          <strong className="text-sky-200">
                            {supportSources.join(", ")}
                          </strong>
                        </span>
                      ) : undefined
                    }
                    className={`flex-wrap gap-1 rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                      isLinked
                        ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
                        : "border-slate-700/90 bg-slate-900/90 text-slate-200"
                    }`}
                  >
                    <span className="text-xs opacity-80">
                      {comboCopy.slotProducesPrefix}:
                    </span>
                    <span>{mechanicLabel}</span>
                    {isLinked && (
                      <span className="text-emerald-300/95">
                        → {targets.join(", ")}
                      </span>
                    )}
                    {supportSources.length > 0 && (
                      <span className="rounded bg-slate-950/70 px-1.5 text-xs text-sky-300">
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
                    locale={locale}
                    messages={messages}
                    extraContent={
                      supportSources.length > 0 ? (
                        <span>
                          {comboCopy.viaSupportPrefix}{" "}
                          <strong className="text-amber-200">
                            {supportSources.join(", ")}
                          </strong>
                        </span>
                      ) : undefined
                    }
                    className={`flex-wrap gap-1 rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                      isMissing
                        ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                        : "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
                    }`}
                  >
                    <span className="text-xs opacity-85">
                      {isMissing
                        ? `${comboCopy.slotMissingPrefix}:`
                        : `${comboCopy.slotConsumesPrefix}:`}
                    </span>
                    <span>{mechanicLabel}</span>
                    {!isMissing && producers.length > 0 && (
                      <span className="text-emerald-300/95">
                        ← {producers.join(", ")}
                      </span>
                    )}
                    {supportSources.length > 0 && (
                      <span className="rounded bg-slate-950/70 px-1.5 text-xs text-amber-200">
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
        <div className="rounded-xl border border-amber-500/25 bg-gradient-to-b from-slate-900/90 to-slate-950/95 p-3.5 shadow-inner shadow-black/40">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-amber-200">
                {messages.macroBoard.supportsSummaryHeading}
              </span>
              {activeVariant && activeVariant.name.trim().length > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-xs font-medium normal-case tracking-normal text-emerald-200">
                  <span>{messages.macroBoard.activeVariantPrefix}</span>
                  <span>{activeVariant.name}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {slot.variants.length > 1 && (
                <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs normal-case tracking-normal text-amber-200">
                  {slot.variants.length}{" "}
                  {slot.variants.length === 1
                    ? messages.macroBoard.variantsCountSingular
                    : messages.macroBoard.variantsCountPlural}
                </span>
              )}
              <span className="rounded border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-xs text-amber-100">
                {activeSupportIds.length} / {MAX_SUPPORT_SOCKETS}{" "}
                {messages.macroBoard.supportsCountSuffix}
              </span>
            </div>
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
        <button
          type="button"
          disabled={!skill}
          onClick={() => onOptimizeSupports(slot, resolvedSkillName)}
          className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          {messages.macroBoard.optimizeSupportsButton}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPickSkill(slot.id)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {messages.macroBoard.changeSkillButton}
          </button>
          <button
            type="button"
            onClick={() => onClearSkill(slot.id)}
            className="rounded-lg border border-slate-800 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
          >
            {messages.macroBoard.clearSkillButton}
          </button>
          <button
            type="button"
            onClick={() => onRemoveSlot(slot.id)}
            aria-label={messages.macroBoard.removeSlotAria}
            title={messages.macroBoard.removeSlotButton}
            className="rounded-lg border border-rose-500/25 bg-rose-500/5 px-2 py-1.5 text-xs text-rose-300 transition hover:border-rose-500/50 hover:bg-rose-500/15"
          >
            ✕
          </button>
        </div>
      </div>
    </article>
  );
}
