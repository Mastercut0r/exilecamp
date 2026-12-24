import type { RawGemEntry } from "./lua-ast.js";

interface RepoeGem {
  base_item?: { display_name?: string } | null;
  grants_skills?: string[] | null;
}

export function parseGermanGemNames(
  raw: string,
  gems: readonly Pick<RawGemEntry, "gemId" | "grantedEffectId">[],
): Map<string, string> {
  const entries = JSON.parse(raw) as Record<string, RepoeGem>;
  const byEffect = new Map<string, string | null>();
  for (const entry of Object.values(entries)) {
    const effect = entry.grants_skills?.[0];
    const name = entry.base_item?.display_name?.trim();
    if (!effect || !name) continue;
    const previous = byEffect.get(effect);
    // Conflicting names must stay ambiguous regardless of JSON key order.
    byEffect.set(effect, previous === undefined || previous === name ? name : null);
  }

  const names = new Map<string, string>();
  for (const { gemId, grantedEffectId } of gems) {
    const direct = entries[gemId];
    const effect = direct?.grants_skills?.[0];
    // PoB2 sometimes reuses a different item's ID (e.g. Artillery Ballista).
    const directName = !effect || effect === grantedEffectId
      ? direct?.base_item?.display_name?.trim()
      : undefined;
    const name = directName || byEffect.get(grantedEffectId);
    if (name) names.set(gemId, name);
  }
  return names;
}

export function parseGermanNotableNames(raw: string): Map<number, string> {
  const { passives } = JSON.parse(raw) as {
    passives: Record<string, { is_notable: boolean; name?: string }>;
  };
  const names = new Map<number, string>();
  for (const [id, passive] of Object.entries(passives)) {
    const name = passive.name?.trim();
    if (passive.is_notable && name) names.set(Number(id), name);
  }
  return names;
}
