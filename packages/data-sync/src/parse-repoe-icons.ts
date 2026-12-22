import { normalizeGemIconPath } from "@poe2-planner/domain";

interface RawRepoeSkillGemEntry {
  readonly base_item?: {
    readonly id?: string;
    readonly release_state?: string;
  } | null;
  readonly grants_skills?: readonly string[] | null;
  readonly icon_dds_file?: string | null;
}

interface RawRepoeBaseItemEntry {
  readonly visual_identity?: {
    readonly dds_file?: string | null;
  } | null;
}

export interface GemIconLookup {
  readonly byGemId: ReadonlyMap<string, string>;
  readonly byPrimaryGrantedEffectId: ReadonlyMap<string, string>;
  readonly byGrantedEffectId: ReadonlyMap<string, string>;
}

/**
 * Parses `repoe-fork/poe2` `data/skill_gems.json` (plus optional `data/base_items.json`
 * fallback for Lineage support gems whose `icon_dds_file` is `"4k/"`) into a
 * deterministic lookup table of normalized relative `.webp` icon paths.
 */
export function parseRepoeGemIcons(
  skillGemsRaw: string,
  baseItemsRaw?: string,
): GemIconLookup {
  const skillGems = JSON.parse(skillGemsRaw) as Record<
    string,
    RawRepoeSkillGemEntry | undefined
  >;
  const baseItems = baseItemsRaw
    ? (JSON.parse(baseItemsRaw) as Record<
        string,
        RawRepoeBaseItemEntry | undefined
      >)
    : undefined;

  // Deterministic ordering: released gems first, then lexicographical key order.
  const sortedEntries = Object.entries(skillGems).sort(
    ([keyA, entryA], [keyB, entryB]) => {
      const releasedA = entryA?.base_item?.release_state === "released" ? 0 : 1;
      const releasedB = entryB?.base_item?.release_state === "released" ? 0 : 1;
      if (releasedA !== releasedB) return releasedA - releasedB;
      return keyA.localeCompare(keyB);
    },
  );

  const byGemId = new Map<string, string>();
  const byPrimaryGrantedEffectId = new Map<string, string>();
  const byGrantedEffectId = new Map<string, string>();

  for (const [repoeKey, entry] of sortedEntries) {
    if (!entry) continue;

    const baseItemKey = entry.base_item?.id ?? repoeKey;
    const iconPath =
      normalizeGemIconPath(entry.icon_dds_file) ??
      normalizeGemIconPath(baseItems?.[repoeKey]?.visual_identity?.dds_file) ??
      normalizeGemIconPath(baseItems?.[baseItemKey]?.visual_identity?.dds_file);

    if (!iconPath) continue;

    if (!byGemId.has(repoeKey)) {
      byGemId.set(repoeKey, iconPath);
    }
    if (entry.base_item?.id && !byGemId.has(entry.base_item.id)) {
      byGemId.set(entry.base_item.id, iconPath);
    }

    const grantedSkills = entry.grants_skills ?? [];
    for (let i = 0; i < grantedSkills.length; i += 1) {
      const grantedEffectId = grantedSkills[i];
      if (!grantedEffectId) continue;

      if (i === 0 && !byPrimaryGrantedEffectId.has(grantedEffectId)) {
        byPrimaryGrantedEffectId.set(grantedEffectId, iconPath);
      }
      if (!byGrantedEffectId.has(grantedEffectId)) {
        byGrantedEffectId.set(grantedEffectId, iconPath);
      }
    }
  }

  return {
    byGemId,
    byPrimaryGrantedEffectId,
    byGrantedEffectId,
  };
}

/**
 * Resolves the normalized `.webp` icon path for a PoB2 gem entry.
 * Prefers exact `gemId`, then primary `grants_skills[0]`, then any `grants_skills` entry.
 */
export function resolveGemIconPath(
  lookup: GemIconLookup | undefined,
  gem: { readonly gemId: string; readonly grantedEffectId: string },
): string | undefined {
  if (!lookup) return undefined;
  return (
    lookup.byGemId.get(gem.gemId) ??
    lookup.byPrimaryGrantedEffectId.get(gem.grantedEffectId) ??
    lookup.byGrantedEffectId.get(gem.grantedEffectId)
  );
}
