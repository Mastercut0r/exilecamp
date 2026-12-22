import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

export type GemAttribute = "str" | "dex" | "int";

export type GemSocketColor =
  | "str"
  | "dex"
  | "int"
  | "strDex"
  | "strInt"
  | "dexInt"
  | "tri"
  | "neutral";

export interface GemAttributeRequirements {
  readonly reqStr: number;
  readonly reqDex: number;
  readonly reqInt: number;
  readonly isLineage?: boolean;
}

export interface GemSocketVisualProfile {
  readonly color: GemSocketColor;
  readonly attributes: readonly GemAttribute[];
  readonly isHybrid: boolean;
  readonly isLineage: boolean;
}

const GEM_SOCKET_COLOR_LABELS: Readonly<Record<GemSocketColor, LocalizedText>> =
  {
    str: { en: "Strength", de: "Stärke" },
    dex: { en: "Dexterity", de: "Geschick" },
    int: { en: "Intelligence", de: "Intelligenz" },
    strDex: { en: "Str / Dex", de: "Stä / Ges" },
    strInt: { en: "Str / Int", de: "Stä / Int" },
    dexInt: { en: "Dex / Int", de: "Ges / Int" },
    tri: { en: "Str / Dex / Int", de: "Stä / Ges / Int" },
    neutral: { en: "Neutral", de: "Neutral" },
  };

export const GEM_ICON_BASE_URL = "https://repoe-fork.github.io/poe2/" as const;

const ROMAN_STAGE_SUFFIX = /\s+(?:I|II|III|IV|V)$/i;
const PROTOCOL_PREFIX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const DDS_EXTENSION = /\.dds$/i;
const WEBP_EXTENSION = /\.webp$/i;

/**
 * Normalizes a raw RePoE icon path (`.dds` or `.webp`) into a clean relative
 * `.webp` path (e.g. `"Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp"`).
 * Rejects placeholder directories (such as `"4k/"`), absolute URLs, and path traversal.
 */
export function normalizeGemIconPath(
  rawPath: string | undefined | null,
): string | undefined {
  if (!rawPath) return undefined;

  const trimmed = rawPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (trimmed.length === 0 || PROTOCOL_PREFIX.test(trimmed)) {
    return undefined;
  }

  const segments = trimmed.split("/");
  if (
    segments.some(
      (segment) => segment.length === 0 || segment === "." || segment === "..",
    )
  ) {
    return undefined;
  }

  const webpPath = DDS_EXTENSION.test(trimmed)
    ? trimmed.replace(DDS_EXTENSION, ".webp")
    : WEBP_EXTENSION.test(trimmed)
      ? trimmed.replace(WEBP_EXTENSION, ".webp")
      : undefined;

  if (!webpPath) {
    return undefined;
  }

  const fileName = webpPath.slice(webpPath.lastIndexOf("/") + 1);
  if (fileName.length <= ".webp".length) {
    return undefined;
  }

  return webpPath;
}

/**
 * Resolves a relative gem `iconPath` (or `.dds` path) into a full CDN URL.
 * Defaults to the MIT-licensed `repoe-fork/poe2` GitHub Pages asset host.
 */
export function resolveGemIconUrl(
  iconPath: string | undefined | null,
  baseUrl: string = GEM_ICON_BASE_URL,
): string | undefined {
  const normalized = normalizeGemIconPath(iconPath);
  if (!normalized) return undefined;

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const encodedPath = normalized
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${normalizedBase}${encodedPath}`;
}

function hasPositiveRequirement(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * Derives the PoE 2 gem socket color profile from a skill or support's
 * attribute requirements (`reqStr`, `reqDex`, `reqInt`) and lineage flag.
 */
export function getGemSocketVisualProfile(
  gem: GemAttributeRequirements | undefined,
): GemSocketVisualProfile {
  if (!gem) {
    return {
      color: "neutral",
      attributes: [],
      isHybrid: false,
      isLineage: false,
    };
  }

  const hasStr = hasPositiveRequirement(gem.reqStr);
  const hasDex = hasPositiveRequirement(gem.reqDex);
  const hasInt = hasPositiveRequirement(gem.reqInt);

  const attributes: GemAttribute[] = [];
  if (hasStr) attributes.push("str");
  if (hasDex) attributes.push("dex");
  if (hasInt) attributes.push("int");

  let color: GemSocketColor = "neutral";
  if (hasStr && hasDex && hasInt) {
    color = "tri";
  } else if (hasStr && hasDex) {
    color = "strDex";
  } else if (hasStr && hasInt) {
    color = "strInt";
  } else if (hasDex && hasInt) {
    color = "dexInt";
  } else if (hasStr) {
    color = "str";
  } else if (hasDex) {
    color = "dex";
  } else if (hasInt) {
    color = "int";
  }

  return {
    color,
    attributes,
    isHybrid: attributes.length >= 2,
    isLineage: Boolean(gem.isLineage),
  };
}

export function getGemSocketColorLabel(
  color: GemSocketColor,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return resolveLocalizedText(GEM_SOCKET_COLOR_LABELS[color], locale) ?? color;
}

/**
 * Produces a concise 1–2 character monogram for circular gem sockets
 * (e.g. "Rapid Attacks I" -> "RA", "Lunar Assault" -> "LA", "Fork" -> "FO").
 */
export function getGemSocketMonogram(name: string): string {
  const cleaned = name.trim().replace(ROMAN_STAGE_SUFFIX, "").trim();
  if (cleaned.length === 0) return "?";

  const words = cleaned
    .split(/[\s\-/]+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((word) => word.length > 0);

  if (words.length === 0) return "?";
  if (words.length === 1) {
    const first = words[0] ?? "";
    return Array.from(first).slice(0, 2).join("").toUpperCase();
  }

  const firstChar = Array.from(words[0] ?? "")[0] ?? "";
  const secondChar = Array.from(words[1] ?? "")[0] ?? "";
  return `${firstChar}${secondChar}`.toUpperCase();
}
