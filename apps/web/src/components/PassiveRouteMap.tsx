import {
  getDisplayName,
  type PassiveRoute,
  type PassiveTreeIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import { getPassiveRouteCopy } from "../i18n/passive-route";
import {
  PassiveNotableMarker,
  type PassiveNotableInfo,
} from "./PassiveNotable";

/** Width / height of the map. */
const ASPECT = 4 / 3;
const MIN_WIDTH = 2400;
const PADDING_FACTOR = 1.25;

export interface MapSection {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly { readonly id: number; readonly x: number; readonly y: number }[];
  readonly edges: readonly (readonly [number, number])[];
}

/** Cuts the part of the main tree around the route. */
export function buildMapSection(
  tree: PassiveTreeIndex,
  route: PassiveRoute,
): MapSection | undefined {
  if (route.nodeIds.length === 0) return undefined;
  const shown = [...route.nodeIds, ...route.parentById.values()].map(
    (nodeId) => tree.getNodeById(nodeId)!,
  );
  const xs = shown.map((node) => node.x);
  const ys = shown.map((node) => node.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const width = Math.max(
    MIN_WIDTH,
    (maxX - minX) * PADDING_FACTOR,
    (maxY - minY) * PADDING_FACTOR * ASPECT,
  );
  const height = width / ASPECT;
  const left = (minX + maxX - width) / 2;
  const top = (minY + maxY - height) / 2;

  const mainNodes = tree.dataset.nodes.filter(
    (node) => !node.decorative && !node.anointOnly && !node.ascendancyName,
  );
  const nodes = mainNodes.filter(
    (node) =>
      node.x >= left &&
      node.x <= left + width &&
      node.y >= top &&
      node.y <= top + height,
  );
  const visible = new Set(nodes.map((node) => node.id));
  const main = new Set(mainNodes.map((node) => node.id));
  return {
    left,
    top,
    width,
    height,
    nodes,
    edges: nodes.flatMap((node) =>
      node.neighbors
        // Edges that leave the section are kept, the frame cuts them off.
        .filter((id) => main.has(id) && (id > node.id || !visible.has(id)))
        .map((id) => [node.id, id] as const),
    ),
  };
}

export interface PassiveRouteMapProps {
  readonly tree: PassiveTreeIndex;
  readonly route: PassiveRoute;
  readonly reachedNodeIds: ReadonlySet<number>;
  readonly getInfo: (nodeId: number) => PassiveNotableInfo;
  readonly locale: SupportedLocale;
}

export function PassiveRouteMap({
  tree,
  route,
  reachedNodeIds,
  getInfo,
  locale,
}: PassiveRouteMapProps) {
  const copy = getPassiveRouteCopy(locale);
  const section = useMemo(() => buildMapSection(tree, route), [tree, route]);
  const background = useMemo(() => {
    if (!section) return null;
    const toLine = ([from, to]: readonly [number, number]) => {
      const a = tree.getNodeById(from)!;
      const b = tree.getNodeById(to)!;
      return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    };
    return (
      <>
        <path
          d={section.edges.map(toLine).join("")}
          className="stroke-border-card"
          strokeWidth={section.width / 320}
        />
        {section.nodes.map((node) => (
          <circle
            key={node.id}
            cx={node.x}
            cy={node.y}
            r={section.width / 260}
            className="fill-border-brass-dim"
          />
        ))}
      </>
    );
  }, [section, tree]);
  if (!section) return null;

  const { left, top, width, height } = section;
  const lines = [...route.parentById]
    .sort(
      ([a], [b]) =>
        Number(reachedNodeIds.has(a)) - Number(reachedNodeIds.has(b)) || a - b,
    )
    .map(([nodeId, parentId]) => {
      const from = tree.getNodeById(parentId)!;
      const to = tree.getNodeById(nodeId)!;
      const reached = reachedNodeIds.has(nodeId);
      return (
        <line
          key={nodeId}
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          strokeLinecap="round"
          strokeWidth={width / (reached ? 90 : 150)}
          className={
            reached ? "stroke-accent-brass-bright" : "stroke-border-brass"
          }
        />
      );
    });
  const roots = new Set(
    [...route.parentById.values()].filter((id) => !route.parentById.has(id)),
  );

  return (
    <figure className="m-0 min-w-0">
      <div
        role="group"
        aria-label={copy.mapLabel}
        data-testid="passive-route-map"
        className="relative overflow-hidden rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset"
        style={{ aspectRatio: ASPECT }}
      >
        <svg
          aria-hidden="true"
          viewBox={`${left} ${top} ${width} ${height}`}
          className="absolute inset-0 h-full w-full"
        >
          {background}
          {lines}
          {[...roots].map((nodeId) => {
            const node = tree.getNodeById(nodeId)!;
            return (
              <circle
                key={nodeId}
                cx={node.x}
                cy={node.y}
                r={width / 55}
                className="fill-accent-jade"
              />
            );
          })}
        </svg>
        {route.steps.map(({ nodeId, order, priority }) => {
          const info = getInfo(nodeId);
          const reached = reachedNodeIds.has(nodeId);
          return (
            <div
              key={nodeId}
              className="absolute flex -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${((info.node.x - left) / width) * 100}%`,
                top: `${((info.node.y - top) / height) * 100}%`,
              }}
            >
              <PassiveNotableMarker
                info={info}
                locale={locale}
                ariaLabel={`${order}. ${getDisplayName(info.node, locale)}, ${reached ? copy.reached : copy.notReached}`}
                dataTestId={`passive-map-target-${nodeId}`}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full"
              >
                <span
                  className={`h-3 w-3 rounded-full border-2 ${priority === "must" ? "border-solid" : "border-dashed"} ${
                    reached
                      ? "border-[#120e08] bg-ink-primary shadow-[0_0_0_1.5px_#ece4d4]"
                      : "border-ink-secondary bg-surface-inset"
                  }`}
                />
              </PassiveNotableMarker>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-1.5 text-xs text-ink-muted">
        {copy.mapTitle}
      </figcaption>
    </figure>
  );
}
