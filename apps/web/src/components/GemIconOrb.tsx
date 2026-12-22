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
        "border-rose-500/35 bg-rose-950/35 text-rose-100 hover:border-rose-400/70 hover:bg-rose-950/60",
      chipActiveClass: "border-rose-400 bg-rose-950/75 text-white",
      badgeClass: "border-rose-500/40 bg-rose-500/15 text-rose-200",
    },
    dex: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #a7f3d0 0%, #10b981 36%, #047857 74%, #022c22 100%)",
      bezelRingClass:
        "border-emerald-400/85 shadow-[0_0_12px_rgba(16,185,129,0.45),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]",
      chipClass:
        "border-emerald-500/35 bg-emerald-950/35 text-emerald-100 hover:border-emerald-400/70 hover:bg-emerald-950/60",
      chipActiveClass: "border-emerald-400 bg-emerald-950/75 text-white",
      badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
    },
    int: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #bae6fd 0%, #38bdf8 34%, #1d4ed8 74%, #172554 100%)",
      bezelRingClass:
        "border-sky-400/85 shadow-[0_0_12px_rgba(56,189,248,0.48),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]",
      chipClass:
        "border-sky-500/35 bg-sky-950/40 text-sky-100 hover:border-sky-400/70 hover:bg-sky-950/65",
      chipActiveClass: "border-sky-400 bg-sky-950/80 text-white",
      badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-200",
    },
    strDex: {
      orbBackground:
        "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #047857 54%, #34d399 100%)",
      bezelRingClass:
        "border-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-rose-500 to-emerald-400",
      chipClass:
        "border-amber-500/35 bg-slate-900/80 text-slate-100 hover:border-amber-400/70",
      chipActiveClass: "border-amber-400 bg-slate-900 text-white",
      badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    },
    strInt: {
      orbBackground:
        "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #1d4ed8 54%, #38bdf8 100%)",
      bezelRingClass:
        "border-fuchsia-300/75 shadow-[0_0_12px_rgba(192,132,252,0.38),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-rose-500 to-sky-400",
      chipClass:
        "border-fuchsia-400/35 bg-slate-900/80 text-slate-100 hover:border-fuchsia-300/70",
      chipActiveClass: "border-fuchsia-300 bg-slate-900 text-white",
      badgeClass: "border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200",
    },
    dexInt: {
      orbBackground:
        "linear-gradient(135deg, #34d399 0%, #047857 46%, #1d4ed8 54%, #38bdf8 100%)",
      bezelRingClass:
        "border-cyan-300/80 shadow-[0_0_12px_rgba(34,211,238,0.4),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-gradient-to-br from-emerald-400 to-sky-400",
      chipClass:
        "border-cyan-400/35 bg-slate-900/80 text-slate-100 hover:border-cyan-300/70",
      chipActiveClass: "border-cyan-300 bg-slate-900 text-white",
      badgeClass: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
    },
    tri: {
      orbBackground:
        "conic-gradient(from 210deg, #ef4444 0deg 120deg, #10b981 120deg 240deg, #38bdf8 240deg 360deg)",
      bezelRingClass:
        "border-amber-300/85 shadow-[0_0_12px_rgba(251,191,36,0.42),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-amber-300",
      chipClass:
        "border-amber-400/35 bg-slate-900/80 text-slate-100 hover:border-amber-300/70",
      chipActiveClass: "border-amber-300 bg-slate-900 text-white",
      badgeClass: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    },
    neutral: {
      orbBackground:
        "radial-gradient(circle at 32% 28%, #e2e8f0 0%, #94a3b8 38%, #475569 76%, #0f172a 100%)",
      bezelRingClass:
        "border-slate-300/75 shadow-[0_0_10px_rgba(148,163,184,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)]",
      dotClass: "bg-slate-300",
      chipClass:
        "border-slate-500/45 bg-slate-900/80 text-slate-100 hover:border-slate-400",
      chipActiveClass: "border-slate-300 bg-slate-800 text-white",
      badgeClass: "border-slate-500/40 bg-slate-500/15 text-slate-200",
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
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-black/50 font-bold tracking-tight text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.3)] ${className}`}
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
          className={`pointer-events-none absolute inset-0 h-full w-full rounded-full bg-[#090b10] object-cover transition-opacity duration-150 ${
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
    size === "md" ? "h-9 w-9 text-[11px]" : "h-7 w-7 text-[10px]";

  const ringClass =
    kind === "skill"
      ? "border-amber-300/75 shadow-[0_0_8px_rgba(245,158,11,0.25)]"
      : profile.isLineage
        ? "border-fuchsia-300/90 ring-1 ring-amber-300/60 shadow-[0_0_8px_rgba(217,70,239,0.35)]"
        : theme.bezelRingClass;

  return (
    <span
      aria-hidden="true"
      data-testid="gem-icon-badge"
      data-socket-color={profile.color}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 bg-slate-950 p-[1.5px] ${sizeClass} ${ringClass}`}
    >
      <GemIconOrb iconPath={gem?.iconPath} name={name} color={profile.color} />
    </span>
  );
}
