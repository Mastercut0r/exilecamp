import { createEmptyBuildPlan } from "@poe2-planner/domain";

const samplePlan = createEmptyBuildPlan({
  id: "bootstrap",
  name: "Neues Build",
  className: "Druid",
});

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-6 px-6 py-16">
      <div className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
        Schema v{samplePlan.schemaVersion} · Client-Only Workspace Ready
      </div>
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
        PoE 2 Hybrid Build &amp; Support Planner
      </h1>
      <p className="max-w-2xl text-base leading-relaxed text-slate-300">
        Monorepo-Grundgerüst steht: React + Vite + Tailwind verbunden mit{" "}
        <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sm text-amber-200">
          @poe2-planner/domain
        </code>
        . Makro-Board, Mikro-Workbench und Notable-Advisor folgen in den nächsten Stories.
      </p>
    </main>
  );
}
