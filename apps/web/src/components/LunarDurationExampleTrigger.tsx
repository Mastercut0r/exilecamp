import type {
  LunarBlessingDurationModel,
  SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { InfoTrigger } from "./ui";

export interface LunarDurationExampleTriggerProps {
  readonly model: LunarBlessingDurationModel;
  readonly skillName: string;
  readonly supportName: string;
  readonly otherStageName?: string;
  /** When multiple duration sources exist in a variant, pass the combined variant label to separate this gem's contribution. */
  readonly variantDurationTotalDisplay?: string;
  readonly locale: SupportedLocale;
  readonly copy: UiMessages["supportExplorer"]["lunarDurationExample"];
  readonly dataTestId?: string;
  readonly defaultOpen?: boolean;
}

function formatSeconds(
  value: number,
  locale: SupportedLocale,
  options?: { readonly signed?: boolean; readonly fixedDecimals?: boolean },
): string {
  const formatter = new Intl.NumberFormat(locale, {
    minimumFractionDigits: options?.fixedDecimals ? 2 : 0,
    maximumFractionDigits: 2,
    signDisplay: options?.signed ? "exceptZero" : "auto",
  });
  return `${formatter.format(value)} s`;
}

function formatPercent(
  value: number,
  locale: SupportedLocale,
  maxFractionDigits: number,
): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    signDisplay: "exceptZero",
    maximumFractionDigits: maxFractionDigits,
  }).format(value / 100);
}

/**
 * Reusable Class 4 InfoTrigger (#170 pattern) explaining how Prolonged Duration I/II
 * interacts with Lunar Blessing's base duration + Rage bonus.
 */
export function LunarDurationExampleTrigger({
  model,
  skillName,
  supportName,
  otherStageName,
  variantDurationTotalDisplay,
  locale,
  copy,
  dataTestId = "lunar-duration-example",
  defaultOpen = false,
}: LunarDurationExampleTriggerProps) {
  const gemModifier = formatPercent(model.gemBonusPercent, locale, 0);
  const baseSecondsText = formatSeconds(model.baseDurationSeconds, locale);
  const perRageSecondsText = formatSeconds(model.bonusSecondsPerRage, locale);
  const addedVsEmptyText = formatSeconds(model.addedBaseSeconds, locale, {
    signed: true,
    fixedDecimals: true,
  });

  const highRageRow = model.rows[model.rows.length - 1];
  const exampleRage = highRageRow?.rage ?? 30;

  const stageComparison = model.stageComparison;
  const stageComparisonText =
    stageComparison && otherStageName
      ? stageComparison.deltaSecondsVsOtherStage >= 0
        ? copy.stageComparisonHigher(
            supportName,
            addedVsEmptyText,
            otherStageName,
            formatSeconds(stageComparison.deltaSecondsVsOtherStage, locale, {
              signed: true,
              fixedDecimals: true,
            }),
          )
        : copy.stageComparisonLower(
            supportName,
            addedVsEmptyText,
            otherStageName,
            formatSeconds(
              Math.abs(stageComparison.deltaSecondsVsOtherStage),
              locale,
              { signed: true, fixedDecimals: true },
            ),
          )
      : copy.singleStageDelta(supportName, addedVsEmptyText);

  return (
    <InfoTrigger
      tone="brass"
      aria-label={`${copy.title} · ${supportName}`}
      dataTestId={dataTestId}
      defaultOpen={defaultOpen}
      tooltipInteractive
      tooltipClassName="max-h-[calc(100dvh-24px)] !w-[340px] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain"
      tooltipContent={
        <div
          className="space-y-2 text-xs leading-relaxed text-ink-secondary"
          data-testid={`${dataTestId}-content`}
        >
          <p className="font-display text-sm font-semibold text-accent-brass-bright">
            {copy.title}
          </p>

          {variantDurationTotalDisplay && (
            <p
              className="rounded-[var(--radius-chip)] border-l-2 border-accent-brass bg-accent-brass/[0.08] px-2 py-1 text-[11px] leading-snug text-ink-primary"
              data-testid={`${dataTestId}-multi-source`}
            >
              {copy.multipleSourcesNote(
                supportName,
                gemModifier,
                variantDurationTotalDisplay,
              )}
            </p>
          )}

          <p>
            <strong className="font-semibold text-ink-primary">
              {copy.verifiedFactsLabel}
            </strong>{" "}
            {copy.verifiedFacts(
              skillName,
              baseSecondsText,
              perRageSecondsText,
              supportName,
              gemModifier,
            )}
          </p>

          <p>
            <strong className="font-semibold text-accent-brass-bright">
              {copy.modelAssumptionLabel}
            </strong>{" "}
            {copy.modelAssumption(baseSecondsText, exampleRage)}
          </p>

          <table className="w-full border-y border-border-hairline py-1.5 text-left tabular-nums">
            <thead>
              <tr className="border-b border-border-hairline text-[11px] text-ink-muted">
                <th className="py-1 pr-2 font-semibold">
                  {copy.tableHeaderRage}
                </th>
                <th className="py-1 pr-2 font-semibold">
                  {copy.tableHeaderWithoutGem}
                </th>
                <th className="py-1 font-semibold text-accent-frost">
                  {supportName} ({gemModifier})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline/60">
              {model.rows.map((row) => (
                <tr key={row.rage}>
                  <td className="py-1 pr-2 font-mono text-ink-primary">
                    {row.rage.toLocaleString(locale)}
                  </td>
                  <td className="py-1 pr-2 font-mono text-ink-primary">
                    {formatSeconds(row.withoutGemSeconds, locale, {
                      fixedDecimals: true,
                    })}
                  </td>
                  <td className="py-1 font-mono text-accent-frost">
                    <span className="font-semibold">
                      {formatSeconds(row.withGemSeconds, locale, {
                        fixedDecimals: true,
                      })}
                    </span>{" "}
                    <span className="text-[11px] text-ink-secondary">
                      (
                      {formatSeconds(row.addedSeconds, locale, {
                        signed: true,
                        fixedDecimals: true,
                      })}{" "}
                      · {formatPercent(row.relativeGainPercent, locale, 1)})
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="text-ink-primary">{stageComparisonText}</p>

          {highRageRow && (
            <p className="text-[11px] text-ink-muted">
              {copy.alternativeIfRageScales(
                highRageRow.rage,
                supportName,
                formatSeconds(highRageRow.ifRageAlsoScaledSeconds, locale, {
                  fixedDecimals: true,
                }),
              )}
            </p>
          )}
        </div>
      }
    >
      {copy.trigger}
    </InfoTrigger>
  );
}
