import { resolveSyncConfig } from "./config.js";
import { runDataSync } from "./sync.js";

async function main(): Promise<void> {
  const command = process.argv[2] ?? "help";
  const restArgs = process.argv.slice(3);

  if (command === "sync") {
    const config = resolveSyncConfig(restArgs);
    console.log(
      `[data-sync] Syncing ${config.sourceRepo}@${config.sourceRef} (tree ${config.treeVersion})${config.offline ? " [offline]" : ""}...`,
    );
    const summary = await runDataSync(config);
    console.log(
      `[data-sync] Done: ${summary.skillCount} skills, ${summary.supportCount} supports, ${summary.treeNodeCount} tree nodes (${summary.connectedMainNotables} connected notables, ${summary.anointOnlyNotables} anoint-only, ${summary.keystoneCount} keystones).`,
    );
    if (summary.unresolvedGemEffects.length > 0) {
      console.warn(
        `[data-sync] Warning: ${summary.unresolvedGemEffects.length} gems had no matching effect definition.`,
      );
    }
    return;
  }

  if (command === "validate-curated") {
    console.log(
      "[data-sync] Curated YAML validation will be implemented in S1.3.",
    );
    return;
  }

  console.log(
    "Usage: tsx src/index.ts <sync [--offline] [--refresh] [--repo ...] [--ref ...] [--tree-version ...] | validate-curated>",
  );
}

main().catch((err: unknown) => {
  console.error("[data-sync] Failed:", err);
  process.exitCode = 1;
});
