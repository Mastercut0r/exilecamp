import {
  analyzeMacroCombos, buildSkillLevelIndex, exploreCompatibleSupports,
  type BuildPlan, type GeneratedSkillLevelsDataset, type GeneratedTreeDataset, type SkillDefinition, type SkillRole, type SupportDefinition,
} from "@poe2-planner/domain";
import skillData from "../../../../data/generated/skills.json";
import supportData from "../../../../data/generated/supports.json";
import levelData from "../../../../data/generated/skill-levels.json";
import tree from "../../../../data/generated/tree.json";

const skills = skillData.skills as SkillDefinition[];
const passives = (tree as unknown as GeneratedTreeDataset).nodes;
const supports = supportData.supports as SupportDefinition[];
const skillsById = new Map(skills.map(s => [s.id, s]));
const supportsById = new Map(supports.map(s => [s.id, s]));
const skillLevels = buildSkillLevelIndex(levelData as unknown as GeneratedSkillLevelsDataset);
const TOP = [5, 10, 20] as const;

const familyKey = (support: SupportDefinition) => support.gemFamily || support.id;

// The app's view of a slot before its first support: everything else in the plan stays,
// so the observed supports of the slot cannot lift their own rank.
function rankSlot(plan: BuildPlan, slotId: string) {
  const slot = plan.skillSlots.find(s => s.id === slotId);
  const skill = slot && skillsById.get(slot.skillId ?? "");
  const variant = slot?.variants[0];
  if (!slot || !skill || !variant?.supportIds.length) return [];
  const empty = { ...plan, skillSlots: plan.skillSlots.map(s =>
    s === slot ? { ...slot, variants: [{ ...variant, supportIds: [] }] } : s) };
  const combos = analyzeMacroCombos(empty, { skills, supports, passives }, { maxSkillSuggestions: 0, maxSupportSuggestions: 0 });
  const { groups } = exploreCompatibleSupports(skill, slot.role, supports, {
    socketedActiveSkills: (variant.socketedSkillIds ?? []).flatMap(id => skillsById.get(id) ?? []),
    missingMechanics: combos.missingMechanics,
    focusTags: plan.focusTags, buildProducedMechanics: combos.producedMechanics, skillLevels,
    buildContext: { plan: empty, currentSlotId: slotId, skillsById },
  });
  const offered = groups.map(g => g.gemFamily || g.variants[0]!.support.id);
  const observed = variant.supportIds.flatMap(id => supportsById.get(id) ?? []);
  return [{ slotId, role: slot.role, offered, picks: observed.map(support => ({
    family: familyKey(support), lineage: support.isLineage, rank: offered.indexOf(familyKey(support)) + 1,
  })) }];
}

export const rankPlan = (plan: BuildPlan) => plan.skillSlots.flatMap(slot => rankSlot(plan, slot.id));

type RankedCase = { caseId: string; slots: ReturnType<typeof rankPlan> };
type Placed = { role: SkillRole; offered: number; rank: number; popularity: number };

// Rank of a family when sorting by the number of other cases using it. Ties share their middle rank.
function popularityRank(family: string, offered: string[], uses: Map<string, Set<string>>, caseId: string) {
  const count = (key: string) => {
    const cases = uses.get(key);
    return cases ? cases.size - (cases.has(caseId) ? 1 : 0) : 0;
  };
  const own = count(family);
  const counts = offered.map(count);
  return counts.filter(n => n > own).length + (counts.filter(n => n === own).length + 1) / 2;
}

const round = (value: number) => Math.round(value * 1000) / 1000;
const mean = (values: number[]) => values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length ? (sorted[Math.ceil(middle) - 1]! + sorted[Math.floor(middle)]!) / 2 : null;
}

function metrics(rows: Placed[], rank: (row: Placed) => number) {
  return {
    medianRank: median(rows.map(rank)),
    // 0 is the first place of the offered list, 1 the last and 0.5 the expected value of a random order.
    position: mean(rows.map(row => row.offered > 1 ? (rank(row) - 1) / (row.offered - 1) : 0)),
    top: Object.fromEntries(TOP.map(n => [n, mean(rows.map(row => rank(row) <= n ? 1 : 0))])),
  };
}

function score(rows: Placed[]) {
  return {
    supports: rows.length, medianOffered: median(rows.map(row => row.offered)),
    ranking: metrics(rows, row => row.rank), popularity: metrics(rows, row => row.popularity),
    random: Object.fromEntries(TOP.map(n => [n, mean(rows.map(row => Math.min(1, n / row.offered)))])),
  };
}

// The support furthest behind per family, so that one habit cannot fill the whole list.
function deviations(cases: RankedCase[]) {
  const found = cases.flatMap(({ caseId, slots }) => slots.flatMap(({ slotId, offered, picks }) =>
    picks.flatMap(({ family, lineage, rank }, i) => lineage || !rank || offered.length < 2 ? [] : [{
      family, position: (rank - 1) / (offered.length - 1),
      place: { caseId, slotId, support: i + 1, rank, offered: offered.length },
    }])));
  // Stable sort: equal positions keep case and slot order.
  found.sort((a, b) => b.position - a.position || b.place.offered - a.place.offered);
  const families = new Set<string>();
  return found.filter(({ family }) => !families.has(family) && families.add(family))
    .slice(0, 10).map(({ place }) => place);
}

/** Where the supports of real builds stand in our list. A cross-check, not a target value. */
export function summarizeRanking(cases: RankedCase[]) {
  const uses = new Map<string, Set<string>>();
  const picks = cases.flatMap(({ caseId, slots }) => slots.flatMap(({ role, offered, picks }) =>
    picks.map(pick => ({ ...pick, caseId, role, offered }))));
  const regular = picks.filter(p => !p.lineage);
  for (const { family, caseId } of regular) uses.set(family, (uses.get(family) ?? new Set()).add(caseId));
  const placed = regular.filter(p => p.rank > 0).map(({ family, caseId, role, offered, rank }): Placed =>
    ({ role, rank, offered: offered.length, popularity: popularityRank(family, offered, uses, caseId) }));
  const roles = [...new Set(placed.map(p => p.role))].sort();
  return {
    // Lineage supports are hidden in the app by default and therefore have no rank.
    lineage: picks.length - regular.length, notOffered: regular.length - placed.length,
    all: score(placed),
    roles: Object.fromEntries(roles.map(role => [role, score(placed.filter(p => p.role === role))])),
    deviations: deviations(cases),
  };
}
