import {
  getSkillTagLabel,
  DAMAGE_TYPE_FILTER_META,
  filterAndRankSkills,
  getFocusTagLabel,
  getKeySkillTags,
  getSkillArchetypeById,
  getSkillArchetypeOptions,
  getSkillRoleLabel,
  getWeaponLabel,
  resolveLocalizedText,
  type DamageTypeFilter,
  type SkillArchetypeId,
  type SkillDefinition,
  type SkillRole,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import { SkillDescription } from "./GameText";
import { GemIconBadge } from "./GemIconOrb";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import {
  Button,
  SegmentedControl,
  StatusBadge,
  SurfaceCard,
  TextInput,
  ToggleChip,
} from "./ui";

interface TopDownSkillPickerModalProps {
  /** Optional role hint (omitted in the free Macro Board picker). */
  readonly role?: SkillRole;
  /** Optional archetype to open directly (e.g. `"spiritBuffs"` from the Spirit section CTA). */
  readonly initialArchetypeId?: SkillArchetypeId | null;
  /** Whether the modal is adding a new skill or replacing a slot's current skill. */
  readonly mode?: "add" | "replace";
  readonly currentSkillId?: string;
  /** Optional set of skill IDs already present in the build for subtle status display. */
  readonly existingSkillIds?: ReadonlySet<string>;
  readonly focusTags: readonly string[];
  readonly skills: readonly SkillDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectSkill: (skillId: string) => void;
  readonly onClose: () => void;
}

const ALL_SUBFORMS_VALUE = "__all__";

export function TopDownSkillPickerModal({
  role,
  initialArchetypeId = null,
  mode = "add",
  currentSkillId,
  existingSkillIds,
  focusTags,
  skills,
  locale,
  messages,
  onSelectSkill,
  onClose,
}: TopDownSkillPickerModalProps) {
  const [selectedArchetypeId, setSelectedArchetypeId] =
    useState<SkillArchetypeId | null>(initialArchetypeId);
  const [selectedSubformId, setSelectedSubformId] = useState<string | null>(
    null,
  );
  const [selectedDamageType, setSelectedDamageType] =
    useState<DamageTypeFilter | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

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
        ...(role ? { role } : {}),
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

  const demotedExistingSkillIds = useMemo(() => {
    if (!existingSkillIds || existingSkillIds.size === 0) return undefined;
    if (!currentSkillId || !existingSkillIds.has(currentSkillId)) {
      return existingSkillIds;
    }
    const next = new Set(existingSkillIds);
    next.delete(currentSkillId);
    return next;
  }, [existingSkillIds, currentSkillId]);

  const buildSkills = useMemo(() => {
    if (!demotedExistingSkillIds || demotedExistingSkillIds.size === 0) {
      return undefined;
    }
    return skills.filter((skill) => demotedExistingSkillIds.has(skill.id));
  }, [demotedExistingSkillIds, skills]);

  const rankedSkills = useMemo(() => {
    if (!showingResultsStep) return [];
    return filterAndRankSkills(skills, {
      archetypeId: selectedArchetypeId,
      subformId: selectedSubformId,
      damageType: selectedDamageType,
      searchQuery,
      focusTags,
      ...(role ? { role } : {}),
      ...(demotedExistingSkillIds
        ? { existingSkillIds: demotedExistingSkillIds }
        : {}),
      ...(buildSkills ? { buildSkills } : {}),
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
    demotedExistingSkillIds,
    buildSkills,
    locale,
  ]);

  const roleLabel = role ? getSkillRoleLabel(role, locale) : null;
  const modalTitleText = roleLabel
    ? null
    : mode === "replace"
      ? messages.skillPicker.modalTitleReplace
      : initialArchetypeId === "spiritBuffs"
        ? messages.skillPicker.modalTitleAddSpirit
        : messages.skillPicker.modalTitleAdd;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-border-brass/80 bg-surface-elevated shadow-[inset_0_0_0_1px_#0d0b08,0_20px_50px_rgba(0,0,0,0.8)]">
        {/* Modal Header */}
        <div className="ui-panel-header flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
          <h2
            id="skill-picker-modal-title"
            className="font-display text-sm font-semibold tracking-[0.08em] text-accent-brass-bright uppercase"
          >
            {roleLabel ? (
              <>
                {messages.skillPicker.modalTitlePrefix}{" "}
                <span className="text-ink-primary">{roleLabel}</span>
              </>
            ) : (
              modalTitleText
            )}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={messages.skillPicker.close}
            className="!px-2"
          >
            ✕
          </Button>
        </div>

        {/* Active Profile Strip + Always-available Search Bar */}
        <div className="space-y-3 border-b border-border-hairline bg-surface-panel/80 px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
            <span>{messages.skillPicker.activeProfilePrefix}</span>
            {focusTags.length === 0 ? (
              <span className="italic text-ink-muted">
                {messages.skillPicker.noProfileTagsHint}
              </span>
            ) : (
              focusTags.map((tagId) => (
                <span
                  key={tagId}
                  className="rounded-[var(--radius-chip)] bg-accent-brass/[0.13] px-2 py-0.5 text-xs font-medium text-accent-brass-bright"
                >
                  {getFocusTagLabel(tagId, locale)}
                </span>
              ))
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <TextInput
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={messages.skillPicker.searchPlaceholder}
              />
            </div>
            {searchQuery !== "" && (
              <Button
                variant="ghost"
                size="md"
                onClick={() => setSearchQuery("")}
              >
                {messages.skillPicker.clearSearch}
              </Button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto bg-surface-panel/45 px-5 py-4 sm:px-6">
          {!showingResultsStep ? (
            /* Step 1: Top-Down Archetype / Form Cards */
            <div>
              <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-primary">
                  {messages.skillPicker.step1Heading}
                </h3>
                <p className="text-xs text-ink-muted">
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
                    <SurfaceCard
                      key={option.definition.id}
                      padding="sm"
                      className={`flex flex-col justify-between transition-colors ${
                        option.isHighlighted
                          ? "border-border-brass/85 bg-accent-brass/[0.06] hover:border-border-brass-bright"
                          : "hover:border-border-brass-dim"
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          handleSelectArchetype(option.definition.id)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            handleSelectArchetype(option.definition.id);
                          }
                        }}
                        className="cursor-pointer text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-ink-primary">
                            {title}
                          </span>
                          <StatusBadge
                            variant="meta"
                            items={[String(option.skillCount)]}
                          />
                        </div>
                        {option.isHighlighted && (
                          <div className="mt-1">
                            <StatusBadge variant="highlight">
                              {messages.skillPicker.matchesProfileBadge}
                            </StatusBadge>
                          </div>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                          {desc}
                        </p>
                      </div>

                      {/* Direct 1-click subform quick links (e.g., Bear / Wolf / Wyvern) */}
                      {option.subforms.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border-hairline pt-2.5">
                          {option.subforms.map((sub) => {
                            const subLabel =
                              resolveLocalizedText(
                                sub.definition.label,
                                locale,
                              ) ?? sub.definition.id;
                            return (
                              <Button
                                key={sub.definition.id}
                                variant={
                                  sub.isHighlighted ? "secondary" : "ghost"
                                }
                                size="sm"
                                onClick={() =>
                                  handleSelectArchetype(
                                    option.definition.id,
                                    sub.definition.id,
                                  )
                                }
                                className={
                                  sub.isHighlighted
                                    ? ""
                                    : "border-border-hairline bg-surface-panel"
                                }
                              >
                                {subLabel} ({sub.skillCount})
                              </Button>
                            );
                          })}
                        </div>
                      )}
                    </SurfaceCard>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Step 2: Subform + Optional Damage Type Filter + Ranked Skill List */
            <div className="space-y-4">
              {/* Navigation & active archetype */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleResetToArchetypes}
                  >
                    {messages.skillPicker.backToArchetypes}
                  </Button>
                  {activeArchetypeLabel && (
                    <StatusBadge variant="highlight">
                      {activeArchetypeLabel}
                    </StatusBadge>
                  )}
                </div>

                <StatusBadge
                  variant="meta"
                  items={[
                    `${rankedSkills.length} ${messages.skillPicker.skillsCountSuffix}`,
                  ]}
                />
              </div>

              {/* Subform filter row (if archetype defines subforms) */}
              {activeArchetypeOption &&
                activeArchetypeOption.subforms.length > 0 && (
                  <SegmentedControl
                    ariaLabel={activeArchetypeLabel ?? messages.skillPicker.allSubforms}
                    size="sm"
                    value={selectedSubformId ?? ALL_SUBFORMS_VALUE}
                    onChange={(next) =>
                      setSelectedSubformId(
                        next === ALL_SUBFORMS_VALUE ? null : next,
                      )
                    }
                    options={[
                      {
                        value: ALL_SUBFORMS_VALUE,
                        label: `${messages.skillPicker.allSubforms} (${activeArchetypeOption.skillCount})`,
                      },
                      ...activeArchetypeOption.subforms.map((sub) => {
                        const subLabel =
                          resolveLocalizedText(sub.definition.label, locale) ??
                          sub.definition.id;
                        return {
                          value: sub.definition.id,
                          label: `${subLabel} (${sub.skillCount})`,
                          ...(sub.isHighlighted
                            ? { indicator: "brass" as const }
                            : {}),
                        };
                      }),
                    ]}
                  />
                )}

              {/* Optional Damage Type Filter Row */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/70 p-2.5">
                <span className="mr-1 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  {messages.skillPicker.damageTypeLabel}:
                </span>
                <ToggleChip
                  size="sm"
                  selected={selectedDamageType === null}
                  onToggle={() => setSelectedDamageType(null)}
                >
                  {messages.skillPicker.allDamageTypes}
                </ToggleChip>
                {DAMAGE_TYPE_FILTER_META.map((dmg) => {
                  const label =
                    resolveLocalizedText(dmg.label, locale) ?? dmg.id;
                  const isActive = selectedDamageType === dmg.id;
                  const isProfileDamage = focusTagLowerSet.has(
                    dmg.focusTagId.toLowerCase(),
                  );
                  return (
                    <ToggleChip
                      key={dmg.id}
                      size="sm"
                      selected={isActive}
                      onToggle={() =>
                        setSelectedDamageType(isActive ? null : dmg.id)
                      }
                      className={
                        !isActive && isProfileDamage
                          ? "border-border-brass/70 text-accent-brass-bright"
                          : ""
                      }
                    >
                      {label}
                    </ToggleChip>
                  );
                })}
              </div>

              {/* Ranked Skill Results */}
              {rankedSkills.length === 0 ? (
                <SurfaceCard
                  variant="empty"
                  padding="md"
                  className="p-6 text-center"
                >
                  <p className="text-sm font-medium text-ink-primary">
                    {messages.skillPicker.noResultsTitle}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {messages.skillPicker.noResultsHint}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {selectedArchetypeId !== null &&
                      selectedArchetypeId !== "all" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSelectedArchetypeId("all");
                            setSelectedSubformId(null);
                          }}
                        >
                          {messages.skillPicker.searchAllSkillsButton} (
                          {skills.length})
                        </Button>
                      )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedSubformId(null);
                        setSelectedDamageType(null);
                        setSearchQuery("");
                      }}
                    >
                      {messages.skillPicker.resetFiltersButton}
                    </Button>
                  </div>
                </SurfaceCard>
              ) : (
                <ul className="space-y-2">
                  {rankedSkills.map((entry) => {
                    const { skill } = entry;
                    const skillName =
                      resolveLocalizedText(skill.localizedName, locale) ??
                      skill.name;
                    const isCurrent = currentSkillId === skill.id;
                    const isAlreadyInBuild =
                      !isCurrent && Boolean(existingSkillIds?.has(skill.id));
                    const displayTags = getKeySkillTags(skill, 5);

                    return (
                      <li key={skill.id}>
                        <SurfaceCard
                          variant={isCurrent ? "socketed" : "default"}
                          padding="sm"
                          onClick={() => onSelectSkill(skill.id)}
                          className={`flex w-full cursor-pointer items-start justify-between gap-3.5 text-left transition-colors ${
                            isCurrent
                              ? ""
                              : entry.isProfileMatch
                                ? "border-border-brass/70 hover:border-border-brass-bright"
                                : "hover:border-border-brass-dim"
                          }`}
                        >
                          <GemIconBadge
                            gem={skill}
                            name={skillName}
                            size="md"
                            kind="skill"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <span className="text-sm font-semibold text-ink-primary">
                                {skillName}
                              </span>
                              <StatusBadge
                                variant="meta"
                                items={[getSkillTagLabel(skill.gemType, locale)]}
                              />
                              {skill.spiritReservation !== undefined &&
                                skill.spiritReservation > 0 && (
                                  <StatusBadge variant="spirit">
                                    {skill.spiritReservation}{" "}
                                    {messages.macroBoard.spiritUnit}
                                  </StatusBadge>
                                )}
                              {entry.isProfileMatch && (
                                <StatusBadge variant="highlight">
                                  {messages.skillPicker.matchesProfileBadge}
                                </StatusBadge>
                              )}
                              {isCurrent && (
                                <StatusBadge variant="socketed">
                                  {messages.skillPicker.currentSkillBadge}
                                </StatusBadge>
                              )}
                              {isAlreadyInBuild && (
                                <StatusBadge
                                  variant="meta"
                                  items={[
                                    messages.skillPicker.alreadyInBuildBadge,
                                  ]}
                                />
                              )}
                            </div>

                            {/* The keyboard also reaches terms behind the second line. */}
                            <SkillDescription
                              skill={skill}
                              locale={locale}
                              className="line-clamp-2 text-xs leading-relaxed text-ink-secondary has-[:focus-visible]:line-clamp-none"
                            />

                            <div className="flex flex-wrap items-center gap-1.5">
                              {displayTags.map((tag) => (
                                <IngameKeywordBadge
                                  key={tag}
                                  tag={tag}
                                  locale={locale}
                                  messages={messages}
                                >
                                  {getSkillTagLabel(tag, locale)}
                                </IngameKeywordBadge>
                              ))}
                              {skill.weaponRequirements.length > 0 && (
                                <StatusBadge
                                  variant="meta"
                                  items={[
                                    skill.weaponRequirements
                                      .map((weapon) => getWeaponLabel(weapon, locale))
                                      .join(", "),
                                  ]}
                                />
                              )}
                            </div>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectSkill(skill.id);
                            }}
                            className="shrink-0 self-center"
                          >
                            {messages.skillPicker.selectSkillAction}
                          </Button>
                        </SurfaceCard>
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
