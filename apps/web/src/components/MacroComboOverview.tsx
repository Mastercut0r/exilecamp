import {
  getFocusTagLabel,
  getSkillRoleLabel,
  resolveLocalizedText,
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
  const skillName = resolveSkillName(slot.skillId, skillsById, locale);
  const roleLabel = getSkillRoleLabel(slot.role, locale);
  return `${skillName} (${roleLabel})`;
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
    <section
      aria-labelledby="macro-combo-overview-heading"
      className="mt-5 rounded-xl border border-slate-800/95 bg-slate-950/65 p-4"
    >
      {/* Header + status pills */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            id="macro-combo-overview-heading"
            className="text-base font-semibold tracking-tight text-slate-100"
          >
            {copy.sectionTitle}
          </h3>

          {linkCount > 0 && (
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
              {linkCount}{" "}
              {linkCount === 1
                ? copy.activeCombosBadgeSingular
                : copy.activeCombosBadgePlural}
            </span>
          )}

          {missingCount > 0 && (
            <span className="rounded-full border border-amber-500/45 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
              {missingCount}{" "}
              {missingCount === 1
                ? copy.missingSetupsBadgeSingular
                : copy.missingSetupsBadgePlural}
            </span>
          )}

          {linkCount > 0 && missingCount === 0 && (
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-0.5 text-xs text-emerald-300/95">
              {copy.allSetupsCoveredBadge}
            </span>
          )}
        </div>
      </div>

      {!hasSignals && (
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {copy.quietStateHint}
        </p>
      )}

      {/* Open Setup Gaps (prominent actionable alerts) */}
      {missingCount > 0 && (
        <div className="mt-3.5 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            {copy.missingSetupsHeading}
          </p>

          <div className="space-y-3">
            {analysis.missingMechanics.map((gap) => {
              const mechanicLabel = getMechanicLabel(gap.mechanic, locale);

              return (
                <div
                  key={gap.mechanic}
                  className="rounded-lg border border-amber-500/35 bg-amber-500/[0.06] p-3.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-block h-2 w-2 rounded-full bg-amber-400"
                      />
                      <span className="text-sm font-semibold text-amber-100">
                        {copy.missingSetupPrefix}{" "}
                        <IngameKeywordBadge
                          mechanic={gap.mechanic}
                          locale={locale}
                          messages={messages}
                          className="rounded border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 font-mono text-xs text-amber-100"
                        >
                          {mechanicLabel}
                        </IngameKeywordBadge>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                      <span className="text-slate-400">{copy.neededByLabel}</span>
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
                            className="rounded border border-slate-700/90 bg-slate-900/90 px-2 py-0.5 text-xs font-medium text-slate-200"
                          >
                            {slotLabel}
                            {supportNames.length > 0 && (
                              <span className="ml-1 text-amber-300">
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
                    <div className="rounded-lg border border-slate-800/90 bg-slate-950/75 p-3">
                      <p className="text-xs font-medium text-slate-200">
                        {copy.suggestedSkillsHeading}
                      </p>

                      {gap.suggestions.skills.length === 0 ? (
                        <p className="mt-1.5 text-xs italic text-slate-400">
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
                              <button
                                key={suggestion.skill.id}
                                type="button"
                                onClick={() =>
                                  onQuickAddSetupSkill(
                                    suggestion.skill.id,
                                    skillName,
                                  )
                                }
                                title={`${copy.addSetupSkillTitlePrefix} ${skillName}`}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                                  suggestion.matchesProfile
                                    ? "border-amber-500/45 bg-amber-500/15 text-amber-100 hover:border-amber-400 hover:bg-amber-500/25"
                                    : "border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60 hover:bg-slate-800"
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="font-bold text-amber-300"
                                >
                                  +
                                </span>
                                <span>{skillName}</span>
                                {suggestion.matchesProfile && (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-medium text-amber-200">
                                    {matchedLabels.length > 0
                                      ? matchedLabels.join(" · ")
                                      : copy.matchesProfileShort}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Compatible supports (info + target slots) */}
                    <div className="rounded-lg border border-slate-800/90 bg-slate-950/75 p-3">
                      <p className="text-xs font-medium text-slate-200">
                        {copy.suggestedSupportsHeading}
                      </p>

                      {gap.suggestions.supports.length === 0 ? (
                        <p className="mt-1.5 text-xs italic text-slate-400">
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
                                className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded-md border border-slate-800 bg-slate-900/75 px-2.5 py-1.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-slate-100">
                                    {supportName}
                                  </span>
                                  {suggestion.support.tier > 0 && (
                                    <span className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs font-mono text-slate-300">
                                      {copy.tierPrefix}
                                      {suggestion.support.tier}
                                    </span>
                                  )}
                                  {suggestion.support.isLineage && (
                                    <span className="rounded border border-fuchsia-500/35 bg-fuchsia-500/10 px-1.5 py-0.5 text-xs text-fuchsia-200">
                                      {copy.lineageBadge}
                                    </span>
                                  )}
                                  {suggestion.alreadyUsedInBuild && (
                                    <span className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-xs text-slate-200">
                                      {copy.alreadyUsedBadge}
                                    </span>
                                  )}
                                </div>

                                <span className="text-xs text-slate-300">
                                  {copy.fitsSlotsPrefix}{" "}
                                  <span className="text-slate-200">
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
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Producer -> Consumer Links */}
      {linkCount > 0 && (
        <div className="mt-3.5 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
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
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <span className="font-medium text-slate-100">
                    {producerLabel}
                  </span>
                  {producerSupports.length > 0 && (
                    <span className="rounded border border-emerald-500/30 bg-emerald-950/70 px-1.5 py-0.5 text-xs text-emerald-200">
                      + {producerSupports.join(", ")}
                    </span>
                  )}

                  {link.isSelfLink ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="text-emerald-400"
                      >
                        ↻
                      </span>
                      <IngameKeywordBadge
                        mechanic={link.mechanic}
                        locale={locale}
                        messages={messages}
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-200"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>
                      {consumerSupports.filter(
                        (name) => !producerSupports.includes(name),
                      ).length > 0 && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-950/70 px-1.5 py-0.5 text-xs text-emerald-200">
                          +{" "}
                          {consumerSupports
                            .filter((name) => !producerSupports.includes(name))
                            .join(", ")}
                        </span>
                      )}
                      <span className="text-xs text-emerald-300/90">
                        ({copy.selfComboBadge})
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        aria-hidden="true"
                        className="text-emerald-400"
                      >
                        →
                      </span>
                      <IngameKeywordBadge
                        mechanic={link.mechanic}
                        locale={locale}
                        messages={messages}
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-200"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>
                      <span
                        aria-hidden="true"
                        className="text-emerald-400"
                      >
                        →
                      </span>
                      <span className="font-medium text-slate-100">
                        {consumerLabel}
                      </span>
                      {consumerSupports.length > 0 && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-950/70 px-1.5 py-0.5 text-xs text-emerald-200">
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
    </section>
  );
}
