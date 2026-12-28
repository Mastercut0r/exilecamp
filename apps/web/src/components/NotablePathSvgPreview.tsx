import {
  resolveLocalizedText,
  type NotablePathPreview,
  type NotablePathPreviewNode,
  type PassiveNode,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useState } from "react";
import type { UiMessages } from "../i18n/messages";

export interface NotablePathSvgPreviewProps {
  readonly preview: NotablePathPreview;
  readonly targetDisplayName: string;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}

function getNodeDisplayName(node: PassiveNode, locale: SupportedLocale): string {
  return (
    (node.localizedName
      ? resolveLocalizedText(node.localizedName, locale)
      : undefined) ?? node.name
  );
}

function getNodeRadius(
  item: NotablePathPreviewNode,
  compactFactor: number,
): number {
  const scale = compactFactor;
  if (item.role === "target") {
    return (item.node.kind === "keystone" ? 10 : 8.8) * Math.max(scale, 0.78);
  }
  if (item.role === "anchor") {
    return 7.5 * Math.max(scale, 0.78);
  }
  if (item.node.kind === "keystone") {
    return 7.5 * Math.max(scale, 0.75);
  }
  if (item.node.kind === "notable") {
    return 6.5 * Math.max(scale, 0.72);
  }
  if (item.role === "path") {
    return 5.6 * scale;
  }
  if (item.role === "planned" || item.role === "allocated") {
    return 5 * scale;
  }
  return 3.6 * Math.max(scale, 0.72);
}

function getNodeColors(item: NotablePathPreviewNode): {
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
} {
  switch (item.role) {
    case "target":
      return { fill: "#463519", stroke: "#f3dc9e", strokeWidth: 2.2 };
    case "path":
      return { fill: "#382b16", stroke: "#e3c888", strokeWidth: 1.8 };
    case "anchor":
      return { fill: "#173324", stroke: "#5ec285", strokeWidth: 2.2 };
    case "allocated":
      return { fill: "#162d21", stroke: "#5ec285", strokeWidth: 1.5 };
    case "planned":
      return { fill: "#2d2417", stroke: "#c5a664", strokeWidth: 1.6 };
    case "context":
    default:
      return { fill: "#1c1711", stroke: "#4f4230", strokeWidth: 1.2 };
  }
}

function renderDiamondPoints(cx: number, cy: number, radius: number): string {
  return `${cx},${cy - radius} ${cx + radius},${cy} ${cx},${cy + radius} ${cx - radius},${cy}`;
}

export function NotablePathSvgPreview({
  preview,
  targetDisplayName,
  locale,
  messages,
}: NotablePathSvgPreviewProps) {
  const copy = messages.notableAdvisor;
  const [inspectedNodeId, setInspectedNodeId] = useState<number>(
    preview.targetNodeId,
  );

  // Reset inspector to the new target whenever the selected notable changes.
  useEffect(() => {
    setInspectedNodeId(preview.targetNodeId);
  }, [preview.targetNodeId, preview.anchorNodeId]);

  const inspectedNode =
    preview.nodes.find((item) => item.nodeId === inspectedNodeId) ??
    preview.nodes.find((item) => item.role === "target") ??
    preview.nodes[0];

  // Adapt node radii smoothly when PoE 2 clusters sit next to a long class-start spoke.
  const pathEdgeLengths = preview.edges
    .filter((edge) => edge.role === "path")
    .map((edge) => Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1));
  const minPathEdgePx =
    pathEdgeLengths.length > 0 ? Math.min(...pathEdgeLengths) : 30;
  const compactFactor = Math.min(1, Math.max(0.62, minPathEdgePx / 20));
  const showStepNumbers =
    preview.travelSummary.totalNewPoints <= 12 && minPathEdgePx >= 17;

  const { travelSummary } = preview;
  const travelParts: string[] = [];
  if (travelSummary.attributeNodes > 0) {
    travelParts.push(
      `${travelSummary.attributeNodes}× ${
        travelSummary.attributeNodes === 1
          ? copy.travelAttrSingular
          : copy.travelAttrPlural
      }`,
    );
  }
  if (travelSummary.smallPassiveNodes > 0) {
    travelParts.push(
      `${travelSummary.smallPassiveNodes}× ${
        travelSummary.smallPassiveNodes === 1
          ? copy.travelSmallSingular
          : copy.travelSmallPlural
      }`,
    );
  }
  if (travelSummary.intermediateNotables > 0) {
    travelParts.push(
      `${travelSummary.intermediateNotables}× ${
        travelSummary.intermediateNotables === 1
          ? copy.travelIntermediateSingular
          : copy.travelIntermediatePlural
      }`,
    );
  }

  function getRoleBadgeText(item: NotablePathPreviewNode): string {
    if (item.role === "target") return copy.inspectorTargetBadge;
    if (item.role === "path" && item.pathStepIndex !== undefined) {
      return copy.inspectorStepLabel(
        item.pathStepIndex,
        travelSummary.totalNewPoints,
      );
    }
    if (item.role === "anchor") return copy.inspectorAnchorBadge;
    if (item.role === "planned" || item.role === "allocated") {
      return copy.inspectorPlannedBadge;
    }
    return copy.inspectorContextBadge;
  }

  return (
    <div className="space-y-3" data-testid="notable-path-svg-preview">
      {/* Compact SVG viewport */}
      <div className="overflow-hidden rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset">
        <svg
          viewBox={`0 0 ${preview.width} ${preview.height}`}
          role="img"
          aria-label={copy.svgAriaLabel(
            targetDisplayName,
            travelSummary.totalNewPoints,
          )}
          className="block h-60 w-full select-none sm:h-72"
          data-testid="notable-path-svg"
        >
          <defs>
            <radialGradient id="poe2-tree-vignette" cx="50%" cy="50%" r="68%">
              <stop offset="0%" stopColor="#19140e" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#090807" stopOpacity="1" />
            </radialGradient>
            <filter
              id="poe2-path-glow"
              x="-25%"
              y="-25%"
              width="150%"
              height="150%"
            >
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect
            x={0}
            y={0}
            width={preview.width}
            height={preview.height}
            fill="url(#poe2-tree-vignette)"
          />

          {/* Subtle framing reticle */}
          <line
            x1={14}
            y1={preview.height / 2}
            x2={preview.width - 14}
            y2={preview.height / 2}
            stroke="#262018"
            strokeWidth={0.75}
            strokeDasharray="3 5"
          />
          <line
            x1={preview.width / 2}
            y1={14}
            x2={preview.width / 2}
            y2={preview.height - 14}
            stroke="#262018"
            strokeWidth={0.75}
            strokeDasharray="3 5"
          />

          {/* Edges */}
          <g aria-hidden="true">
            {preview.edges.map((edge) => {
              if (edge.role === "path") {
                return (
                  <line
                    key={edge.id}
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke="#e3c888"
                    strokeWidth={2.75}
                    strokeLinecap="round"
                    filter="url(#poe2-path-glow)"
                    data-edge-role="path"
                  />
                );
              }
              if (edge.role === "planned") {
                return (
                  <line
                    key={edge.id}
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke="#5ec285"
                    strokeWidth={2}
                    strokeOpacity={0.7}
                    strokeLinecap="round"
                    data-edge-role="planned"
                  />
                );
              }
              return (
                <line
                  key={edge.id}
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke="#3b3123"
                  strokeWidth={1.3}
                  strokeOpacity={0.6}
                  data-edge-role="context"
                />
              );
            })}
          </g>

          {/* Nodes */}
          <g>
            {preview.nodes.map((item) => {
              const r = getNodeRadius(item, compactFactor);
              const colors = getNodeColors(item);
              const isInspected = inspectedNode?.nodeId === item.nodeId;
              const displayName = getNodeDisplayName(item.node, locale);
              const isDiamond =
                item.node.kind === "keystone" ||
                (item.node.kind === "notable" && item.role === "path");

              return (
                <g
                  key={item.nodeId}
                  role="button"
                  tabIndex={0}
                  aria-label={displayName}
                  data-testid={`svg-node-${item.nodeId}`}
                  data-node-role={item.role}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setInspectedNodeId(item.nodeId)}
                  onFocus={() => setInspectedNodeId(item.nodeId)}
                  onClick={() => setInspectedNodeId(item.nodeId)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setInspectedNodeId(item.nodeId);
                    }
                  }}
                >
                  {/* Generous invisible hit area for small nodes */}
                  <circle
                    cx={item.cx}
                    cy={item.cy}
                    r={Math.max(r + 6, 11)}
                    fill="transparent"
                  />

                  {/* Outer selection / target halo */}
                  {(item.role === "target" || isInspected) && (
                    <circle
                      cx={item.cx}
                      cy={item.cy}
                      r={r + 4}
                      fill="none"
                      stroke={isInspected ? "#f3dc9e" : "#c5a664"}
                      strokeWidth={isInspected ? 1.5 : 1}
                      strokeOpacity={isInspected ? 0.9 : 0.45}
                      strokeDasharray={isInspected ? undefined : "2.5 2.5"}
                    />
                  )}

                  {/* Anchor ring */}
                  {item.role === "anchor" && (
                    <circle
                      cx={item.cx}
                      cy={item.cy}
                      r={r + 3.2}
                      fill="none"
                      stroke="#5ec285"
                      strokeWidth={1.1}
                      strokeOpacity={0.65}
                    />
                  )}

                  {isDiamond ? (
                    <polygon
                      points={renderDiamondPoints(item.cx, item.cy, r)}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={colors.strokeWidth}
                    />
                  ) : (
                    <circle
                      cx={item.cx}
                      cy={item.cy}
                      r={r}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={colors.strokeWidth}
                    />
                  )}

                  {/* Subtle inner core for target notable */}
                  {item.role === "target" && !isDiamond && (
                    <circle
                      cx={item.cx}
                      cy={item.cy}
                      r={3.2}
                      fill="#f3dc9e"
                    />
                  )}

                  {/* Step number inside new travel nodes when edges have comfortable spacing */}
                  {showStepNumbers &&
                    item.role === "path" &&
                    item.pathStepIndex !== undefined && (
                      <text
                        x={item.cx}
                        y={item.cy + 0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#f3dc9e"
                        fontSize="7.5"
                        fontFamily="var(--font-mono)"
                        fontWeight="600"
                        className="pointer-events-none"
                      >
                        {item.pathStepIndex}
                      </text>
                    )}

                  <title>{displayName}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Compact flat legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border-hairline bg-surface-panel/75 px-3 py-1.5 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-accent-jade"
            />
            {copy.legendAnchor}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-accent-brass"
            />
            {copy.legendPlanned}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-accent-brass-bright shadow-[0_0_5px_rgba(227,200,136,0.75)]"
            />
            {copy.legendNewPath}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full border border-[#5c4c31] bg-[#1c1711]"
            />
            {copy.legendContext}
          </span>
        </div>
      </div>

      {/* Travel breakdown summary */}
      <div
        className="text-xs leading-relaxed text-ink-secondary"
        data-testid="notable-path-travel-summary"
      >
        <span className="font-medium text-ink-muted">
          {copy.travelSummaryPrefix}{" "}
        </span>
        {travelParts.length > 0 ? (
          <span>{travelParts.join(" · ")}</span>
        ) : (
          <span>{copy.travelDirectConnection}</span>
        )}
      </div>

      {/* Interactive Node Inspector (hover/click any node in SVG) */}
      {inspectedNode && (
        <div
          className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset/80 p-3 space-y-1.5"
          data-testid="notable-path-node-inspector"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-ink-primary">
              {getNodeDisplayName(inspectedNode.node, locale)}
            </div>
            <span className="font-mono text-[11px] text-accent-brass-bright">
              {getRoleBadgeText(inspectedNode)}
            </span>
          </div>

          {inspectedNode.node.stats.length > 0 ? (
            <ul className="space-y-0.5 text-xs leading-relaxed text-ink-secondary">
              {inspectedNode.node.stats.map((stat, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-brass/75"
                  />
                  <span>{stat}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-muted">{copy.inspectorNoStats}</p>
          )}

          <p className="pt-0.5 text-[11px] text-ink-muted">
            {copy.inspectorHint}
          </p>
        </div>
      )}
    </div>
  );
}
