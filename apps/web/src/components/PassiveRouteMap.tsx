import {
  getDisplayName,
  type PassiveRoute,
  type PassiveTreeIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import { getPassivePlannerCopy } from "../i18n/passive-planner";
import { getPassiveRouteCopy } from "../i18n/passive-route";
import {
  PassiveNotableGroupMarker,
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

/** Width of the map on the smallest screens. Markers that fit there also fit on wider maps. */
const SMALLEST_MAP_PX = 240;
const MARKER_PX = 24;
const MAX_GROUP_COLUMNS = 3;

export interface MapMarker {
  /** Center as a share of the map's width and height. */
  readonly x: number;
  readonly y: number;
  /** Points next to each other. */
  readonly columns: number;
  readonly nodeIds: readonly number[];
}

/** Combines targets whose markers would overlap, until all markers are apart. */
export function groupMapMarkers(
  tree: PassiveTreeIndex,
  section: MapSection,
  /** In the order of the route. */
  nodeIds: readonly number[],
): readonly MapMarker[] {
  const height = SMALLEST_MAP_PX / ASPECT;
  const place = (ids: readonly number[]) => {
    const nodes = ids.map((id) => tree.getNodeById(id)!);
    const average = (values: readonly number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    // Points of 12 px with gaps of 4 px and a padding of 6 px.
    const toSize = (count: number) => MARKER_PX + (count - 1) * 16;
    const columns = Math.min(ids.length, MAX_GROUP_COLUMNS);
    const halfX = toSize(columns) / 2;
    const halfY = toSize(Math.ceil(ids.length / columns)) / 2;
    const x =
      average(nodes.map((node) => (node.x - section.left) / section.width)) *
      SMALLEST_MAP_PX;
    const y =
      average(nodes.map((node) => (node.y - section.top) / section.height)) *
      height;
    return {
      ids,
      columns,
      halfX,
      halfY,
      // Never cut off by the frame.
      x: Math.min(Math.max(x, halfX), SMALLEST_MAP_PX - halfX),
      y: Math.min(Math.max(y, halfY), height - halfY),
    };
  };

  const markers = nodeIds.map((nodeId) => place([nodeId]));
  for (let i = 0; i < markers.length; ) {
    const a = markers[i]!;
    const other = markers.findIndex(
      (b, index) =>
        index > i &&
        Math.abs(a.x - b.x) < a.halfX + b.halfX &&
        Math.abs(a.y - b.y) < a.halfY + b.halfY,
    );
    if (other < 0) {
      i += 1;
      continue;
    }
    const merged = new Set([...a.ids, ...markers[other]!.ids]);
    markers.splice(other, 1);
    markers[i] = place(nodeIds.filter((nodeId) => merged.has(nodeId)));
    // The group is larger and elsewhere, so it can touch markers that were apart before.
    i = 0;
  }
  return markers.map(({ ids, columns, x, y }) => ({
    x: x / SMALLEST_MAP_PX,
    y: y / height,
    columns,
    nodeIds: ids,
  }));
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
  const plannerCopy = getPassivePlannerCopy(locale);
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
  const markers = useMemo(
    () =>
      section
        ? groupMapMarkers(
            tree,
            section,
            route.steps.map((step) => step.nodeId),
          )
        : [],
    [tree, route, section],
  );
  if (!section) return null;

  const stepById = new Map(route.steps.map((step) => [step.nodeId, step]));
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
        {markers.map(({ x, y, columns, nodeIds }) => {
          const entries = nodeIds.map((nodeId) => {
            const { order, priority } = stepById.get(nodeId)!;
            const reached = reachedNodeIds.has(nodeId);
            const state = `${priority === "must" ? plannerCopy.must : plannerCopy.nice}, ${reached ? copy.reached : copy.notReached}`;
            return { info: getInfo(nodeId), order, priority, reached, state };
          });
          const label = entries
            .map(
              ({ info, order, state }) =>
                `${order}. ${getDisplayName(info.node, locale)}, ${state}`,
            )
            .join("; ");
          const dots = entries.map(({ info, priority, reached }) => (
            <span
              key={info.node.id}
              className={`h-3 w-3 rounded-full border-2 ${priority === "must" ? "border-solid" : "border-dashed"} ${
                reached
                  ? "border-[#120e08] bg-ink-primary shadow-[0_0_0_1.5px_#ece4d4]"
                  : "border-ink-secondary bg-surface-inset"
              }`}
            />
          ));
          const trigger = {
            locale,
            dataTestId: `passive-map-target-${nodeIds.join("-")}`,
          };
          return (
            <div
              key={nodeIds.join()}
              className="absolute flex -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            >
              {entries.length === 1 ? (
                <PassiveNotableMarker
                  {...trigger}
                  info={entries[0]!.info}
                  ariaLabel={label}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                >
                  {dots}
                </PassiveNotableMarker>
              ) : (
                <PassiveNotableGroupMarker
                  {...trigger}
                  title={copy.mapGroup(entries.length)}
                  ariaLabel={`${copy.mapGroup(entries.length)}: ${label}`}
                  entries={entries.map(({ info, order, state }) => ({
                    info,
                    note: `${order}. ${state}`,
                  }))}
                  className="inline-flex rounded-[var(--radius-chip)] bg-border-card p-1.5"
                >
                  <span
                    className="grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${columns}, 12px)` }}
                  >
                    {dots}
                  </span>
                </PassiveNotableGroupMarker>
              )}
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
