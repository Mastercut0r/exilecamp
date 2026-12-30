import {
  getDisplayName,
  getFocusTagLabel,
  type PassiveRoute,
  type RouteLayout,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { getPassivePlannerCopy } from "../i18n/passive-planner";
import { getPassiveRouteCopy } from "../i18n/passive-route";
import type { TooltipSelection } from "./InfoTooltip";
import {
  PassiveIcon,
  PassiveNotableMarker,
  type PassiveNotableInfo,
} from "./PassiveNotable";

const COLUMN_PX = 26;
const ROW_PX = 48;
const PADDING_Y = 28;
/** Room for the label of the start. */
const LEFT_PX = 76;
/** Room for the label of a target in the last column. */
const RIGHT_PX = 230;
const CORNER_PX = 8;

export interface PassiveRoutePlanProps {
  readonly route: PassiveRoute;
  readonly layout: RouteLayout;
  /** Nodes reached within the point limit. */
  readonly reachedNodeIds: ReadonlySet<number>;
  readonly startLabel: readonly [string, string];
  readonly goalsByNodeId: ReadonlyMap<number, readonly string[]>;
  readonly getInfo: (nodeId: number) => PassiveNotableInfo;
  readonly getMapSelection: (nodeId: number) => TooltipSelection;
  readonly locale: SupportedLocale;
}

const toX = (column: number) => LEFT_PX + column * COLUMN_PX;
const toY = (row: number) => PADDING_Y + row * ROW_PX;

/** Vertical in the column of `from`, then horizontal in the row of `to`. */
function toPath(
  from: { readonly column: number; readonly row: number },
  to: { readonly column: number; readonly row: number },
): string {
  const [x, y, endX, endY] = [
    toX(from.column),
    toY(from.row),
    toX(to.column),
    toY(to.row),
  ];
  if (y === endY) return `M${x} ${y}H${endX}`;
  const beforeCorner = endY > y ? endY - CORNER_PX : endY + CORNER_PX;
  return `M${x} ${y}V${beforeCorner}Q${x} ${endY} ${x + CORNER_PX} ${endY}H${endX}`;
}

/**
 * Transit map of the route. Lines and points are one decorative SVG. The stops lie above it as
 * buttons, so they are focusable and use the shared icon and tooltip.
 */
export function PassiveRoutePlan({
  route,
  layout,
  reachedNodeIds,
  startLabel,
  goalsByNodeId,
  getInfo,
  getMapSelection,
  locale,
}: PassiveRoutePlanProps) {
  const copy = getPassiveRouteCopy(locale);
  const plannerCopy = getPassivePlannerCopy(locale);
  const stopById = new Map(layout.stops.map((stop) => [stop.nodeId, stop]));
  const stepById = new Map(route.steps.map((step) => [step.nodeId, step]));
  const width = toX(layout.columns - 1) + RIGHT_PX;
  const height = toY(layout.rows - 1) + PADDING_Y;
  const isReached = (nodeId: number) => reachedNodeIds.has(nodeId);
  // Reached lines are drawn last, on top of the muted ones.
  const links = [...layout.links].sort(
    (a, b) => Number(isReached(a.toNodeId)) - Number(isReached(b.toNodeId)),
  );
  const root = layout.stops.find((stop) => stop.kind === "root");

  return (
    <div className="overflow-x-auto" data-testid="passive-route-scroll">
      <div
        role="group"
        aria-label={copy.planLabel}
        data-testid="passive-route-plan"
        className="relative"
        style={{ width, height }}
      >
        <svg
          aria-hidden="true"
          width={width}
          height={height}
          className="absolute inset-0"
        >
          {links.map(({ fromNodeId, toNodeId }) => (
            <path
              key={toNodeId}
              d={toPath(stopById.get(fromNodeId)!, stopById.get(toNodeId)!)}
              fill="none"
              className={
                isReached(toNodeId)
                  ? "stroke-accent-brass-bright"
                  : "stroke-border-brass-dim"
              }
              strokeWidth={isReached(toNodeId) ? 2.5 : 1.5}
            />
          ))}
          {layout.stops
            .filter((stop) => stop.kind === "point")
            .map((stop) => (
              <circle
                key={stop.nodeId}
                data-reached={isReached(stop.nodeId)}
                cx={toX(stop.column)}
                cy={toY(stop.row)}
                r={3.5}
                strokeWidth={1.5}
                className={
                  isReached(stop.nodeId)
                    ? "fill-accent-brass-bright stroke-accent-brass-bright"
                    : "fill-surface-panel stroke-border-brass-dim"
                }
              />
            ))}
          {root && (
            <circle
              cx={toX(root.column)}
              cy={toY(root.row)}
              r={8}
              className="fill-accent-jade"
            />
          )}
        </svg>

        {root && (
          <div
            data-testid="passive-route-start"
            className="absolute left-0 text-right text-xs leading-tight font-medium text-[#8be0ac]"
            style={{ width: LEFT_PX - 14, top: toY(root.row) - 15 }}
          >
            {startLabel[0]} <br />
            {startLabel[1]}
          </div>
        )}

        {layout.stops.map((stop) => {
          if (stop.kind !== "target" && stop.kind !== "onTheWay") return null;
          const { nodeId } = stop;
          const info = getInfo(nodeId);
          const name = getDisplayName(info.node, locale);
          const reached = isReached(nodeId);
          const reachedText = reached ? copy.reached : copy.notReached;
          const position = { left: toX(stop.column), top: toY(stop.row) };

          if (stop.kind === "onTheWay") {
            return (
              <div
                key={nodeId}
                className="absolute flex -translate-x-1/2 -translate-y-1/2"
                style={position}
              >
                <PassiveNotableMarker
                  info={info}
                  selection={getMapSelection(nodeId)}
                  locale={locale}
                  ariaLabel={`${name}, ${copy.onTheWay}`}
                  dataTestId={`passive-route-way-${nodeId}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                >
                  <span className="inline-flex rounded-full bg-surface-panel ring-2 ring-accent-frost">
                    <PassiveIcon node={info.node} size="xs" dimmed={!reached} />
                  </span>
                </PassiveNotableMarker>
              </div>
            );
          }

          const step = stepById.get(nodeId)!;
          const goals = (goalsByNodeId.get(nodeId) ?? []).map((goal) =>
            getFocusTagLabel(goal, locale),
          );
          const level =
            step.priority === "must" ? plannerCopy.must : plannerCopy.nice;
          return (
            <div
              key={nodeId}
              className="absolute flex -translate-y-1/2"
              style={{ ...position, marginLeft: -15 }}
            >
              <PassiveNotableMarker
                info={info}
                selection={getMapSelection(nodeId)}
                locale={locale}
                ariaLabel={[
                  `${step.order}. ${name}`,
                  plannerCopy.points(step.addedPoints),
                  level,
                  ...goals,
                  reachedText,
                ].join(", ")}
                dataTestId={`passive-route-target-${nodeId}`}
                className="inline-flex items-center gap-2 rounded-[var(--radius-control)]"
              >
                <span className="relative inline-flex shrink-0">
                  <span
                    data-priority={step.priority}
                    className={`inline-flex rounded-full border-2 bg-surface-panel p-px ${
                      step.priority === "must" ? "border-solid" : "border-dashed"
                    } ${reached ? "border-accent-brass-bright" : "border-ink-muted"}`}
                  >
                    <PassiveIcon node={info.node} size="sm" dimmed={!reached} />
                  </span>
                  <span
                    className={`absolute -right-1.5 -bottom-1 min-w-4 rounded-[var(--radius-chip)] border border-surface-panel px-0.5 text-center font-mono text-[10px] leading-[14px] font-bold ${
                      reached
                        ? "bg-accent-brass text-[#120e08]"
                        : "bg-[#2c2415] text-ink-secondary"
                    }`}
                  >
                    {step.order}
                  </span>
                </span>
                <span className="leading-tight whitespace-nowrap">
                  <span
                    className={`block text-[13px] font-semibold ${reached ? "text-ink-primary" : "text-ink-secondary"}`}
                  >
                    <span className="border-b border-dotted border-accent-brass/70">
                      {name}
                    </span>
                  </span>
                  <span className="block pt-0.5 text-[11px] text-ink-muted">
                    +{step.addedPoints} · {level}
                    {goals.length > 0 && (
                      <span className="text-accent-jade">
                        {" "}
                        · {goals.join(", ")}
                      </span>
                    )}
                  </span>
                </span>
              </PassiveNotableMarker>
            </div>
          );
        })}
      </div>
    </div>
  );
}
