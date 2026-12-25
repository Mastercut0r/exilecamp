import skills from "../../../../data/generated/skills.json";
import supports from "../../../../data/generated/supports.json";
import type { NormalizedCase } from "./schema.js";
import type { parsePobXml, PobGem } from "./pob-xml.js";

const catalog = [
  ...skills.skills.map(gem => ({ ...gem, kind: "skills" as const })),
  ...supports.supports.map(gem => ({ ...gem, kind: "supports" as const })),
];
type Entry = typeof catalog[number];
type Observation = NormalizedCase["observed"];

function normalize(name: string) {
  // Roman numerals distinguish separate gems. The XML level is a different quantity.
  return name.normalize("NFKC").replace(/[‘’]/g, "'").trim().replace(/\s+/g, " ").toLowerCase();
}

function index(key: (entry: Entry) => string) {
  const map = new Map<string, Entry[]>();
  for (const entry of catalog) {
    const value = key(entry);
    const entries = map.get(value) ?? [];
    entries.push(entry);
    map.set(value, entries);
  }
  return (value?: string) => value ? map.get(value) : undefined;
}

const variant = index(entry => entry.id);
const effect = index(entry => entry.grantedEffectId);
const metadata = index(entry => entry.gemId);
const byName = index(entry => normalize(entry.name));
const byBase = index(entry => normalize(entry.name).replace(/ (i|ii|iii|iv|v)$/, ""));

function match(gem: PobGem) {
  const ids = [variant(gem.variantId), effect(gem.skillId), metadata(gem.gemId)]
    .filter((hits): hits is Entry[] => !!hits);
  const candidates = ids.length ? ids.reduce((a, b) => a.filter(entry => b.includes(entry))) : [];
  if (ids.length && !candidates.length) return { ambiguous: ids.flat() };
  if (candidates.length === 1) return { entry: candidates[0] };
  const name = normalize(gem.nameSpec ?? "");
  const names = byName(name) ?? [];
  if (names.length === 1 && (!ids.length || candidates.includes(names[0]!))) return { entry: names[0] };
  if (ids.length || names.length) return { ambiguous: ids.length ? candidates : names };
  const tiers = byBase(name);
  if (tiers && tiers.length > 1) return { ambiguous: tiers };
  return {};
}

export function counters() {
  return {
    skills: { matched: 0, total: 0 },
    supports: { matched: 0, total: 0 },
    unclassified: 0,
    unknown: 0,
    ambiguous: 0,
  };
}

// A secondary socket can contain an active skill. Position alone cannot prove support status.
function unresolvedKind(gem: PobGem, candidates: Entry[] | undefined, socket: number) {
  if (candidates) {
    const kind = candidates[0]?.kind;
    return candidates.every(entry => entry.kind === kind) ? kind : undefined;
  }
  if (gem.skillId?.startsWith("Support") || gem.gemId?.includes("/SupportGem")) return "supports";
  if (gem.gemId?.includes("/SkillGem") || socket === 1) return "skills";
  return undefined;
}

export function mapGroups(groups: ReturnType<typeof parsePobXml>["groups"]) {
  const counts = counters();
  const unresolved: NormalizedCase["derived"]["unresolved"] = [];
  const mapped = groups.map((group, i) => {
    const groupId = i + 1;
    const links: Observation["groups"][number]["links"] = [];
    const entries = group.gems.map(match);
    const first = entries[0]?.entry;
    const gems = group.gems.map((gem, j) => {
      const socket = j + 1;
      const { entry, ambiguous } = entries[j]!;
      const reason = ambiguous ? "ambiguous" : "unknown";
      if (!entry) unresolved.push({ groupId, socket, reason });
      if (group.enabled && gem.enabled) {
        const kind = entry?.kind ?? unresolvedKind(gem, ambiguous, socket);
        if (kind) counts[kind].total++;
        else counts.unclassified++;
        if (entry) counts[entry.kind].matched++;
        else counts[reason]++;
      }
      if (j && first?.kind === "skills") {
        if (entry?.kind === "supports") links.push({ from: socket, to: 1, kind: "supports" });
        if (entry?.kind === "skills" && first.skillTypes.some(type => type === "TriggersOtherSkill")) {
          links.push({ from: 1, to: socket, kind: "triggers" });
        }
      }
      return entry ? { socket, enabled: gem.enabled, id: entry.id, name: entry.name }
        : { socket, enabled: gem.enabled };
    });
    return { groupId, enabled: group.enabled, gems, links };
  });
  return { groups: mapped, unresolved, counts };
}
