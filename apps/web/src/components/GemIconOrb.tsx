import {
  getGemSocketMonogram,
  getGemSocketVisualProfile,
  resolveGemIconUrl,
  type GemAttributeRequirements,
  type GemSocketColor,
} from "@poe2-planner/domain";
import { useCallback, useState, type CSSProperties } from "react";

export interface GemColorTheme {
  readonly orbBackground: string;
  readonly bezelRingClass: string;
  readonly dotClass: string;
  readonly chipClass: string;
  readonly chipActiveClass: string;
  readonly badgeClass: string;
}

export const GEM_COLOR_THEMES: Readonly<Record<GemSocketColor, GemColorTheme>> =
  {
    str: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #fda4af 0%, #ef4444 34%, #991b1b 74%, #450a0a 100%)",
      bezelRingClass:
        "border-rose-400/85 shadow-[0_0_12px_rgba(244,63,94,0.45),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]",
      chipClass:
        "border-accent-crimson/35 bg-[#291413] text-[#f5d5d2] hover:border-accent-crimson/70 hover:bg-[#351918]",
      chipActiveClass: "border-accent-crimson bg-[#3c1b1a] text-ink-primary",
      badgeClass: "bg-accent-crimson/[0.16] text-[#f09b95]",
    },
    dex: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #a7f3d0 0%, #10b981 36%, #047857 74%, #022c22 100%)",
      bezelRingClass:
        "border-emerald-400/85 shadow-[0_0_12px_rgba(16,185,129,0.45),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-accent-jade shadow-[0_0_6px_rgba(94,194,133,0.75)]",
      chipClass:
        "border-accent-jade/35 bg-[#122219] text-[#cdeed9] hover:border-accent-jade/70 hover:bg-[#172e21]",
      chipActiveClass: "border-accent-jade bg-[#1b3626] text-ink-primary",
      badgeClass: "bg-accent-jade/[0.16] text-[#8be0ac]",
    },
    int: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #bae6fd 0%, #38bdf8 34%, #1d4ed8 74%, #172554 100%)",
      bezelRingClass:
        "border-sky-400/85 shadow-[0_0_12px_rgba(56,189,248,0.48),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-accent-frost shadow-[0_0_6px_rgba(114,180,222,0.8)]",
      chipClass:
        "border-accent-frost/35 bg-[#121e28] text-[#cfe5f5] hover:border-accent-frost/70 hover:bg-[#172735]",
      chipActiveClass: "border-accent-frost bg-[#1b2f40] text-ink-primary",
      badgeClass: "bg-accent-frost/[0.16] text-[#9bd0f0]",
    },
    strDex: {
      orbBackground:
        "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #047857 54%, #34d399 100%)",
      bezelRingClass:
        "border-accent-brass-bright/80 shadow-[0_0_12px_rgba(227,200,136,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-accent-crimson to-accent-jade",
      chipClass:
        "border-border-brass-dim bg-surface-card text-ink-primary hover:border-border-brass",
      chipActiveClass:
        "border-border-brass-bright bg-surface-card-header text-ink-primary",
      badgeClass: "bg-accent-brass/[0.16] text-accent-brass-bright",
    },
    strInt: {
      orbBackground:
        "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #1d4ed8 54%, #38bdf8 100%)",
      bezelRingClass:
        "border-accent-lineage/80 shadow-[0_0_12px_rgba(192,132,212,0.38),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-accent-crimson to-accent-frost",
      chipClass:
        "border-accent-lineage/35 bg-surface-card text-ink-primary hover:border-accent-lineage/70",
      chipActiveClass:
        "border-accent-lineage bg-surface-card-header text-ink-primary",
      badgeClass: "bg-accent-lineage/[0.16] text-[#d7a9e6]",
    },
    dexInt: {
      orbBackground:
        "linear-gradient(135deg, #34d399 0%, #047857 46%, #1d4ed8 54%, #38bdf8 100%)",
      bezelRingClass:
        "border-accent-frost/80 shadow-[0_0_12px_rgba(114,180,222,0.4),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-accent-jade to-accent-frost",
      chipClass:
        "border-accent-frost/35 bg-surface-card text-ink-primary hover:border-accent-frost/70",
      chipActiveClass:
        "border-accent-frost bg-surface-card-header text-ink-primary",
      badgeClass: "bg-accent-frost/[0.16] text-[#9bd0f0]",
    },
    tri: {
      orbBackground:
        "conic-gradient(from 210deg, #ef4444 0deg 120deg, #10b981 120deg 240deg, #38bdf8 240deg 360deg)",
      bezelRingClass:
        "border-accent-brass-bright/85 shadow-[0_0_12px_rgba(227,200,136,0.42),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-accent-brass-bright",
      chipClass:
        "border-border-brass-dim bg-surface-card text-ink-primary hover:border-border-brass",
      chipActiveClass:
        "border-border-brass-bright bg-surface-card-header text-ink-primary",
      badgeClass: "bg-accent-brass/[0.16] text-accent-brass-bright",
    },
    neutral: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #e2e8f0 0%, #94a3b8 38%, #475569 76%, #0f172a 100%)",
      bezelRingClass:
        "border-ink-secondary/75 shadow-[0_0_10px_rgba(191,180,159,0.3),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-ink-secondary",
      chipClass:
        "border-border-card bg-surface-card text-ink-primary hover:border-border-brass-dim",
      chipActiveClass:
        "border-border-brass bg-surface-card-header text-ink-primary",
      badgeClass: "bg-[#ece4d4]/[0.1] text-ink-secondary",
    },
  };

function getOrbStyle(background: string): CSSProperties {
  return { background };
}

export interface GemIconOrbProps {
  /** Normalized relative `.webp` icon path (resolved via RePoE PoE 2 CDN). */
  readonly iconPath?: string;
  /** Display name used to derive the monogram fallback (e.g. "Lunar Assault" -> "LA"). */
  readonly name: string;
  /** PoE 2 socket color theme for the monogram fallback orb. */
  readonly color: GemSocketColor;
  /** Optional explicit monogram override. */
  readonly monogram?: string;
  /** Optional additional classes on the circular inner orb container. */
  readonly className?: string;
}

/**
 * Circular PoE 2 gem artwork inside a socket bezel.
 *
 * Always renders the color-coded monogram orb as a zero-shift base layer and
 * smoothly fades in the official WebP icon once loaded. If offline, slow, or
 * on error (`onError`), the monogram remains cleanly visible without broken
 * image icons or layout jumps.
 */
export function GemIconOrb({
  iconPath,
  name,
  color,
  monogram,
  className = "",
}: GemIconOrbProps) {
  const iconUrl = resolveGemIconUrl(iconPath);
  const theme = GEM_COLOR_THEMES[color];
  const fallbackMonogram = monogram ?? getGemSocketMonogram(name);

  // Track status keyed by the exact URL so switching gems resets cleanly without stale state.
  const [imageState, setImageState] = useState<{
    readonly url: string;
    readonly status: "loaded" | "error";
  } | null>(null);

  const isLoaded =
    iconUrl !== undefined &&
    imageState?.url === iconUrl &&
    imageState.status === "loaded";
  const hasError =
    iconUrl !== undefined &&
    imageState?.url === iconUrl &&
    imageState.status === "error";

  const handleImageRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !iconUrl || !img.complete) return;
      const nextStatus = img.naturalWidth > 0 ? "loaded" : "error";
      setImageState((prev) =>
        prev?.url === iconUrl && prev.status === nextStatus
          ? prev
          : { url: iconUrl, status: nextStatus },
      );
    },
    [iconUrl],
  );

  return (
    <span
      data-testid="gem-icon-orb"
      data-icon-state={
        !iconUrl || hasError ? "fallback" : isLoaded ? "loaded" : "loading"
      }
      style={getOrbStyle(theme.orbBackground)}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full font-bold tracking-tight text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.28)] ${className}`}
    >
      <span
        data-testid="gem-icon-monogram"
        className={`select-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] transition-opacity duration-150 ${
          isLoaded ? "opacity-0" : "opacity-100"
        }`}
      >
        {fallbackMonogram}
      </span>

      {iconUrl && !hasError && (
        <img
          ref={handleImageRef}
          src={iconUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          draggable={false}
          data-testid="gem-icon-image"
          onLoad={() => setImageState({ url: iconUrl, status: "loaded" })}
          onError={() => setImageState({ url: iconUrl, status: "error" })}
          className={`pointer-events-none absolute inset-0 h-full w-full rounded-full bg-surface-canvas object-cover transition-opacity duration-150 ${
            isLoaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Subtle recessed glass vignette over loaded artwork so it blends into the socket rim */}
      {isLoaded && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_1px_2px_rgba(255,255,255,0.22),inset_0_-2px_5px_rgba(0,0,0,0.65)]"
        />
      )}
    </span>
  );
}

export interface GemIconBadgeProps {
  readonly gem:
    | (GemAttributeRequirements & { readonly iconPath?: string })
    | undefined;
  readonly name: string;
  /** Visual framing size for compact lists (Skill Picker & Support Explorer). */
  readonly size?: "sm" | "md";
  /** Active skills get a subtle golden ring; supports use attribute/lineage bezel colors. */
  readonly kind?: "skill" | "support";
}

/**
 * Compact framed circular gem icon for skill pickers and support lists,
 * reusing the exact same WebP artwork + attribute-ring + monogram fallback as `SkillSocketBar`.
 */
export function GemIconBadge({
  gem,
  name,
  size = "sm",
  kind = "support",
}: GemIconBadgeProps) {
  const profile = getGemSocketVisualProfile(gem);
  const theme = GEM_COLOR_THEMES[profile.color];

  const sizeClass =
    size === "md" ? "h-11 w-11 text-xs" : "h-10 w-10 text-xs";

  const ringClass =
    kind === "skill"
      ? "border-accent-brass-bright/80 shadow-[0_0_8px_rgba(197,166,100,0.28)]"
      : profile.isLineage
        ? "border-accent-lineage/90 ring-1 ring-accent-brass/65 shadow-[0_0_8px_rgba(192,132,212,0.35)]"
        : theme.bezelRingClass;

  return (
    <span
      aria-hidden="true"
      data-testid="gem-icon-badge"
      data-socket-color={profile.color}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-surface-inset ${sizeClass} ${ringClass}`}
    >
      <GemIconOrb iconPath={gem?.iconPath} name={name} color={profile.color} />
    </span>
  );
}
