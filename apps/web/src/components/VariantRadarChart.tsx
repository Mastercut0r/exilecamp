import {
  MAX_RADAR_VARIANTS,
  RADAR_AXIS_KEYS,
  RADAR_NEUTRAL_SCORE,
  resolveLocalizedText,
  type RadarAxisKey,
  type SupportDefinition,
  type SupportedLocale,
  type VariantRadarAxisScore,
  type VariantRadarProfile,
} from "@poe2-planner/domain";
import { useId, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { StatusBadge } from "./ui";

export interface RadarVariantSeries {
  readonly profile: VariantRadarProfile;
  readonly isActive?: boolean;
  readonly isEditing?: boolean;
}

interface VariantRadarChartProps {
  readonly series: readonly RadarVariantSeries[];
  readonly skillName: string;
  readonly mode: "macro" | "comparison";
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly supportsById?: ReadonlyMap<string, SupportDefinition>;
  readonly onFocusedAxisChange?: (axis: RadarAxisKey | null) => void;
}

interface SeriesPalette {
  readonly stroke: string;
  readonly fill: string;
  readonly dotClass: string;
  readonly legendClass: string;
}

const SERIES_PALETTES: readonly SeriesPalette[] = [
  {
    stroke: "#c5a664", // accent-brass
    fill: "#c5a664",
    dotClass: "bg-accent-brass-bright",
    legendClass: "bg-accent-brass/[0.12] text-accent-brass-bright",
  },
  {
    stroke: "#72b4de", // accent-frost
    fill: "#72b4de",
    dotClass: "bg-accent-frost",
    legendClass: "bg-accent-frost/[0.12] text-[#9bd0f0]",
  },
  {
    stroke: "#c084d4", // accent-lineage
    fill: "#c084d4",
    dotClass: "bg-accent-lineage",
    legendClass: "bg-accent-lineage/[0.12] text-[#d9a8eb]",
  },
] as const;

const VIEWBOX_WIDTH = 560;
const VIEWBOX_HEIGHT = 362;
const CENTER_X = 280;
const CENTER_Y = 190;
const RADIUS = 132;
const GRID_LEVELS = [25, RADAR_NEUTRAL_SCORE, 75, 100] as const;

function axisAngleRadians(index: number): number {
  return -Math.PI / 2 + (index * 2 * Math.PI) / RADAR_AXIS_KEYS.length;
}

function polarPoint(
  index: number,
  score: number,
  radius = RADIUS,
): { readonly x: number; readonly y: number } {
  const angle = axisAngleRadians(index);
  const ratio = Math.max(0, Math.min(100, score)) / 100;
  return {
    x: Math.round((CENTER_X + Math.cos(angle) * radius * ratio) * 10) / 10,
    y: Math.round((CENTER_Y + Math.sin(angle) * radius * ratio) * 10) / 10,
  };
}

function buildPolygonPoints(scores: readonly number[]): string {
  return scores
    .map((score, index) => {
      const point = polarPoint(index, score);
      return `${point.x},${point.y}`;
    })
    .join(" ");
}

function buildRingPoints(level: number): string {
  return RADAR_AXIS_KEYS.map((_, index) => {
    const point = polarPoint(index, level);
    return `${point.x},${point.y}`;
  }).join(" ");
}

interface LabelPlacement {
  readonly x: number;
  readonly y: number;
  readonly textAnchor: "start" | "middle" | "end";
}

function getAxisLabelPlacement(
  index: number,
  hasCompactValueLine: boolean,
): LabelPlacement {
  switch (index) {
    case 0: // Top: Damage
      return {
        x: CENTER_X,
        y: hasCompactValueLine ? 22 : 34,
        textAnchor: "middle",
      };
    case 1: // Upper-Right: Speed & Feel
      return {
        x: CENTER_X + RADIUS + 8,
        y: CENTER_Y - (hasCompactValueLine ? 44 : 36),
        textAnchor: "start",
      };
    case 2: // Lower-Right: AoE & Clear
      return {
        x: CENTER_X + 84,
        y: CENTER_Y + RADIUS - 4,
        textAnchor: "start",
      };
    case 3: // Lower-Left: Control & Synergy
      return {
        x: CENTER_X - 84,
        y: CENTER_Y + RADIUS - 4,
        textAnchor: "end",
      };
    default: // Upper-Left: Mana & Comfort
      return {
        x: CENTER_X - RADIUS - 8,
        y: CENTER_Y - (hasCompactValueLine ? 44 : 36),
        textAnchor: "end",
      };
  }
}

function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? rounded.toFixed(0)
    : rounded.toFixed(1);
  if (rounded > 0) return `+${formatted}%`;
  return `${formatted}%`;
}

function getAxisLabel(
  key: RadarAxisKey,
  copy: UiMessages["radarChart"],
): string {
  switch (key) {
    case "damage":
      return copy.axisDamage;
    case "speedFeel":
      return copy.axisSpeedFeel;
    case "aoeClear":
      return copy.axisAoeClear;
    case "controlSynergy":
      return copy.axisControlSynergy;
    case "manaComfort":
      return copy.axisManaComfort;
  }
}

function formatAxisCompactValue(
  axis: VariantRadarAxisScore,
  copy: UiMessages["radarChart"],
): string {
  switch (axis.key) {
    case "damage": {
      const pct = formatSignedPercent(axis.raw.combinedPercentDelta);
      const cond = axis.raw.hasConditionalModifiers ? "*" : "";
      if (axis.raw.combinedPercentDelta === 0 && axis.raw.qualitativeCount > 0) {
        return `+${axis.raw.qualitativeCount} ${copy.valueQualitativeSuffix}`;
      }
      return `${pct}${cond}`;
    }
    case "speedFeel":
      return axis.raw.speedPercentDelta === 0
        ? copy.neutralShort
        : formatSignedPercent(axis.raw.speedPercentDelta);
    case "aoeClear": {
      if (axis.raw.areaPercentDelta !== 0) {
        return `${formatSignedPercent(axis.raw.areaPercentDelta)} ${copy.valueAreaSuffix}`;
      }
      if (axis.raw.additionalProjectiles > 0) {
        return `+${axis.raw.additionalProjectiles} ${copy.valueProjSuffix}`;
      }
      if (axis.raw.chains > 0) {
        return `+${axis.raw.chains} ${copy.valueChainSuffix}`;
      }
      if (axis.raw.hasFork) {
        return copy.valueForkLabel;
      }
      if (axis.raw.hasAftershockOrSplash) {
        return copy.valueAftershockLabel;
      }
      if (axis.raw.pierces > 0) {
        return `+${axis.raw.pierces} ${copy.valuePierceSuffix}`;
      }
      return copy.neutralShort;
    }
    case "controlSynergy": {
      if (axis.raw.score === 0) return copy.neutralShort;
      return `${copy.valueScorePrefix} ${axis.raw.score}`;
    }
    case "manaComfort": {
      if (axis.raw.manaPercentDelta !== 0) {
        return `${formatSignedPercent(axis.raw.manaPercentDelta)} ${copy.valueManaSuffix}`;
      }
      if (axis.raw.comfortEffectCount > 0) {
        return `+${axis.raw.comfortEffectCount} ${copy.valueComfortSuffix}`;
      }
      if (axis.raw.drawbackCount > 0) {
        return `${axis.raw.drawbackCount} ${
          axis.raw.drawbackCount === 1
            ? copy.valueTradeoffSingular
            : copy.valueTradeoffPlural
        }`;
      }
      return copy.neutralShort;
    }
  }
}

function formatAxisDetailValue(
  axis: VariantRadarAxisScore,
  locale: SupportedLocale,
  copy: UiMessages["radarChart"],
): string {
  switch (axis.key) {
    case "damage": {
      const parts = [
        `${formatSignedPercent(axis.raw.combinedPercentDelta)}${
          axis.raw.hasConditionalModifiers ? "*" : ""
        }`,
      ];
      if (axis.raw.hitMultiplier !== 1 || axis.raw.speedMultiplier !== 1) {
        parts.push(
          `(×${axis.raw.hitMultiplier.toFixed(2)} · ×${axis.raw.speedMultiplier.toFixed(2)})`,
        );
      }
      if (axis.raw.qualitativeCount > 0) {
        parts.push(
          `+${axis.raw.qualitativeCount} ${copy.valueQualitativeSuffix}`,
        );
      }
      return parts.join(" ");
    }
    case "speedFeel":
      return `${formatSignedPercent(axis.raw.speedPercentDelta)} (×${axis.raw.speedMultiplier.toFixed(2)})`;
    case "aoeClear": {
      const badges: string[] = [];
      if (axis.raw.areaPercentDelta !== 0) {
        badges.push(
          `${formatSignedPercent(axis.raw.areaPercentDelta)} ${copy.valueAreaSuffix}`,
        );
      }
      if (axis.raw.additionalProjectiles > 0) {
        badges.push(`+${axis.raw.additionalProjectiles} ${copy.valueProjSuffix}`);
      }
      if (axis.raw.chains > 0) {
        badges.push(`+${axis.raw.chains} ${copy.valueChainSuffix}`);
      }
      if (axis.raw.pierces > 0) {
        badges.push(`+${axis.raw.pierces} ${copy.valuePierceSuffix}`);
      }
      if (axis.raw.hasFork) badges.push(copy.valueForkLabel);
      if (axis.raw.hasAftershockOrSplash) badges.push(copy.valueAftershockLabel);
      return badges.length > 0 ? badges.join(" · ") : copy.neutralShort;
    }
    case "controlSynergy": {
      if (axis.raw.score === 0) return copy.neutralShort;
      const parts = [`${copy.valueScorePrefix} ${axis.raw.score}`];
      if (axis.raw.addedProduces.length > 0) {
        const mechLabels = axis.raw.addedProduces
          .map((mech) => getMechanicLabel(mech, locale))
          .join(", ");
        parts.push(`(+${mechLabels})`);
      }
      return parts.join(" ");
    }
    case "manaComfort": {
      const parts: string[] = [
        `${formatSignedPercent(axis.raw.manaPercentDelta)} ${copy.valueManaSuffix}`,
      ];
      if (axis.raw.comfortEffectCount > 0) {
        parts.push(`+${axis.raw.comfortEffectCount} ${copy.valueComfortSuffix}`);
      }
      if (axis.raw.drawbackCount > 0) {
        parts.push(
          `${axis.raw.drawbackCount} ${
            axis.raw.drawbackCount === 1
              ? copy.valueTradeoffSingular
              : copy.valueTradeoffPlural
          }`,
        );
      }
      return parts.join(" · ");
    }
  }
}

function getPolarityTextClass(axis: VariantRadarAxisScore): string {
  if (axis.polarity === "positive") return "text-accent-jade";
  if (axis.polarity === "negative") return "text-accent-crimson";
  return "text-ink-muted";
}

function getPolaritySvgFill(axis: VariantRadarAxisScore): string {
  if (axis.polarity === "positive") return "#5ec285"; // accent-jade
  if (axis.polarity === "negative") return "#d96b64"; // accent-crimson
  return "#847966"; // ink-muted
}

export function VariantRadarChart({
  series,
  skillName,
  mode,
  locale,
  messages,
  supportsById,
  onFocusedAxisChange,
}: VariantRadarChartProps) {
  const copy = messages.radarChart;
  const chartUid = useId();
  const visibleSeries = series.slice(0, MAX_RADAR_VARIANTS);
  const [focusedAxis, setFocusedAxisState] = useState<RadarAxisKey | null>(null);

  function updateFocusedAxis(next: RadarAxisKey | null) {
    if (next === focusedAxis) return;
    setFocusedAxisState(next);
    onFocusedAxisChange?.(next);
  }

  function resolveSupportNames(ids: readonly string[]): readonly string[] {
    if (!supportsById) return ids;
    return ids.map((id) => {
      const support = supportsById.get(id);
      if (!support) return id;
      return resolveLocalizedText(support.localizedName, locale) ?? support.name;
    });
  }

  if (visibleSeries.length === 0) {
    return null;
  }

  const singleSeries = visibleSeries.length === 1 ? visibleSeries[0] : undefined;
  const isAllEmpty = visibleSeries.every(
    (entry) => entry.profile.supportCount === 0,
  );

  // Build accessible description summarizing real S2.3 values
  const ariaSummary = visibleSeries
    .map((entry) => {
      const axisSummaries = entry.profile.axes
        .map(
          (axis) =>
            `${getAxisLabel(axis.key, copy)}: ${formatAxisCompactValue(axis, copy)}`,
        )
        .join(", ");
      return `${entry.profile.variantName} (${axisSummaries})`;
    })
    .join("; ");

  const svgAriaLabel = `${copy.svgAriaPrefix} ${skillName}`;
  const activeAxisKey: RadarAxisKey = focusedAxis ?? "damage";

  const radarSvg = (
    <svg
      viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
      role="img"
      aria-labelledby={`${chartUid}-title ${chartUid}-desc`}
      className={
        mode === "macro"
          ? "mx-auto h-auto w-full max-w-[560px] select-none overflow-visible"
          : "mx-auto h-auto w-full max-w-[600px] select-none overflow-visible"
      }
    >
      <title id={`${chartUid}-title`}>{svgAriaLabel}</title>
      <desc id={`${chartUid}-desc`}>{ariaSummary}</desc>

      {/* Concentric pentagon grid rings */}
      {GRID_LEVELS.map((level) => {
        const isNeutral = level === RADAR_NEUTRAL_SCORE;
        return (
          <polygon
            key={level}
            points={buildRingPoints(level)}
            fill={isNeutral ? "rgba(11, 9, 7, 0.48)" : "none"}
            stroke={
              isNeutral
                ? "rgba(197, 166, 100, 0.72)"
                : "rgba(92, 76, 49, 0.52)"
            }
            strokeWidth={isNeutral ? 1.6 : 1.1}
            strokeDasharray={isNeutral ? "5 3.5" : undefined}
            data-radar-ring={isNeutral ? "neutral" : String(level)}
          />
        );
      })}

      {/* Radial axis spokes */}
      {RADAR_AXIS_KEYS.map((key, index) => {
        const tip = polarPoint(index, 100);
        const isHighlighted = focusedAxis === key;
        return (
          <line
            key={key}
            x1={CENTER_X}
            y1={CENTER_Y}
            x2={tip.x}
            y2={tip.y}
            stroke={
              isHighlighted
                ? "rgba(227, 200, 136, 0.92)"
                : "rgba(92, 76, 49, 0.52)"
            }
            strokeWidth={isHighlighted ? 1.9 : 1.1}
          />
        );
      })}

      {/* Subtle center anchor */}
      <circle
        cx={CENTER_X}
        cy={CENTER_Y}
        r={2.5}
        fill="rgba(132, 121, 102, 0.65)"
      />

      {/* Neutral baseline tick marker ("0%") near top of the 50% ring */}
      <text
        x={CENTER_X + 8}
        y={CENTER_Y - RADIUS * 0.5 + 4}
        fontSize={12}
        fontWeight={600}
        fill="rgba(236, 228, 212, 0.88)"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        0%
      </text>

      {/* Variant polygons (inactive first so active draws cleanly on top) */}
      {[...visibleSeries]
        .map((entry, originalIndex) => ({ entry, originalIndex }))
        .sort(
          (a, b) =>
            Number(Boolean(a.entry.isActive)) -
            Number(Boolean(b.entry.isActive)),
        )
        .map(({ entry, originalIndex }) => {
          const palette =
            SERIES_PALETTES[originalIndex % SERIES_PALETTES.length]!;
          const points = buildPolygonPoints(
            entry.profile.axes.map((axis) => axis.score),
          );
          const isHighlightedVariant =
            visibleSeries.length === 1 || Boolean(entry.isActive);

          return (
            <g
              key={entry.profile.variantId}
              data-radar-variant={entry.profile.variantId}
            >
              <polygon
                points={points}
                fill={palette.fill}
                fillOpacity={
                  entry.profile.supportCount === 0
                    ? 0.08
                    : isHighlightedVariant
                      ? 0.26
                      : 0.14
                }
                stroke={palette.stroke}
                strokeWidth={isHighlightedVariant ? 2.6 : 1.9}
                strokeLinejoin="round"
                strokeDasharray={
                  entry.profile.supportCount === 0 ? "3.5 3.5" : undefined
                }
              />

              {entry.profile.axes.map((axis, axisIndex) => {
                const pt = polarPoint(axisIndex, axis.score);
                const isAxisFocused = focusedAxis === axis.key;

                return (
                  <circle
                    key={axis.key}
                    cx={pt.x}
                    cy={pt.y}
                    r={isAxisFocused ? 6 : isHighlightedVariant ? 4.4 : 3.4}
                    fill={
                      axis.polarity === "negative" && visibleSeries.length === 1
                        ? "#d96b64"
                        : palette.stroke
                    }
                    stroke="#090807"
                    strokeWidth={1.5}
                    onMouseEnter={() => updateFocusedAxis(axis.key)}
                    onMouseLeave={() => updateFocusedAxis(null)}
                    className="cursor-pointer transition-all"
                  />
                );
              })}
            </g>
          );
        })}

      {/* Interactive Axis Labels (+ real compact values in single-variant view) */}
      {RADAR_AXIS_KEYS.map((key, index) => {
        const singleAxis = singleSeries?.profile.byKey[key];
        const placement = getAxisLabelPlacement(index, Boolean(singleAxis));
        const label = getAxisLabel(key, copy);
        const isFocused = focusedAxis === key;
        const hoverSummary = visibleSeries
          .map(
            (entry) =>
              `${entry.profile.variantName}: ${formatAxisDetailValue(
                entry.profile.byKey[key],
                locale,
                copy,
              )}`,
          )
          .join(" | ");

        return (
          <g
            key={key}
            role="button"
            tabIndex={0}
            aria-label={`${label} — ${hoverSummary}`}
            onMouseEnter={() => updateFocusedAxis(key)}
            onMouseLeave={() => updateFocusedAxis(null)}
            onFocus={() => updateFocusedAxis(key)}
            onBlur={() => updateFocusedAxis(null)}
            onClick={() =>
              updateFocusedAxis(focusedAxis === key ? null : key)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                updateFocusedAxis(focusedAxis === key ? null : key);
              }
            }}
            className="cursor-pointer focus:outline-none"
          >
            <text
              x={placement.x}
              y={placement.y}
              textAnchor={placement.textAnchor}
              fontSize={14.5}
              fontWeight={isFocused ? 700 : 600}
              fill={isFocused ? "#e3c888" : "#ece4d4"}
            >
              {label}
            </text>
            {singleAxis && (
              <text
                x={placement.x}
                y={placement.y + 19}
                textAnchor={placement.textAnchor}
                fontSize={13}
                fontWeight={600}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={getPolaritySvgFill(singleAxis)}
              >
                {formatAxisCompactValue(singleAxis, copy)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );

  // Macro mode: spacious right-hand column inside a full-width SkillSlotCard
  if (mode === "macro") {
    const primary = visibleSeries[0]!;
    const inspectedAxis = focusedAxis ? primary.profile.byKey[focusedAxis] : null;

    return (
      <div
        data-testid="macro-skill-radar"
        className="flex h-full flex-col justify-between gap-2.5 rounded-[var(--radius-card)] border border-border-hairline bg-surface-panel/85 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
            {copy.macroHeading}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <span
              aria-hidden="true"
              className="inline-block w-4 border-t border-dashed border-accent-brass/75"
            />
            <span>{copy.neutralShort} (0%)</span>
          </span>
        </div>

        <div className="my-1 flex flex-1 items-center justify-center">
          {radarSvg}
        </div>

        <div className="min-h-[34px] rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset/85 px-3 py-2 text-xs">
          {inspectedAxis ? (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-accent-brass-bright">
                  {getAxisLabel(inspectedAxis.key, copy)}
                </span>
                <span
                  className={`font-mono font-semibold ${getPolarityTextClass(inspectedAxis)}`}
                >
                  {formatAxisDetailValue(inspectedAxis, locale, copy)}
                </span>
              </div>
              <div className="text-xs text-ink-secondary">
                {inspectedAxis.contributorSupportIds.length > 0 ? (
                  <>
                    <span className="font-medium text-ink-primary">
                      {copy.contributorsPrefix}
                    </span>{" "}
                    <span className="text-accent-brass-bright">
                      {resolveSupportNames(
                        inspectedAxis.contributorSupportIds,
                      ).join(", ")}
                    </span>
                  </>
                ) : (
                  <span className="italic text-ink-muted">
                    {copy.noContributorsForAxis}
                  </span>
                )}
              </div>
            </div>
          ) : isAllEmpty ? (
            <p className="text-ink-muted">{copy.emptyBaselineHint}</p>
          ) : (
            <p className="text-ink-muted">{copy.hoverAxisHint}</p>
          )}
        </div>
      </div>
    );
  }

  // Comparison mode: 1–3 variants overlaid + Legend + Real S2.3 axis values readout
  return (
    <div
      data-testid="comparison-radar-panel"
      className="mt-4 rounded-[var(--radius-card)] border border-border-card bg-surface-panel/90 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline pb-3">
        <h3 className="font-display text-xs font-semibold tracking-[0.08em] text-accent-brass-bright uppercase sm:text-[13px]">
          {copy.comparisonHeading}
        </h3>
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <span
            aria-hidden="true"
            className="inline-block w-4 border-t border-dashed border-accent-brass/75"
          />
          <span>{copy.neutralReferenceLabel}</span>
        </span>
      </div>

      <div className="mt-4 grid items-center gap-6 lg:grid-cols-[minmax(420px,560px)_minmax(0,1fr)] xl:grid-cols-[minmax(480px,620px)_minmax(0,1fr)]">
        {/* Left: SVG Radar Chart */}
        <div className="flex items-center justify-center">{radarSvg}</div>

        {/* Right: Legend & Interactive Axis Orientation Values */}
        <div className="space-y-3.5">
          {/* Variant Legend (flat, borderless) */}
          <div className="flex flex-wrap gap-2">
            {visibleSeries.map((entry, index) => {
              const palette = SERIES_PALETTES[index % SERIES_PALETTES.length]!;
              return (
                <div
                  key={entry.profile.variantId}
                  className={`inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-chip)] px-2.5 py-1 text-xs ${palette.legendClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${palette.dotClass}`}
                  />
                  <span className="font-semibold">
                    {entry.profile.variantName}
                  </span>
                  {entry.isActive && (
                    <StatusBadge variant="socketed">
                      {copy.activeBadge}
                    </StatusBadge>
                  )}
                  {entry.isEditing && !entry.isActive && (
                    <StatusBadge variant="meta" items={[copy.editingBadge]} />
                  )}
                </div>
              );
            })}
          </div>

          {/* 5-Axis Real S2.3 Orientation Values Table (clickable/hoverable to highlight spoke) */}
          <div className="space-y-2">
            {RADAR_AXIS_KEYS.map((key) => {
              const isSelected = focusedAxis === key;
              return (
                <div
                  key={key}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onMouseEnter={() => updateFocusedAxis(key)}
                  onMouseLeave={() => updateFocusedAxis(null)}
                  onFocus={() => updateFocusedAxis(key)}
                  onBlur={() => updateFocusedAxis(null)}
                  onClick={() =>
                    updateFocusedAxis(focusedAxis === key ? null : key)
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      updateFocusedAxis(focusedAxis === key ? null : key);
                    }
                  }}
                  className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? "border-border-brass bg-accent-brass/[0.11]"
                      : "border-border-hairline bg-surface-card hover:border-border-brass-dim"
                  }`}
                >
                  <span
                    className={`font-semibold ${
                      isSelected
                        ? "text-accent-brass-bright"
                        : "text-ink-primary"
                    }`}
                  >
                    {getAxisLabel(key, copy)}
                  </span>

                  <div className="flex flex-wrap items-center gap-3">
                    {visibleSeries.map((entry, index) => {
                      const palette =
                        SERIES_PALETTES[index % SERIES_PALETTES.length]!;
                      const axis = entry.profile.byKey[key];
                      const valueText =
                        activeAxisKey === key && focusedAxis === key
                          ? formatAxisDetailValue(axis, locale, copy)
                          : formatAxisCompactValue(axis, copy);

                      return (
                        <span
                          key={entry.profile.variantId}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold sm:text-[13px]"
                        >
                          {visibleSeries.length > 1 && (
                            <span
                              aria-hidden="true"
                              className={`h-2 w-2 rounded-full ${palette.dotClass}`}
                            />
                          )}
                          <span className={getPolarityTextClass(axis)}>
                            {valueText}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {isAllEmpty && (
            <p className="text-xs text-ink-muted">{copy.emptyBaselineHint}</p>
          )}
        </div>
      </div>
    </div>
  );
}
