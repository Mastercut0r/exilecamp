import {
  buildSkillNameIndex,
  getDisplayName,
  resolveLocalizedText,
  segmentGermanStatText,
  segmentSkillNames,
  stripStatTextMarks,
  type DescribedSkill,
  type LocalizedNamedEntity,
  type NamedSkill,
  type SkillDefinition,
  type SkillNameIndex,
  type StatTextSegment,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { createContext, Fragment, useContext, useMemo, useState, type ReactNode } from "react";
import { getUiMessages } from "../i18n/messages";
import type { GermanStatTexts } from "../i18n/stat-texts";
import type { GermanSkillTexts } from "../state/use-german-skill-texts";
import { IngameKeywordTerm, IngameKeywordText } from "./IngameKeywordTooltip";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import { InfoTrigger, type InfoTriggerTone } from "./ui";

const NO_SKILL_NAMES = buildSkillNameIndex([]);
const SkillNamesContext = createContext<SkillNameIndex>(NO_SKILL_NAMES);

/** Lets every `GameText` inside explain the skills that it names. */
export function SkillNamesProvider({
  skills,
  describedSkills,
  children,
}: {
  readonly skills: readonly SkillDefinition[];
  readonly describedSkills?: readonly DescribedSkill[];
  readonly children: ReactNode;
}) {
  const index = useMemo(
    () => buildSkillNameIndex(skills, describedSkills),
    [skills, describedSkills],
  );
  return <SkillNamesContext.Provider value={index}>{children}</SkillNamesContext.Provider>;
}

/** German skill descriptions. Missing in the English app and until they are loaded. */
export const GermanSkillTextsContext = createContext<GermanSkillTexts | undefined>(undefined);

/** Description of a skill in the chosen language, or in English if there is no certain German one. */
export function SkillDescription({
  skill,
  locale,
  className,
  isInteractive = true,
}: {
  readonly skill: SkillDefinition;
  readonly locale: SupportedLocale;
  readonly className: string;
  /** `false` inside tooltips that the pointer cannot reach. Then no term is explained. */
  readonly isInteractive?: boolean;
}) {
  const index = useContext(SkillNamesContext);
  const loadedTexts = useContext(GermanSkillTextsContext);
  // Texts that arrive later count from the next opening on, so nothing jumps while it is read.
  const [germanTexts] = useState(loadedTexts);
  const german = locale === "de" ? germanTexts?.[skill.id] : undefined;
  if (!skill.description) return null;
  return (
    <p lang={german === undefined ? "en" : undefined} className={className}>
      {!isInteractive ? (
        stripStatTextMarks(german ?? skill.description)
      ) : german === undefined ? (
        <GameText text={skill.description} locale={locale} ownSkillId={skill.id} />
      ) : (
        <GameTextSegments
          segments={segmentGermanStatText(german, skill.description, index, skill.id)}
          locale={locale}
          tone="brass"
        />
      )}
    </p>
  );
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
      <SkillDescription
        skill={skill}
        locale={locale}
        className="mt-1.5 text-xs leading-relaxed text-ink-secondary"
      />
      <SkillCoreEffectsSection
        skill={skill}
        locale={locale}
        copy={getUiMessages(locale).socketBar}
      />
    </>
  );
}

interface SkillTriggerProps {
  readonly locale: SupportedLocale;
  readonly tone?: InfoTriggerTone;
  readonly children: ReactNode;
}

function SkillTooltipTrigger({
  testId,
  entity,
  explanation,
  locale,
  tone,
  children,
}: SkillTriggerProps & {
  readonly testId: string;
  readonly entity: LocalizedNamedEntity;
  readonly explanation: ReactNode;
}) {
  const name = getDisplayName(entity, locale);
  return (
    <InfoTrigger
      inline
      tone={tone}
      dataTestId={`skill-name-trigger-${testId}`}
      tooltipTestId={`skill-name-tooltip-${testId}`}
      tooltipInteractive
      tooltipClassName="w-80 max-h-[calc(100dvh-24px)] overflow-y-auto"
      tooltipContent={
        <>
          <p className="font-display text-sm font-semibold text-accent-brass-bright">{name}</p>
          {name !== entity.name && (
            <p lang="en" className="text-[11px] text-ink-muted">
              {entity.name}
            </p>
          )}
          {explanation}
        </>
      }
    >
      {children}
    </InfoTrigger>
  );
}

/** Skill name that explains the skill. */
export function SkillNameTrigger({
  named: { skill, partName },
  locale,
  ...props
}: SkillTriggerProps & { readonly named: NamedSkill }) {
  const part =
    partName === undefined
      ? undefined
      : skill.secondarySkills?.find(({ name }) => name === partName);
  return (
    <SkillTooltipTrigger
      {...props}
      testId={skill.id}
      entity={part ?? skill}
      locale={locale}
      explanation={
        <>
          {part && (
            <p className="mt-1 text-xs text-ink-secondary">
              {getUiMessages(locale).socketBar.partOfSkillPrefix}{" "}
              {getDisplayName(skill, locale)}
            </p>
          )}
          <SkillExplanation skill={skill} locale={locale} />
        </>
      }
    />
  );
}

/** The same for a skill of which only the text is known. */
function DescribedSkillTrigger({
  described,
  locale,
  ...props
}: SkillTriggerProps & { readonly described: DescribedSkill }) {
  return (
    <SkillTooltipTrigger
      {...props}
      testId={described.name}
      entity={described}
      locale={locale}
      explanation={
        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
          <IngameKeywordText
            text={resolveLocalizedText(described.localizedDescription, locale) ?? ""}
            locale={locale}
            messages={getUiMessages(locale)}
            tone="brass"
          />
        </p>
      }
    />
  );
}

/** Name of a granted skill in the chosen language, with an explanation if there is one. */
export function GrantedSkillName({
  name,
  locale,
}: {
  readonly name: string;
  readonly locale: SupportedLocale;
}) {
  const found = useContext(SkillNamesContext).byName.get(name);
  if (!found) return <span lang="en">{name}</span>;
  return "skill" in found ? (
    <SkillNameTrigger named={found} locale={locale}>
      {getDisplayName(found.skill, locale)}
    </SkillNameTrigger>
  ) : (
    <DescribedSkillTrigger described={found} locale={locale}>
      {getDisplayName(found, locale)}
    </DescribedSkillTrigger>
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
  return (
    <GameTextSegments
      segments={segmentSkillNames(text, index, ownSkillId)}
      locale={locale}
      tone={tone}
    />
  );
}

/** German stat lines of the loaded passive tree. */
export const GermanStatTextsContext = createContext<GermanStatTexts | undefined>(undefined);

const GRANT_LINE_RE = /^Grants Skill: (.+)$/;

/**
 * Stat line of a passive in the chosen language. Takes the English line, which stays as it is if the
 * game has no certain German counterpart.
 */
export function PassiveStatText({
  stat,
  locale,
  tone = "brass",
}: {
  readonly stat: string;
  readonly locale: SupportedLocale;
  readonly tone?: InfoTriggerTone;
}) {
  const index = useContext(SkillNamesContext);
  const german = useContext(GermanStatTextsContext)?.[stat];
  if (locale === "de") {
    if (german !== undefined) {
      return (
        <GameTextSegments
          segments={segmentGermanStatText(german, stat, index)}
          locale={locale}
          tone={tone}
        />
      );
    }
    const granted = GRANT_LINE_RE.exec(stat)?.[1];
    if (granted !== undefined) {
      return (
        <>
          Gewährt Fertigkeit: <GrantedSkillName name={granted} locale={locale} />
        </>
      );
    }
  }
  return (
    <span lang="en">
      <GameText text={stat} locale={locale} tone={tone} />
    </span>
  );
}

function GameTextSegments({
  segments,
  locale,
  tone,
}: {
  readonly segments: readonly StatTextSegment[];
  readonly locale: SupportedLocale;
  readonly tone: InfoTriggerTone;
}) {
  return segments.map((segment, position) => (
    <Fragment key={position}>
      {segment.kind === "skill" ? (
        <SkillNameTrigger named={segment.named} locale={locale} tone={tone}>
          {segment.text}
        </SkillNameTrigger>
      ) : segment.kind === "describedSkill" ? (
        <DescribedSkillTrigger described={segment.described} locale={locale} tone={tone}>
          {segment.text}
        </DescribedSkillTrigger>
      ) : segment.kind === "term" ? (
        <IngameKeywordTerm
          keywordId={segment.keywordId}
          locale={locale}
          messages={getUiMessages(locale)}
          tone={tone}
        >
          {segment.text}
        </IngameKeywordTerm>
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
