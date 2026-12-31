import type { RawGemEntry } from "./lua-ast.js";
import { stripPoeStatMarkup } from "./stat-translator.js";

interface RepoeGem {
  base_item?: { display_name?: string } | null;
  grants_skills?: string[] | null;
  support_text?: string | null;
}

export function cleanSupportDescriptionText(raw: string): string {
  return stripPoeStatMarkup(raw)
    // Handle rare malformed upstream GGG markup missing a leading `[` (e.g. `Minion|Kreaturen]`)
    .replace(/\b[A-Za-z0-9_]+\|([^\]]+)\]/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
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

/** Removes placeholders for runtime names (e.g. `Command: {0}`). */
export function cleanSkillDisplayName(raw: string): string {
  return raw.replace(/:?\s*\{\d+\}/g, "").trim();
}

/** German display names of active skills, keyed by granted effect ID. */
export function parseGermanSkillNames(raw: string): Map<string, string> {
  const entries = JSON.parse(raw) as Record<
    string,
    { active_skill?: { display_name?: string | null } | null }
  >;
  const names = new Map<string, string>();
  for (const [effectId, entry] of Object.entries(entries)) {
    const name = cleanSkillDisplayName(entry.active_skill?.display_name ?? "");
    if (name) names.set(effectId, name);
  }
  return names;
}

export function parseGermanSupportDescriptions(
  raw: string,
  gems: readonly Pick<RawGemEntry, "gemId" | "grantedEffectId">[],
): Map<string, string> {
  const entries = JSON.parse(raw) as Record<string, RepoeGem>;
  const byEffect = new Map<string, string | null>();
  for (const entry of Object.values(entries)) {
    const effect = entry.grants_skills?.[0];
    const text = entry.support_text ? cleanSupportDescriptionText(entry.support_text) : "";
    if (!effect || !text) continue;
    const previous = byEffect.get(effect);
    byEffect.set(effect, previous === undefined || previous === text ? text : null);
  }

  const descriptions = new Map<string, string>();
  for (const { gemId, grantedEffectId } of gems) {
    const direct = entries[gemId];
    const effect = direct?.grants_skills?.[0];
    const directText = !effect || effect === grantedEffectId
      ? (direct?.support_text ? cleanSupportDescriptionText(direct.support_text) : undefined)
      : undefined;
    const text = directText || byEffect.get(grantedEffectId);
    if (text) descriptions.set(gemId, text);
  }
  return descriptions;
}

/** German names of all passive nodes, keyed by node ID. */
export function parseGermanPassiveNames(raw: string): Map<number, string> {
  const { passives } = JSON.parse(raw) as {
    passives: Record<string, { name?: string }>;
  };
  const names = new Map<number, string>();
  for (const [id, passive] of Object.entries(passives)) {
    const name = passive.name?.trim();
    if (name) names.set(Number(id), name);
  }
  return names;
}
