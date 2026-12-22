import {
  DAMAGE_TYPE_FILTER_META,
  filterAndRankSkills,
  getFocusTagLabel,
  getKeySkillTags,
  getSkillArchetypeById,
  getSkillArchetypeOptions,
  getSkillRoleLabel,
  resolveLocalizedText,
  type DamageTypeFilter,
  type SkillArchetypeId,
  type SkillDefinition,
  type SkillRole,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import { GemIconBadge } from "./GemIconOrb";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";

interface TopDownSkillPickerModalProps {
  readonly role: SkillRole;
  readonly currentSkillId?: string;
  readonly focusTags: readonly string[];
  readonly skills: readonly SkillDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectSkill: (skillId: string) => void;
  readonly onClose: () => void;
}

export function TopDownSkillPickerModal({
  role,
  currentSkillId,
  focusTags,
  skills,
  locale,
  messages,
  onSelectSkill,
  onClose,
}: TopDownSkillPickerModalProps) {
  const [selectedArchetypeId, setSelectedArchetypeId] =
    useState<SkillArchetypeId | null>(null);
  const [selectedSubformId, setSelectedSubformId] = useState<string | null>(
    null,
  );
  const [selectedDamageType, setSelectedDamageType] =
    useState<DamageTypeFilter | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const focusTagLowerSet = useMemo(
    () => new Set(focusTags.map((tag) => tag.toLowerCase())),
    [focusTags],
  );

  const archetypeOptions = useMemo(
    () =>
      getSkillArchetypeOptions(skills, {
        focusTags,
        role,
      }),
    [skills, focusTags, role],
  );

  const activeArchetypeOption = useMemo(
    () =>
      selectedArchetypeId
        ? archetypeOptions.find(
            (opt) => opt.definition.id === selectedArchetypeId,
          )
        : undefined,
    [archetypeOptions, selectedArchetypeId],
  );

  const hasSearch = searchQuery.trim().length > 0;
  const showingResultsStep = selectedArchetypeId !== null || hasSearch;

  const rankedSkills = useMemo(() => {
    if (!showingResultsStep) return [];
    return filterAndRankSkills(skills, {
      archetypeId: selectedArchetypeId,
      subformId: selectedSubformId,
      damageType: selectedDamageType,
      searchQuery,
      focusTags,
      role,
      locale,
    });
  }, [
    showingResultsStep,
    skills,
    selectedArchetypeId,
    selectedSubformId,
    selectedDamageType,
    searchQuery,
    focusTags,
    role,
    locale,
  ]);

  const roleLabel = getSkillRoleLabel(role, locale);
  const activeArchetypeDef = selectedArchetypeId
    ? getSkillArchetypeById(selectedArchetypeId)
    : undefined;
  const activeArchetypeLabel = activeArchetypeDef
    ? (resolveLocalizedText(activeArchetypeDef.label, locale) ??
      activeArchetypeDef.id)
    : null;

  function handleSelectArchetype(
    archetypeId: SkillArchetypeId,
    subformId: string | null = null,
  ) {
    setSelectedArchetypeId(archetypeId);
    setSelectedSubformId(subformId);
  }

  function handleResetToArchetypes() {
    setSelectedArchetypeId(null);
    setSelectedSubformId(null);
    setSelectedDamageType(null);
    setSearchQuery("");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-picker-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/60">
        {/* Modal Header */}
        <div className="border-b border-slate-800 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2
                id="skill-picker-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                {messages.skillPicker.modalTitlePrefix}{" "}
                <span className="text-amber-300">{roleLabel}</span>
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                <span>{messages.skillPicker.activeProfilePrefix}</span>
                {focusTags.length === 0 ? (
                  <span className="italic text-slate-500">
                    {messages.skillPicker.noProfileTagsHint}
                  </span>
                ) : (
                  focusTags.map((tagId) => (
                    <span
                      key={tagId}
                      className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-200"
                    >
                      {getFocusTagLabel(tagId, locale)}
                    </span>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={messages.skillPicker.close}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            >
              ✕
            </button>
          </div>

          {/* Always-available Search Bar */}
          <div className="mt-4 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={messages.skillPicker.searchPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
            {hasSearch && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
              >
                {messages.skillPicker.clearSearch}
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {!showingResultsStep ? (
            /* Step 1: Top-Down Archetype / Form Cards */
            <div>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-200">
                  {messages.skillPicker.step1Heading}
                </h3>
                <p className="text-xs text-slate-400">
                  {messages.skillPicker.step1Hint}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {archetypeOptions.map((option) => {
                  const title =
                    resolveLocalizedText(option.definition.label, locale) ??
                    option.definition.id;
                  const desc =
                    resolveLocalizedText(
                      option.definition.description,
                      locale,
                    ) ?? "";

                  return (
                    <div
                      key={option.definition.id}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                        option.isHighlighted
                          ? "border-amber-500/50 bg-amber-500/[0.07] hover:border-amber-400"
                          : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectArchetype(option.definition.id)
                        }
                        className="text-left focus:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-100">
                            {title}
                          </span>
                          <span className="shrink-0 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-xs font-mono text-slate-300">
                            {option.skillCount}
                          </span>
                        </div>
                        {option.isHighlighted && (
                          <span className="mt-1.5 inline-flex rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-200">
                            {messages.skillPicker.matchesProfileBadge}
                          </span>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {desc}
                        </p>
                      </button>

                      {/* Direct 1-click subform quick links (e.g., Bear / Wolf / Wyvern) */}
                      {option.subforms.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2.5">
                          {option.subforms.map((sub) => {
                            const subLabel =
                              resolveLocalizedText(
                                sub.definition.label,
                                locale,
                              ) ?? sub.definition.id;
                            return (
                              <button
                                key={sub.definition.id}
                                type="button"
                                onClick={() =>
                                  handleSelectArchetype(
                                    option.definition.id,
                                    sub.definition.id,
                                  )
                                }
                                className={`rounded-md border px-2 py-0.5 text-xs font-medium transition ${
                                  sub.isHighlighted
                                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                                    : "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500 hover:text-slate-100"
                                }`}
                              >
                                {subLabel} ({sub.skillCount})
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Step 2: Subform + Optional Damage Type Filter + Ranked Skill List */
            <div className="space-y-4">
              {/* Navigation & active archetype */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetToArchetypes}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
                  >
                    {messages.skillPicker.backToArchetypes}
                  </button>
                  {activeArchetypeLabel && (
                    <span className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200">
                      {activeArchetypeLabel}
                    </span>
                  )}
                </div>

                <span className="text-xs font-medium text-slate-400">
                  {rankedSkills.length} {messages.skillPicker.skillsCountSuffix}
                </span>
              </div>

              {/* Subform filter row (if archetype defines subforms) */}
              {activeArchetypeOption &&
                activeArchetypeOption.subforms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSubformId(null)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        selectedSubformId === null
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      {messages.skillPicker.allSubforms} (
                      {activeArchetypeOption.skillCount})
                    </button>
                    {activeArchetypeOption.subforms.map((sub) => {
                      const subLabel =
                        resolveLocalizedText(sub.definition.label, locale) ??
                        sub.definition.id;
                      const isActive = selectedSubformId === sub.definition.id;
                      return (
                        <button
                          key={sub.definition.id}
                          type="button"
                          onClick={() =>
                            setSelectedSubformId(
                              isActive ? null : sub.definition.id,
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            isActive
                              ? "border-amber-400 bg-amber-500/20 text-amber-200"
                              : sub.isHighlighted
                                ? "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400"
                                : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                          }`}
                        >
                          {subLabel} ({sub.skillCount})
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* Optional Damage Type Filter Row */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {messages.skillPicker.damageTypeLabel}:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDamageType(null)}
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium transition ${
                    selectedDamageType === null
                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {messages.skillPicker.allDamageTypes}
                </button>
                {DAMAGE_TYPE_FILTER_META.map((dmg) => {
                  const label =
                    resolveLocalizedText(dmg.label, locale) ?? dmg.id;
                  const isActive = selectedDamageType === dmg.id;
                  const isProfileDamage = focusTagLowerSet.has(
                    dmg.focusTagId.toLowerCase(),
                  );
                  return (
                    <button
                      key={dmg.id}
                      type="button"
                      onClick={() =>
                        setSelectedDamageType(isActive ? null : dmg.id)
                      }
                      className={`rounded-md border px-2 py-0.5 text-xs font-medium transition ${
                        isActive
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : isProfileDamage
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400"
                            : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Ranked Skill Results */}
              {rankedSkills.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-6 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    {messages.skillPicker.noResultsTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {messages.skillPicker.noResultsHint}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {selectedArchetypeId !== null &&
                      selectedArchetypeId !== "all" && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedArchetypeId("all");
                            setSelectedSubformId(null);
                          }}
                          className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                        >
                          {messages.skillPicker.searchAllSkillsButton} (
                          {skills.length})
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubformId(null);
                        setSelectedDamageType(null);
                        setSearchQuery("");
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
                    >
                      {messages.skillPicker.resetFiltersButton}
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="space-y-2">
                  {rankedSkills.map((entry) => {
                    const { skill } = entry;
                    const skillName =
                      resolveLocalizedText(skill.localizedName, locale) ??
                      skill.name;
                    const isCurrent = currentSkillId === skill.id;
                    const displayTags = getKeySkillTags(skill, 5);

                    return (
                      <li key={skill.id}>
                        <div
                          onClick={() => onSelectSkill(skill.id)}
                          className={`flex w-full cursor-pointer items-start justify-between gap-3.5 rounded-xl border p-3.5 text-left transition ${
                            isCurrent
                              ? "border-amber-400 bg-amber-500/15"
                              : entry.isProfileMatch
                                ? "border-amber-500/35 bg-slate-950/85 hover:border-amber-400 hover:bg-slate-900"
                                : "border-slate-800 bg-slate-950/65 hover:border-slate-600 hover:bg-slate-900"
                          }`}
                        >
                          <GemIconBadge
                            gem={skill}
                            name={skillName}
                            size="md"
                            kind="skill"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-100">
                                {skillName}
                              </span>
                              <span className="text-xs text-slate-500">
                                {skill.gemType}
                              </span>
                              {skill.spiritReservation !== undefined &&
                                skill.spiritReservation > 0 && (
                                  <span className="rounded border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-200">
                                    {skill.spiritReservation}{" "}
                                    {messages.macroBoard.spiritUnit}
                                  </span>
                                )}
                              {entry.isProfileMatch && (
                                <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                                  {messages.skillPicker.matchesProfileBadge}
                                </span>
                              )}
                              {isCurrent && (
                                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                                  {messages.skillPicker.currentSkillBadge}
                                </span>
                              )}
                            </div>

                            {skill.description && (
                              <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                                {skill.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                              {displayTags.map((tag) => (
                                <IngameKeywordBadge
                                  key={tag}
                                  tag={tag}
                                  locale={locale}
                                  messages={messages}
                                  className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs font-medium text-slate-200"
                                >
                                  {tag.charAt(0).toUpperCase() + tag.slice(1)}
                                </IngameKeywordBadge>
                              ))}
                              {skill.weaponRequirements.length > 0 && (
                                <span className="text-xs text-slate-400">
                                  · {skill.weaponRequirements.join(", ")}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectSkill(skill.id);
                            }}
                            className="shrink-0 self-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
                          >
                            {messages.skillPicker.selectSkillAction}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
