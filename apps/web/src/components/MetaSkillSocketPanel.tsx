import {
  getFocusTagLabel,
  resolveLocalizedText,
  type MetaSocketSkillExplorerResult,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { GemIconBadge } from "./GemIconOrb";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import {
  Button,
  Callout,
  InfoTrigger,
  SectionPanel,
  StatusBadge,
  SurfaceCard,
  TextInput,
} from "./ui";

const INITIAL_VISIBLE_LIMIT = 6;

interface MetaSkillSocketPanelProps {
  readonly explorerResult: MetaSocketSkillExplorerResult;
  readonly socketLimit: number;
  readonly totalSocketedCount: number;
  readonly searchQuery: string;
  readonly onSearchQueryChange: (nextQuery: string) => void;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSocketActiveSkill: (skillId: string) => void;
  readonly onUnsocketActiveSkill: (skillId: string) => void;
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" strokeLinecap="square" />
    </svg>
  );
}

export function MetaSkillSocketPanel({
  explorerResult,
  socketLimit,
  totalSocketedCount,
  searchQuery,
  onSearchQueryChange,
  locale,
  messages,
  onSocketActiveSkill,
  onUnsocketActiveSkill,
}: MetaSkillSocketPanelProps) {
  const [showAll, setShowAll] = useState(false);

  if (!explorerResult.isMetaSkill) {
    return null;
  }

  const copy = messages.supportExplorer;
  const ruleHintLabel = explorerResult.ruleHint
    ? (resolveLocalizedText(explorerResult.ruleHint, locale) ??
      explorerResult.ruleHint.en)
    : undefined;
  const behaviorNoteText = explorerResult.behaviorNote
    ? (resolveLocalizedText(explorerResult.behaviorNote, locale) ??
      explorerResult.behaviorNote.en)
    : undefined;
  const behaviorMode = explorerResult.behaviorMode;
  const hasSocketedActiveSkill = explorerResult.skills.some(
    (entry) => entry.isSocketed,
  );
  const isSocketLimitFull = totalSocketedCount >= socketLimit;
  const hasSearch = searchQuery.trim().length > 0;

  const visibleEntries =
    showAll || hasSearch || explorerResult.skills.length <= INITIAL_VISIBLE_LIMIT
      ? explorerResult.skills
      : explorerResult.skills.slice(0, INITIAL_VISIBLE_LIMIT);
  const hiddenCount = explorerResult.skills.length - visibleEntries.length;

  return (
    <SectionPanel
      aria-labelledby="meta-skill-sockets-heading"
      data-testid="meta-skill-socket-panel"
      title={copy.metaSectionTitle}
      headerMeta={
        <StatusBadge
          variant="meta"
          items={[
            `${explorerResult.totalCompatibleCount} ${copy.metaCompatibleCountSuffix}`,
          ]}
        />
      }
    >
      <div className="space-y-3.5">
        <Callout tone="frost">
          <div className="space-y-1.5 text-xs leading-relaxed">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="font-semibold text-[#9bd0f0]">
                {copy.metaSectionHintPrefix}
              </span>
              {ruleHintLabel && (
                <strong className="font-semibold text-ink-primary">
                  {ruleHintLabel}
                </strong>
              )}
              <span className="text-ink-secondary">
                {copy.metaSectionHintSuffix}
              </span>
            </div>
            {behaviorNoteText && behaviorMode && (
              <div
                data-testid="meta-skill-behavior-note"
                data-meta-behavior={behaviorMode}
                className={`flex items-center gap-1.5 font-medium ${
                  behaviorMode === "overridesDefault"
                    ? "text-accent-brass-bright"
                    : behaviorMode === "addsToSkill"
                      ? "text-accent-jade"
                      : hasSocketedActiveSkill
                        ? "text-ink-secondary"
                        : "text-accent-brass-bright"
                }`}
              >
                <span aria-hidden="true">
                  {behaviorMode === "overridesDefault"
                    ? "↻"
                    : behaviorMode === "addsToSkill"
                      ? "+"
                      : "ⓘ"}
                </span>
                <span>{behaviorNoteText}</span>
              </div>
            )}
          </div>
        </Callout>

        {explorerResult.totalCompatibleCount > 4 && (
          <TextInput
            type="search"
            size="sm"
            data-testid="meta-skill-search-input"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder={copy.metaSearchPlaceholder}
            aria-label={copy.metaSearchPlaceholder}
            leadingIcon={<SearchIcon />}
            trailingElement={
              searchQuery.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onSearchQueryChange("")}
                  className="!h-6 !px-1.5 text-[11px]"
                >
                  {copy.clearSearch}
                </Button>
              ) : undefined
            }
          />
        )}

        {visibleEntries.length === 0 ? (
          <SurfaceCard variant="empty" padding="sm" className="py-5 text-center">
            <p className="text-xs text-ink-muted">{copy.metaEmptySearchHint}</p>
          </SurfaceCard>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {visibleEntries.map((entry) => {
              const { skill } = entry;
              const displayName =
                resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
              const curatedNote = resolveLocalizedText(
                skill.curatedNotes,
                locale,
              );
              const matchedFocusLabels = entry.matchedFocusTags.map((tagId) =>
                getFocusTagLabel(tagId, locale),
              );
              const hasTooltipBody =
                Boolean(skill.description) ||
                Boolean(curatedNote) ||
                (skill.coreEffects?.length ?? 0) > 0 ||
                (skill.qualityEffects?.length ?? 0) > 0;

              return (
                <SurfaceCard
                  key={skill.id}
                  as="article"
                  variant={entry.isSocketed ? "socketed" : "default"}
                  padding="sm"
                  data-testid={`meta-skill-card-${skill.id}`}
                  className="flex flex-col justify-between gap-2.5 transition-colors hover:border-border-brass-dim"
                >
                  <div className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <GemIconBadge
                        gem={skill}
                        name={displayName}
                        size="sm"
                        kind="skill"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h4 className="text-sm font-semibold leading-snug text-ink-primary">
                            {displayName}
                          </h4>
                          {entry.isSocketed && (
                            <StatusBadge variant="socketed">
                              {copy.metaSocketedSkillBadge}
                            </StatusBadge>
                          )}
                        </div>
                        <StatusBadge
                          variant="meta"
                          items={[
                            skill.gemType,
                            skill.tier > 0
                              ? `${copy.tierPrefix} ${skill.tier}`
                              : null,
                            skill.tagString || null,
                          ]}
                        />
                      </div>
                    </div>

                    {(matchedFocusLabels.length > 0 ||
                      entry.fillsMissingMechanics.length > 0 ||
                      entry.alreadyInBuildSlot) && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        {matchedFocusLabels.length > 0 && (
                          <StatusBadge variant="highlight">
                            {copy.matchesProfileBadgePrefix}{" "}
                            {matchedFocusLabels.join(" · ")}
                          </StatusBadge>
                        )}
                        {entry.fillsMissingMechanics.map((mechanic) => (
                          <IngameKeywordBadge
                            key={`meta-gap-${skill.id}-${mechanic}`}
                            mechanic={mechanic}
                            tone="jade"
                            locale={locale}
                            messages={messages}
                          >
                            ✦ {copy.fillsGapBadgePrefix}{" "}
                            {getMechanicLabel(mechanic, locale)}
                          </IngameKeywordBadge>
                        ))}
                        {entry.alreadyInBuildSlot && !entry.isSocketed && (
                          <StatusBadge
                            variant="meta"
                            items={[copy.metaAlreadyInBuildBadge]}
                          />
                        )}
                      </div>
                    )}

                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border-hairline pt-2">
                    {hasTooltipBody ? (
                      <InfoTrigger
                        tone="neutral"
                        dataTestId={`meta-skill-desc-trigger-${skill.id}`}
                        tooltipTestId={`meta-skill-desc-tooltip-${skill.id}`}
                        aria-label={`${copy.metaSkillDescriptionAriaPrefix} ${displayName}`}
                        tooltipClassName="w-80 max-w-[90vw]"
                        tooltipContent={
                          <div className="space-y-2 text-left">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-display text-sm font-semibold tracking-[0.02em] text-accent-brass-bright">
                                {displayName}
                              </span>
                              <StatusBadge
                                variant="meta"
                                items={[
                                  skill.gemType,
                                  skill.tier > 0
                                    ? `${copy.tierPrefix} ${skill.tier}`
                                    : null,
                                ]}
                              />
                            </div>
                            {skill.tagString && (
                              <div className="font-mono text-[11px] text-ink-muted">
                                {skill.tagString}
                              </div>
                            )}
                            {skill.description && (
                              <p className="text-xs leading-relaxed text-ink-secondary">
                                {skill.description}
                              </p>
                            )}
                            <SkillCoreEffectsSection
                              skill={skill}
                              locale={locale}
                              copy={messages.socketBar}
                            />
                            {curatedNote && (
                              <p className="border-t border-border-hairline pt-1.5 text-xs leading-relaxed text-accent-jade">
                                {curatedNote}
                              </p>
                            )}
                          </div>
                        }
                      >
                        {copy.metaSkillDescriptionTrigger}
                      </InfoTrigger>
                    ) : (
                      <span />
                    )}

                    {entry.isSocketed ? (
                      <Button
                        variant="danger"
                        size="sm"
                        data-testid={`meta-skill-remove-${skill.id}`}
                        onClick={() => onUnsocketActiveSkill(skill.id)}
                      >
                        {copy.unsocketButton}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        data-testid={`meta-skill-socket-${skill.id}`}
                        disabled={isSocketLimitFull}
                        onClick={() => onSocketActiveSkill(skill.id)}
                      >
                        {isSocketLimitFull
                          ? copy.socketLimitFullButton
                          : copy.socketButton}
                      </Button>
                    )}
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        )}

        {!hasSearch && explorerResult.skills.length > INITIAL_VISIBLE_LIMIT && (
          <div className="flex justify-center pt-1">
            <Button
              variant="secondary"
              size="sm"
              data-testid="meta-skill-toggle-show-all"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll
                ? copy.metaShowLessButton
                : `${copy.metaShowAllButtonPrefix} (${explorerResult.skills.length}${hiddenCount > 0 ? "" : ""})`}
            </Button>
          </div>
        )}
      </div>
    </SectionPanel>
  );
}
