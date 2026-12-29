import {
  PROLONGED_DURATION_STAGE_ONE_ID,
  type LunarBlessingDurationModel,
  type SupportedLocale,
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
  fractionDigits: number,
): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value / 100);
}

/**
 * Reusable Class 4 InfoTrigger (#170 / #200 / #202) showing how Prolonged Duration I/II
 * extends Lunar Blessing's base duration across fixed Rage examples up to 48 Rage.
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
  const titleText = copy.title(skillName, supportName);
  const gemModifier = formatPercent(model.gemBonusPercent, locale, 0);
  const perRageSecondsText = formatSeconds(model.bonusSecondsPerRage, locale);
  const addedVsEmptyText = formatSeconds(model.addedBaseSeconds, locale, {
    signed: true,
    fixedDecimals: true,
  });

  const minRageRow = model.rows[0];
  const highRageRow = model.rows[model.rows.length - 1];
  const showStageTwoComparison =
    Boolean(otherStageName) &&
    model.stageComparison !== undefined &&
    model.stageComparison.deltaSecondsVsOtherStage > 0;

  const deltaVsStageOneText = showStageTwoComparison
    ? formatSeconds(model.stageComparison!.deltaSecondsVsOtherStage, locale, {
        fixedDecimals: true,
      })
    : undefined;

  const footnoteText =
    model.supportId === PROLONGED_DURATION_STAGE_ONE_ID
      ? copy.footnoteStageOne(minRageRow?.rage ?? 0, highRageRow?.rage ?? 48)
      : copy.footnoteStageTwo;

  return (
    <InfoTrigger
      tone="brass"
      aria-label={titleText}
      dataTestId={dataTestId}
      defaultOpen={defaultOpen}
      tooltipInteractive
      tooltipClassName="max-h-[calc(100dvh-24px)] !w-[336px] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain"
      tooltipContent={
        <div
          className="space-y-2.5 text-xs leading-relaxed text-ink-secondary"
          data-testid={`${dataTestId}-content`}
        >
          <p className="font-display text-sm font-semibold text-accent-brass-bright">
            {titleText}
          </p>

          <p>
            <strong className="font-semibold text-ink-primary">
              {copy.leadHighlightModifier(gemModifier)}
            </strong>
            {copy.leadConnector}
            <strong className="font-semibold text-ink-primary">
              {addedVsEmptyText}
            </strong>
            {copy.leadAfterAdded(perRageSecondsText)}
          </p>

          <table className="w-full border-y border-border-hairline text-right tabular-nums">
            <thead>
              <tr className="border-b border-border-hairline text-[11px] text-ink-secondary">
                <th className="py-1 pr-2 font-semibold whitespace-nowrap">
                  {copy.tableHeaderRage}
                </th>
                <th className="py-1 px-2 font-semibold whitespace-nowrap">
                  {copy.tableHeaderWithoutGem}
                </th>
                <th className="py-1 px-2 font-semibold whitespace-nowrap">
                  {copy.tableHeaderWithGem}
                </th>
                <th className="py-1 pl-2 font-semibold whitespace-nowrap">
                  {copy.tableHeaderGain}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline/60 font-mono text-[11px]">
              {model.rows.map((row) => {
                const isHighRage = row.rage === highRageRow?.rage;
                return (
                  <tr key={row.rage}>
                    <td className="py-1 pr-2 text-ink-primary whitespace-nowrap">
                      {row.rage.toLocaleString(locale)}
                    </td>
                    <td className="py-1 px-2 text-ink-primary whitespace-nowrap">
                      {formatSeconds(row.withoutGemSeconds, locale, {
                        fixedDecimals: true,
                      })}
                    </td>
                    <td className="py-1 px-2 text-ink-primary whitespace-nowrap">
                      {formatSeconds(row.withGemSeconds, locale, {
                        fixedDecimals: true,
                      })}
                    </td>
                    <td
                      className={
                        isHighRage
                          ? "py-1 pl-2 font-bold text-ink-primary whitespace-nowrap"
                          : "py-1 pl-2 text-ink-secondary whitespace-nowrap"
                      }
                    >
                      {formatPercent(row.relativeGainPercent, locale, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {highRageRow && (
            <p>
              <strong className="font-semibold text-ink-primary">
                {copy.takeawayLead(
                  highRageRow.rage,
                  formatPercent(highRageRow.relativeGainPercent, locale, 1),
                )}
              </strong>{" "}
              {copy.takeawayExplanation(skillName)}
            </p>
          )}

          {deltaVsStageOneText && (
            <p>
              {copy.stageTwoVsOnePrefix}
              <strong className="font-semibold text-ink-primary">
                {deltaVsStageOneText}
              </strong>
              .
            </p>
          )}

          {variantDurationTotalDisplay && (
            <p
              className="text-[11px] leading-snug text-ink-secondary"
              data-testid={`${dataTestId}-multi-source`}
            >
              {copy.multipleSourcesNote(
                supportName,
                gemModifier,
                variantDurationTotalDisplay,
              )}
            </p>
          )}

          <p className="italic text-[11px] leading-snug text-ink-secondary">
            {footnoteText}
          </p>
        </div>
      }
    >
      {copy.trigger}
    </InfoTrigger>
  );
}
