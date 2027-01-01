import {
  buildSkillNameIndex,
  getDisplayName,
  segmentSkillNames,
  type NamedSkill,
  type SkillDefinition,
  type SkillNameIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { createContext, Fragment, useContext, useMemo, type ReactNode } from "react";
import { getUiMessages } from "../i18n/messages";
import { IngameKeywordText } from "./IngameKeywordTooltip";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import { InfoTrigger, type InfoTriggerTone } from "./ui";

const NO_SKILL_NAMES = buildSkillNameIndex([]);
const SkillNamesContext = createContext<SkillNameIndex>(NO_SKILL_NAMES);

/** Lets every `GameText` inside explain the skills that it names. */
export function SkillNamesProvider({
  skills,
  children,
}: {
  readonly skills: readonly SkillDefinition[];
  readonly children: ReactNode;
}) {
  const index = useMemo(() => buildSkillNameIndex(skills), [skills]);
  return <SkillNamesContext.Provider value={index}>{children}</SkillNamesContext.Provider>;
}

/** Description and core effects of a skill, with its terms explained. */
export function SkillExplanation({
  skill,
  locale,
}: {
  readonly skill: SkillDefinition;
  readonly locale: SupportedLocale;
}) {
  return (
    <>
      {skill.description && (
        // Descriptions are only available in English so far.
        <p lang="en" className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
          <GameText text={skill.description} locale={locale} ownSkillId={skill.id} />
        </p>
      )}
      <SkillCoreEffectsSection
        skill={skill}
        locale={locale}
        copy={getUiMessages(locale).socketBar}
      />
    </>
  );
}

/** Skill name that explains the skill. */
export function SkillNameTrigger({
  named: { skill, partName },
  locale,
  tone,
  children,
}: {
  readonly named: NamedSkill;
  readonly locale: SupportedLocale;
  readonly tone?: InfoTriggerTone;
  readonly children: ReactNode;
}) {
  const part =
    partName === undefined
      ? undefined
      : skill.secondarySkills?.find(({ name }) => name === partName);
  const original = part ?? skill;
  const name = getDisplayName(original, locale);
  return (
    <InfoTrigger
      inline
      tone={tone}
      dataTestId={`skill-name-trigger-${skill.id}`}
      tooltipTestId={`skill-name-tooltip-${skill.id}`}
      tooltipInteractive
      tooltipClassName="w-80 max-h-[calc(100dvh-24px)] overflow-y-auto"
      tooltipContent={
        <>
          <p className="font-display text-sm font-semibold text-accent-brass-bright">{name}</p>
          {name !== original.name && (
            <p lang="en" className="text-[11px] text-ink-muted">
              {original.name}
            </p>
          )}
          {part && (
            <p className="mt-1 text-xs text-ink-secondary">
              {getUiMessages(locale).socketBar.partOfSkillPrefix}{" "}
              {getDisplayName(skill, locale)}
            </p>
          )}
          <SkillExplanation skill={skill} locale={locale} />
        </>
      }
    >
      {children}
    </InfoTrigger>
  );
}

/**
 * English game text, e.g. a stat line of a passive or the description of a skill. Explains the
 * skills and the game terms in it.
 */
export function GameText({
  text,
  locale,
  tone = "brass",
  ownSkillId,
}: {
  readonly text: string;
  readonly locale: SupportedLocale;
  readonly tone?: InfoTriggerTone;
  /** The skill that `text` describes. */
  readonly ownSkillId?: string;
}) {
  const index = useContext(SkillNamesContext);
  return segmentSkillNames(text, index, ownSkillId).map((segment, position) => (
    <Fragment key={position}>
      {segment.kind === "skill" ? (
        <SkillNameTrigger named={segment.named} locale={locale} tone={tone}>
          {segment.text}
        </SkillNameTrigger>
      ) : segment.kind === "unknownSkill" ? (
        segment.text
      ) : (
        <IngameKeywordText
          text={segment.text}
          locale={locale}
          textLocale="en"
          messages={getUiMessages(locale)}
          tone={tone}
        />
      )}
    </Fragment>
  ));
}
