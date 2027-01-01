import type { DescribedSkill, SkillDefinition } from "./data-types.js";
import { INGAME_GLOSSARY_TERMS } from "./ingame-keyword-terms.js";

/** What a skill name in English game text stands for. */
export interface NamedSkill {
  readonly skill: SkillDefinition;
  /** Set if the name belongs to a further skill of `skill` ("Brinerot Arc"). */
  readonly partName?: string;
}

export interface SkillNameIndex {
  /** All primary names, also single words. */
  readonly byName: ReadonlyMap<string, NamedSkill | DescribedSkill>;
  /** Names that are recognised anywhere in a text. */
  readonly pattern: RegExp | undefined;
}

export type SkillNameSegment =
  | { readonly kind: "text"; readonly text: string }
  /** Name of a skill that is not known. Terms in it mean nothing ("Ruzhan's Reckoning"). */
  | { readonly kind: "unknownSkill"; readonly text: string }
  | { readonly kind: "skill"; readonly text: string; readonly named: NamedSkill }
  | { readonly kind: "describedSkill"; readonly text: string; readonly described: DescribedSkill };

const GRANT_LINE_START = "Grants Skill: ";
const GLOSSARY_PHRASES = new Set(Object.values(INGAME_GLOSSARY_TERMS).flat());

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Names with one word ("Detonate", "Wither") are ordinary words in most texts, so only longer names
 * are recognised there. The official glossary explains some of them itself ("Buried Blade").
 */
export function buildSkillNameIndex(
  skills: readonly SkillDefinition[],
  describedSkills: readonly DescribedSkill[] = [],
): SkillNameIndex {
  const byName = new Map<string, NamedSkill | DescribedSkill>(
    describedSkills.map((described) => [described.name, described]),
  );
  for (const skill of skills) {
    // Some skills have no explanation in the PoB2 data.
    if (!skill.description || byName.has(skill.name)) continue;
    byName.set(skill.name, { skill });
  }

  const ownersByPart = new Map<string, Set<SkillDefinition>>();
  for (const skill of skills) {
    for (const { name } of skill.secondarySkills ?? []) {
      ownersByPart.set(name, (ownersByPart.get(name) ?? new Set()).add(skill));
    }
  }
  for (const [name, owners] of ownersByPart) {
    const [skill] = owners;
    // "Ice Fragments" come from several skills, so the name alone does not tell which.
    if (!skill?.description || owners.size > 1 || byName.has(name)) continue;
    byName.set(name, { skill, partName: name });
  }

  const names = [...byName.keys()]
    .filter((name) => name.includes(" ") && !GLOSSARY_PHRASES.has(name))
    .sort((a, b) => b.length - a.length || a.localeCompare(b, "en"));
  return {
    byName,
    pattern:
      names.length > 0
        ? new RegExp(
            `(?<![\\p{L}\\p{N}'])(?:${names.map(escapeRegExp).join("|")})s?(?![\\p{L}\\p{N}])`,
            "gu",
          )
        : undefined,
  };
}

function toSegment(text: string, found: NamedSkill | DescribedSkill): SkillNameSegment {
  return "skill" in found
    ? { kind: "skill", text, named: found }
    : { kind: "describedSkill", text, described: found };
}

/** Splits English game text at the skill names in it. `ownSkillId` is not linked to itself. */
export function segmentSkillNames(
  text: string,
  { byName, pattern }: SkillNameIndex,
  ownSkillId?: string,
): readonly SkillNameSegment[] {
  if (text.startsWith(GRANT_LINE_START)) {
    const name = text.slice(GRANT_LINE_START.length);
    const found = byName.get(name);
    return [
      { kind: "text", text: GRANT_LINE_START },
      found ? toSegment(name, found) : { kind: "unknownSkill", text: name },
    ];
  }

  const segments: SkillNameSegment[] = [];
  let cursor = 0;
  for (const match of pattern ? text.matchAll(pattern) : []) {
    // "Blood Boils" also names "Blood Boil".
    const found = (byName.get(match[0]) ?? byName.get(match[0].slice(0, -1)))!;
    if ("skill" in found && found.skill.id === ownSkillId) continue;
    if (match.index > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, match.index) });
    }
    segments.push(toSegment(match[0], found));
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) segments.push({ kind: "text", text: text.slice(cursor) });
  return segments;
}
