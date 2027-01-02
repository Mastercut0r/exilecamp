import {
  evaluateBoardMechanics,
  evaluateBuildProfileGoalEvidence,
  getDisplayName,
  getFocusTagLabel,
  getMechanicTagsForFocusTag,
  getWeaponLabel,
  resolveLocalizedText,
  type BoardMechanicFinding,
  type BuildPlan,
  type BuildProfileUpdate,
  type ComboMechanicSource,
  type MechanicTag,
  type ProfileGoalSource,
  type ProfilePlausibilityCatalogIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, type ComponentProps, type ReactNode } from "react";
import { POE2_PROFILE_RULES } from "virtual:poe2-profile-rules";
import { formatMechanicChoice, getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { BoardCoach } from "./BoardCoach";
import { ChargeNotes } from "./ChargeNotes";
import { scrollElementIntoViewBelowHeader } from "./scroll-below-header";
import { Button, Callout, StatusBadge, SurfaceCard } from "./ui";

function Breakdown({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children?: ReactNode;
}) {
  const heading = (
    <>
      <strong className="font-display text-sm text-accent-brass-bright">
        {title}
      </strong>
      <span
        className="mt-1 block text-xs text-ink-secondary"
        aria-live="polite"
      >
        {summary}
      </span>
    </>
  );
  return (
    <SurfaceCard
      padding="sm"
      className="min-w-0 text-xs leading-relaxed [overflow-wrap:anywhere]"
    >
      {children ? (
        <details>
          <summary className="cursor-pointer marker:text-accent-brass">
            {heading}
          </summary>
          <ul className="mt-3 space-y-2">{children}</ul>
        </details>
      ) : (
        heading
      )}
    </SurfaceCard>
  );
}

export function BoardAssessment({
  onUpdateProfile,
  onGoToProfile,
  onPickSkill,
  build,
  catalog,
  locale,
  messages,
}: {
  onUpdateProfile?: (patch: BuildProfileUpdate) => void;
  onGoToProfile?: () => void;
  onPickSkill: () => void;
  build: BuildPlan;
  catalog: ProfilePlausibilityCatalogIndex;
  locale: SupportedLocale;
  messages: UiMessages;
}) {
  const { goals } = useMemo(
    () => evaluateBuildProfileGoalEvidence({ buildPlan: build, catalog }),
    [build, catalog],
  );
  const { findings, links, chargeGains } = useMemo(
    () =>
      evaluateBoardMechanics({
        buildPlan: build,
        catalog,
        profileRules: POE2_PROFILE_RULES,
      }),
    [build, catalog],
  );
  const m = messages.boardAssessment;
  const overview = messages.profile.overview;
  const tag = (id: string) => getFocusTagLabel(id, locale);
  const mechanic = (id: MechanicTag) => getMechanicLabel(id, locale);
  const passiveOrigin = ({ planned }: { readonly planned?: true }) =>
    planned ? overview.ascendancySource : overview.treeSource;
  const chargeNotes = (
    mechanics: readonly MechanicTag[],
    role: ComponentProps<typeof ChargeNotes>["role"],
  ) => <ChargeNotes {...{ mechanics, role, chargeGains, locale, messages }} />;
  function name(id: string, support = false) {
    const gem = support
      ? catalog.supportsById.get(id)
      : catalog.skillsById.get(id);
    return gem
      ? (resolveLocalizedText(gem.localizedName, locale) ?? gem.name)
      : id;
  }
  function slot(id: string) {
    const index = build.skillSlots.findIndex((s) => s.id === id);
    const skillId = build.skillSlots[index]?.skillId;
    if (!skillId) return null;
    const label = name(skillId) + " · " + m.slot + " " + (index + 1);
    return (
      <Button
        size="sm"
        variant="ghost"
        className="min-h-7 h-auto! max-w-full whitespace-normal! text-left"
        aria-label={m.jump + " · " + label}
        onClick={() => {
          const card = document.getElementById("board-slot-" + id);
          if (!card) return;
          card.focus({ preventScroll: true });
          scrollElementIntoViewBelowHeader(card, { block: "start", gapPx: 12 });
        }}
      >
        ↳ {label}
      </Button>
    );
  }
  function participant(id: string, sources: readonly ComboMechanicSource[]) {
    return (
      <>
        {slot(id)}
        {sources.map(
          (item, i) =>
            item.kind !== "skill" && (
              <span key={i}>
                {" "}
                +{" "}
                {item.kind === "support"
                  ? name(item.supportId, true)
                  : name(item.skillId)}
              </span>
            ),
        )}
      </>
    );
  }
  function source(s: ProfileGoalSource) {
    if (s.kind === "passive")
      return [passiveOrigin(s), getDisplayName(s, locale), overview.trigger[s.condition]].join(" · ");
    return (
      <>
        {slot(s.slotId)}{" "}
        {[
          s.kind === "socketedSkill" &&
            m.socketedSkill + " · " + name(s.skillId),
          s.kind === "support" && name(s.supportId, true),
          s.mechanic && mechanic(s.mechanic),
          s.kind === "support" &&
            s.triggerMechanics.length > 0 &&
            m.requires + " " + s.triggerMechanics.map(mechanic).join(", "),
          s.condition && m[s.condition],
        ]
          .filter(Boolean)
          .join(" · ")}
      </>
    );
  }
  function explain(f: BoardMechanicFinding) {
    switch (f.code) {
      case "unknownGem":
        return (
          <>
            {slot(f.slotId)} {m[f.source]} · {f.gemId} · {m.absent}
          </>
        );
      case "socketedTrigger":
        return (
          <>
            {slot(f.host.slotId)} →{" "}
            {f.socketedSkillIds.map((id) => name(id)).join(", ")} · {m.trigger}
          </>
        );
      case "incompatibleMainAttack":
        return (
          <>
            {slot(f.attack.slotId)} {m.excludes} {tag(f.form)} (
            {[
              ...f.otherForms.map(tag),
              ...f.weaponRequirements.map((weapon) => getWeaponLabel(weapon, locale)),
            ].join(", ")}).
            {onGoToProfile && (
              <div>
                <Button size="sm" onClick={onGoToProfile}>
                  {messages.navigation.editProfileButton}
                </Button>
              </div>
            )}
          </>
        );
      case "manualFormSwitch":
        return (
          <>
            {slot(f.setup.slotId)} → {slot(f.attack.slotId)}
            <p>{m.switch}</p>
            {f.exposureElements.map((element) => (
              <p key={element}>
                {mechanic("Exposure")} · {tag(element)}
              </p>
            ))}
            {f.exposureSupports.map((s) => (
              <p key={s.supportId}>
                {name(s.supportId, true)} · {m.requires} {tag(s.trigger)}
              </p>
            ))}
          </>
        );
      case "passiveTrigger":
      case "missingSource":
        return (
          <>
            <strong>
              {f.code === "passiveTrigger"
                ? [
                    mechanic(f.mechanic),
                    passiveOrigin(f.passive),
                    getDisplayName(f.passive, locale),
                    overview.trigger[f.passive.trigger],
                  ].join(" · ")
                : (f.kind === "open"
                    ? messages.comboOverview.slotMissingPrefix
                    : m.optional) +
                  ": " +
                  formatMechanicChoice(f.mechanics, locale)}
            </strong>
            {f.code === "passiveTrigger"
              ? chargeNotes([f.mechanic], "gained")
              : chargeNotes(f.mechanics, "missing")}
            {f.consumers.map((consumer) => (
              <div key={consumer.slotId}>
                {participant(consumer.slotId, consumer.sources)}
                <p>{resolveLocalizedText(consumer.usageSummary, locale)}</p>
              </div>
            ))}
            {f.code === "missingSource" && (
              <>
                <p>{m.checkSource}</p>
                <Button size="sm" onClick={onPickSkill}>
                  {m.pick}
                </Button>
              </>
            )}
          </>
        );
    }
  }
  const counts = (kinds: readonly (keyof typeof m)[]) =>
    [...new Set(kinds)]
      .map((k) => m[k] + " " + kinds.filter((kind) => kind === k).length)
      .join(" · ");
  const summary = [
    counts(findings.map((f) => f.kind)),
    links.length && m.links + " " + links.length,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      className="mb-4 grid items-start gap-3 md:grid-cols-2"
      data-testid="board-assessment"
    >
      <Breakdown
        title={m.goals}
        summary={counts(goals.map((g) => g.status)) || m.noGoals}
      >
        {goals.length > 0 && (
          <>
            {goals.map((g) => (
              <li
                key={g.tagId}
                className="border-t border-border-hairline pt-2"
              >
                <strong>{tag(g.tagId)}</strong>{" "}
                {g.primary && (
                  <StatusBadge variant="highlight">{m.primary}</StatusBadge>
                )}
                <span
                  className={
                    g.status === "evidenced"
                      ? "text-accent-jade"
                      : "text-ink-secondary"
                  }
                >
                  {" "}
                  · {m[g.status]}
                </span>
                {g.reason !== "skillMatch" &&
                  g.reason !== "conditionalSource" && (
                    <p className="text-ink-secondary">{m[g.reason]}</p>
                  )}
                {!g.sources.length && chargeNotes(getMechanicTagsForFocusTag(g.tagId), "missing")}
                {g.sources.map((s, i) => (
                  <div className="text-ink-secondary" key={i}>
                    {source(s)}
                  </div>
                ))}
              </li>
            ))}
            {goals.some((g) => g.status === "open") && (
              <li className="flex flex-wrap gap-2">
                <Button size="sm" onClick={onPickSkill}>
                  {m.pick}
                </Button>
                {onGoToProfile && (
                  <Button size="sm" variant="ghost" onClick={onGoToProfile}>
                    {messages.navigation.editProfileButton}
                  </Button>
                )}
              </li>
            )}
            {onUpdateProfile && (
              <BoardCoach
                build={build}
                catalog={catalog}
                locale={locale}
                messages={messages}
                unresolved={goals
                  .filter((g) => g.status === "open")
                  .map((g) => g.tagId)}
                conflicts={findings.flatMap((f) =>
                  f.code === "incompatibleMainAttack" ? [f.form] : [],
                )}
                onUpdate={onUpdateProfile}
              />
            )}
          </>
        )}
      </Breakdown>
      <Breakdown
        title={m.mechanics}
        summary={
          summary ||
          (build.skillSlots.some((s) => s.skillId) ? m.quiet : m.empty)
        }
      >
        {summary && (
          <>
            {findings.map((f, i) => (
              <li key={i}>
                <Callout
                  tone={
                    f.kind === "conflict"
                      ? "crimson"
                      : f.kind === "open"
                        ? "brass"
                        : f.kind === "met"
                          ? "jade"
                          : "frost"
                  }
                  title={m[f.kind]}
                >
                  {explain(f)}
                </Callout>
              </li>
            ))}
            {links.map((link, i) => (
              <li key={i}>
                <Callout tone="jade" title={mechanic(link.mechanic)}>
                  {slot(link.producerSlotId)} → {slot(link.consumerSlotId)}
                  <p>
                    {resolveLocalizedText(link.consumerUsageSummary, locale)}{" "}
                    {m.possible}
                  </p>
                  {chargeNotes([link.mechanic], "gained")}
                </Callout>
              </li>
            ))}
          </>
        )}
      </Breakdown>
    </div>
  );
}
