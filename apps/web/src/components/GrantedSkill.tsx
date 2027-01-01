import {
  getDisplayName,
  type PassiveTreeIndex,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { getUiMessages } from "../i18n/messages";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import { InfoTrigger } from "./ui";

const LINE_START = "Grants Skill: ";

/** Skills by the whole stat line that grants them ("Grants Skill: Apocalypse"). */
const GrantedSkillsContext = createContext<ReadonlyMap<string, SkillDefinition>>(new Map());

export interface GrantedSkillsProviderProps {
  /** Missing while the tree is not loaded. The lines then stay plain text. */
  readonly tree: PassiveTreeIndex | undefined;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly children: ReactNode;
}

/** Lets all notables inside, and their tooltips, explain the skills that they grant. */
export function GrantedSkillsProvider({
  tree,
  skillsById,
  children,
}: GrantedSkillsProviderProps) {
  const skillByLine = useMemo(
    () =>
      new Map(
        Object.entries(tree?.dataset.grantedSkills ?? {}).flatMap(([line, id]) => {
          const skill = skillsById.get(id);
          return skill ? [[line, skill] as const] : [];
        }),
      ),
    [tree, skillsById],
  );
  return (
    <GrantedSkillsContext.Provider value={skillByLine}>{children}</GrantedSkillsContext.Provider>
  );
}

/** Skill name that explains the skill. */
export function GrantedSkillTrigger({
  skill,
  locale,
  children,
}: {
  readonly skill: SkillDefinition;
  readonly locale: SupportedLocale;
  readonly children: ReactNode;
}) {
  const name = getDisplayName(skill, locale);
  return (
    <InfoTrigger
      inline
      dataTestId={`granted-skill-trigger-${skill.id}`}
      tooltipTestId={`granted-skill-tooltip-${skill.id}`}
      tooltipInteractive
      tooltipClassName="w-80 max-h-[calc(100dvh-24px)] overflow-y-auto"
      tooltipContent={
        <div className="text-xs leading-relaxed text-ink-primary">
          <p className="font-display text-sm font-semibold text-accent-brass-bright">{name}</p>
          {name !== skill.name && (
            <p lang="en" className="text-[11px] text-ink-muted">
              {skill.name}
            </p>
          )}
          {/* Descriptions are only available in English so far. */}
          <p lang="en" className="mt-1.5">
            {skill.description}
          </p>
          <SkillCoreEffectsSection
            skill={skill}
            locale={locale}
            copy={getUiMessages(locale).socketBar}
          />
        </div>
      }
    >
      {children}
    </InfoTrigger>
  );
}

/** A stat line of a notable. Explains the skill if the line grants one, else shows `children`. */
export function GrantedSkillLine({
  stat,
  locale,
  children,
}: {
  readonly stat: string;
  readonly locale: SupportedLocale;
  readonly children: ReactNode;
}) {
  const skill = useContext(GrantedSkillsContext).get(stat);
  if (!skill || !stat.startsWith(LINE_START)) return children;
  return (
    <>
      {LINE_START}
      <GrantedSkillTrigger skill={skill} locale={locale}>
        {stat.slice(LINE_START.length)}
      </GrantedSkillTrigger>
    </>
  );
}
