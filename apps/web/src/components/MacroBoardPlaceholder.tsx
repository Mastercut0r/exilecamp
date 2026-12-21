import {
  getFocusTagLabel,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";

interface MacroBoardPlaceholderProps {
  readonly build: BuildPlan;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}

export function MacroBoardPlaceholder({
  build,
  locale,
  messages,
}: MacroBoardPlaceholderProps) {
  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;

  return (
    <section className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/35 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
          {messages.macroPlaceholder.badge}
        </span>
        <h2 className="text-base font-semibold text-slate-200">
          {messages.macroPlaceholder.title}
        </h2>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
        {messages.macroPlaceholder.description}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className="font-medium text-slate-300">
          {messages.macroPlaceholder.readyProfileLabel}
        </span>
        <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-medium text-slate-200">
          {classSummary}
        </span>
        {build.focusTags.length === 0 ? (
          <span className="italic text-slate-500">
            {messages.macroPlaceholder.noTagsSelected}
          </span>
        ) : (
          build.focusTags.map((tagId) => (
            <span
              key={tagId}
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-200"
            >
              {getFocusTagLabel(tagId, locale)}
            </span>
          ))
        )}
      </div>
    </section>
  );
}
