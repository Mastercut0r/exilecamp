import type { PassiveClassVariant, PassiveNode } from "./data-types.js";

function findClassVariant(
  variants: Readonly<Record<string, PassiveClassVariant>>,
  className: string,
): PassiveClassVariant | undefined {
  const direct = variants[className];
  if (direct) return direct;

  const normalized = className.trim().toLowerCase();
  if (!normalized) return undefined;

  for (const [key, variant] of Object.entries(variants)) {
    if (key.toLowerCase() === normalized) {
      return variant;
    }
  }
  return undefined;
}

/**
 * Resolves a passive node's effective name, localizedName, and stats for a
 * given character class when `classVariants` overrides exist.
 */
export function resolvePassiveNodeForClass<
  T extends Pick<PassiveNode, "name" | "localizedName" | "stats" | "iconFile" | "classVariants">,
>(
  node: T,
  className?: string,
): T {
  if (!className || !node.classVariants) return node;

  const variant = findClassVariant(node.classVariants, className);
  if (!variant) return node;

  const nameChanged = variant.name !== undefined && variant.name !== node.name;
  const resolvedLocalizedName =
    variant.localizedName !== undefined
      ? variant.localizedName
      : nameChanged && node.localizedName !== undefined
        ? { en: variant.name! }
        : node.localizedName;

  return {
    ...node,
    ...(variant.name !== undefined ? { name: variant.name } : {}),
    ...(resolvedLocalizedName !== undefined
      ? { localizedName: resolvedLocalizedName }
      : {}),
    ...(variant.stats !== undefined ? { stats: variant.stats } : {}),
    ...(variant.iconFile !== undefined ? { iconFile: variant.iconFile } : {}),
  };
}
