import {
  getFocusTagLabel,
  getSkillFocusLabel,
  resolveLocalizedText,
  resolveSkillFocus,
  type ComboMechanicSource,
  type MacroComboAnalysis,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { Button, Callout, SectionPanel, StatusBadge } from "./ui";

interface MacroComboOverviewProps {
  readonly analysis: MacroComboAnalysis;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onQuickAddSetupSkill: (skillId: string, skillName: string) => void;
}

function resolveSkillName(
  skillId: string,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string {
  const skill = skillsById.get(skillId);
  if (!skill) return skillId;
  return resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
}

function resolveSupportName(
  supportId: string,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): string {
  const support = supportsById.get(supportId);
  if (!support) return supportId;
  return resolveLocalizedText(support.localizedName, locale) ?? support.name;
}

function getSupportSourceNames(
  sources: readonly ComboMechanicSource[],
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): readonly string[] {
  const names: string[] = [];
  for (const source of sources) {
    if (source.kind === "support") {
      names.push(resolveSupportName(source.supportId, supportsById, locale));
    }
  }
  return names;
}

function formatSlotLabel(
  slotId: string,
  resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string {
  const slot = resolvedSlotsById.get(slotId);
  if (!slot) return slotId;
  const skill = skillsById.get(slot.skillId);
  const skillName = resolveSkillName(slot.skillId, skillsById, locale);
  const focusLabel = getSkillFocusLabel(
    resolveSkillFocus(slot.role, skill),
    locale,
  );
  return `${skillName} (${focusLabel})`;
}

export function MacroComboOverview({
  analysis,
  skillsById,
  supportsById,
  locale,
  messages,
  onQuickAddSetupSkill,
}: MacroComboOverviewProps) {
  if (analysis.slots.length === 0) {
    return null;
  }

  const resolvedSlotsById = new Map(
    analysis.slots.map((slot) => [slot.slotId, slot]),
  );

  const linkCount = analysis.links.length;
  const missingCount = analysis.missingMechanics.length;
  const hasSignals = linkCount > 0 || missingCount > 0;
  const copy = messages.comboOverview;

  return (
    <SectionPanel
      id="macro-combo-overview"
      as="div"
      aria-labelledby="macro-combo-overview-heading"
      padding="sm"
      className="scroll-mt-32"
      title={
        <span id="macro-combo-overview-heading">{copy.sectionTitle}</span>
      }
      headerMeta={
        hasSignals ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {linkCount > 0 && (
              <StatusBadge variant="saved">
                {linkCount}{" "}
                {linkCount === 1
                  ? copy.activeCombosBadgeSingular
                  : copy.activeCombosBadgePlural}
              </StatusBadge>
            )}
            {missingCount > 0 && (
              <StatusBadge variant="highlight">
                {missingCount}{" "}
                {missingCount === 1
                  ? copy.missingSetupsBadgeSingular
                  : copy.missingSetupsBadgePlural}
              </StatusBadge>
            )}
          </div>
        ) : undefined
      }
      headerAction={
        linkCount > 0 && missingCount === 0 ? (
          <StatusBadge variant="saved">{copy.allSetupsCoveredBadge}</StatusBadge>
        ) : undefined
      }
    >
      {!hasSignals && (
        <p className="text-sm leading-relaxed text-ink-muted">
          {copy.quietStateHint}
        </p>
      )}

      {/* Open Setup Gaps (prominent actionable callouts) */}
      {missingCount > 0 && (
        <div className="space-y-3">
          <p className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
            {copy.missingSetupsHeading}
          </p>

          <div className="space-y-3">
            {analysis.missingMechanics.map((gap) => {
              const mechanicLabel = getMechanicLabel(gap.mechanic, locale);

              return (
                <Callout key={gap.mechanic} tone="brass" className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-block h-1.5 w-1.5 rounded-full bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.75)]"
                      />
                      <span className="text-sm font-semibold text-ink-primary">
                        {copy.missingSetupPrefix}{" "}
                        <IngameKeywordBadge
                          mechanic={gap.mechanic}
                          tone="brass"
                          locale={locale}
                          messages={messages}
                          className="font-mono"
                        >
                          {mechanicLabel}
                        </IngameKeywordBadge>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                      <span className="text-ink-muted">
                        {copy.neededByLabel}
                      </span>
                      {gap.consumers.map((consumer) => {
                        const slotLabel = formatSlotLabel(
                          consumer.slotId,
                          resolvedSlotsById,
                          skillsById,
                          locale,
                        );
                        const supportNames = getSupportSourceNames(
                          consumer.sources,
                          supportsById,
                          locale,
                        );

                        return (
                          <span
                            key={`${gap.mechanic}-${consumer.slotId}`}
                            className="rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.06] px-2 py-0.5 text-xs font-medium text-ink-primary"
                          >
                            {slotLabel}
                            {supportNames.length > 0 && (
                              <span className="ml-1 text-accent-brass-bright">
                                ({copy.viaSupportPrefix}{" "}
                                {supportNames.join(", ")})
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Suggestions grid: Setup Skills (1-click) + Compatible Supports (info) */}
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {/* Setup skills */}
                    <div className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-panel/85 p-3">
                      <p className="text-xs font-medium text-ink-primary">
                        {copy.suggestedSkillsHeading}
                      </p>

                      {gap.suggestions.skills.length === 0 ? (
                        <p className="mt-1.5 text-xs italic text-ink-muted">
                          {copy.noSkillSuggestions}
                        </p>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {gap.suggestions.skills.map((suggestion) => {
                            const skillName =
                              resolveLocalizedText(
                                suggestion.skill.localizedName,
                                locale,
                              ) ?? suggestion.skill.name;
                            const matchedLabels = suggestion.matchedFocusTags
                              .slice(0, 2)
                              .map((tag) => getFocusTagLabel(tag, locale));

                            return (
                              <Button
                                key={suggestion.skill.id}
                                variant={
                                  suggestion.matchesProfile
                                    ? "secondary"
                                    : "ghost"
                                }
                                size="sm"
                                onClick={() =>
                                  onQuickAddSetupSkill(
                                    suggestion.skill.id,
                                    skillName,
                                  )
                                }
                                title={`${copy.addSetupSkillTitlePrefix} ${skillName}`}
                                className={
                                  suggestion.matchesProfile
                                    ? ""
                                    : "border-border-hairline bg-surface-card"
                                }
                              >
                                <span
                                  aria-hidden="true"
                                  className="font-bold text-accent-brass-bright"
                                >
                                  +
                                </span>
                                <span>{skillName}</span>
                                {suggestion.matchesProfile && (
                                  <span className="text-[11px] font-medium text-accent-brass-bright">
                                    ·{" "}
                                    {matchedLabels.length > 0
                                      ? matchedLabels.join(" · ")
                                      : copy.matchesProfileShort}
                                  </span>
                                )}
                              </Button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Compatible supports (info + target slots) */}
                    <div className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-panel/85 p-3">
                      <p className="text-xs font-medium text-ink-primary">
                        {copy.suggestedSupportsHeading}
                      </p>

                      {gap.suggestions.supports.length === 0 ? (
                        <p className="mt-1.5 text-xs italic text-ink-muted">
                          {copy.noSupportSuggestions}
                        </p>
                      ) : (
                        <ul className="mt-2 space-y-1.5">
                          {gap.suggestions.supports.map((suggestion) => {
                            const supportName =
                              resolveLocalizedText(
                                suggestion.support.localizedName,
                                locale,
                              ) ?? suggestion.support.name;
                            const slotLabels = suggestion.compatibleSlotIds.map(
                              (slotId) =>
                                formatSlotLabel(
                                  slotId,
                                  resolvedSlotsById,
                                  skillsById,
                                  locale,
                                ),
                            );

                            return (
                              <li
                                key={suggestion.support.id}
                                className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded-[var(--radius-control)] border border-border-hairline bg-surface-card px-2.5 py-1.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-ink-primary">
                                    {supportName}
                                  </span>
                                  {suggestion.support.tier > 0 && (
                                    <StatusBadge
                                      variant="meta"
                                      items={[
                                        `${copy.tierPrefix}${suggestion.support.tier}`,
                                      ]}
                                    />
                                  )}
                                  {suggestion.support.isLineage && (
                                    <StatusBadge variant="lineage">
                                      {copy.lineageBadge}
                                    </StatusBadge>
                                  )}
                                  {suggestion.alreadyUsedInBuild && (
                                    <StatusBadge
                                      variant="meta"
                                      items={[copy.alreadyUsedBadge]}
                                    />
                                  )}
                                </div>

                                <span className="text-xs text-ink-muted">
                                  {copy.fitsSlotsPrefix}{" "}
                                  <span className="text-ink-secondary">
                                    {slotLabels.join(", ")}
                                  </span>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </Callout>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Producer -> Consumer Links */}
      {linkCount > 0 && (
        <div className={missingCount > 0 ? "mt-4 space-y-2" : "space-y-2"}>
          <p className="font-display text-xs font-semibold tracking-[0.06em] text-accent-jade uppercase">
            {copy.activeLinksHeading}
          </p>

          <ul className="flex flex-wrap gap-2">
            {analysis.links.map((link) => {
              const mechanicLabel = getMechanicLabel(link.mechanic, locale);
              const producerLabel = formatSlotLabel(
                link.producerSlotId,
                resolvedSlotsById,
                skillsById,
                locale,
              );
              const consumerLabel = formatSlotLabel(
                link.consumerSlotId,
                resolvedSlotsById,
                skillsById,
                locale,
              );
              const producerSupports = getSupportSourceNames(
                link.producerSources,
                supportsById,
                locale,
              );
              const consumerSupports = getSupportSourceNames(
                link.consumerSources,
                supportsById,
                locale,
              );

              return (
                <li
                  key={`${link.mechanic}-${link.producerSlotId}-${link.consumerSlotId}`}
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-border-socketed/60 bg-accent-jade/[0.06] px-2.5 py-1.5 text-xs text-ink-secondary"
                >
                  <span className="font-medium text-ink-primary">
                    {producerLabel}
                  </span>
                  {producerSupports.length > 0 && (
                    <span className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-xs text-[#8be0ac]">
                      + {producerSupports.join(", ")}
                    </span>
                  )}

                  {link.isSelfLink ? (
                    <>
                      <span aria-hidden="true" className="text-accent-jade">
                        ↻
                      </span>
                      <IngameKeywordBadge
                        mechanic={link.mechanic}
                        tone="jade"
                        locale={locale}
                        messages={messages}
                        className="font-mono"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>
                      {consumerSupports.filter(
                        (name) => !producerSupports.includes(name),
                      ).length > 0 && (
                        <span className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-xs text-[#8be0ac]">
                          +{" "}
                          {consumerSupports
                            .filter((name) => !producerSupports.includes(name))
                            .join(", ")}
                        </span>
                      )}
                      <span className="text-xs text-accent-jade">
                        ({copy.selfComboBadge})
                      </span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true" className="text-accent-jade">
                        →
                      </span>
                      <IngameKeywordBadge
                        mechanic={link.mechanic}
                        tone="jade"
                        locale={locale}
                        messages={messages}
                        className="font-mono"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>
                      <span aria-hidden="true" className="text-accent-jade">
                        →
                      </span>
                      <span className="font-medium text-ink-primary">
                        {consumerLabel}
                      </span>
                      {consumerSupports.length > 0 && (
                        <span className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-xs text-[#8be0ac]">
                          + {consumerSupports.join(", ")}
                        </span>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </SectionPanel>
  );
}
