import {
  getFocusTagLabel,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { Button, Callout, SectionPanel, StatusBadge, SurfaceCard } from "./ui";

export interface PassiveTreePreviewProps {
  readonly build: BuildPlan;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onGoToProfile: () => void;
  readonly onGoToMacroBoard: () => void;
}

export function PassiveTreePreview({
  build,
  locale,
  messages,
  onGoToProfile,
  onGoToMacroBoard,
}: PassiveTreePreviewProps) {
  const copy = messages.passiveTreePreview;
  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;

  const focusTagLabels = build.focusTags.map((tagId) =>
    getFocusTagLabel(tagId, locale),
  );
  const importedNodeCount = build.meta.importedNodeIds.length;

  return (
    <SectionPanel
      aria-labelledby="passive-tree-preview-heading"
      title={
        <span id="passive-tree-preview-heading">{copy.sectionTitle}</span>
      }
      headerMeta={
        <StatusBadge variant="highlight">{copy.comingSoonBadge}</StatusBadge>
      }
      headerAction={
        <>
          <Button variant="secondary" size="sm" onClick={onGoToProfile}>
            {copy.editProfileButton}
          </Button>
          <Button variant="primary" size="sm" onClick={onGoToMacroBoard}>
            {copy.backToMacroButton}
          </Button>
        </>
      }
      padding="md"
    >
      <div className="space-y-6">
        <div className="max-w-3xl space-y-2">
          <h3 className="text-lg font-semibold tracking-tight text-ink-primary sm:text-xl">
            {copy.heading}
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {copy.description}
          </p>
        </div>

        {/* Live build context that will feed the Notable-Advisor */}
        <Callout tone="brass" title={copy.buildContextHeading}>
          <div className="mt-1 grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                {copy.classSummaryLabel}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-ink-primary">
                {classSummary}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                {copy.focusTagsLabel} ({focusTagLabels.length})
              </div>
              <div className="mt-0.5 text-sm text-ink-secondary">
                {focusTagLabels.length > 0
                  ? focusTagLabels.slice(0, 5).join(" · ") +
                    (focusTagLabels.length > 5
                      ? ` · +${focusTagLabels.length - 5}`
                      : "")
                  : copy.focusTagsEmpty}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                {copy.importedNodesLabel}
              </div>
              <div className="mt-0.5 font-mono text-sm text-ink-secondary">
                {importedNodeCount > 0
                  ? `${importedNodeCount} ${messages.navigation.treeNodesSuffix}`
                  : copy.importedNodesEmpty}
              </div>
            </div>
          </div>
        </Callout>

        {/* Roadmap capabilities */}
        <div className="grid gap-4 md:grid-cols-3">
          <SurfaceCard padding="md" className="space-y-1.5">
            <div className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
              {copy.featureBfsTitle}
            </div>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {copy.featureBfsDescription}
            </p>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-1.5">
            <div className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
              {copy.featurePathTitle}
            </div>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {copy.featurePathDescription}
            </p>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-1.5">
            <div className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
              {copy.featureSyncTitle}
            </div>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {copy.featureSyncDescription}
            </p>
          </SurfaceCard>
        </div>
      </div>
    </SectionPanel>
  );
}
