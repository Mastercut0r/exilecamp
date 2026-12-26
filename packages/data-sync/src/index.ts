import { resolveSyncConfig } from "./config.js";
import { runDataSync, runValidateCurated } from "./sync.js";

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
      `[data-sync] Done: ${summary.skillCount} skills (${summary.skillIconCount} icons, ${summary.skillCoreEffectCount} core effects, ${summary.curatedSkillCount} curated), ${summary.supportCount} supports (${summary.supportIconCount} icons, ${summary.curatedSupportCount} curated), ${summary.scalingGlossaryCount} scaling glossary entries, ${summary.profileRuleCount} profile rules, ${summary.keywordCount} ingame keywords, ${summary.treeNodeCount} tree nodes (${summary.connectedMainNotables} connected notables, ${summary.anointOnlyNotables} anoint-only, ${summary.keystoneCount} keystones).`,
    );
    console.log(
      `[data-sync] Support intents: damage=${summary.supportIntentCounts.damage}, clearAoe=${summary.supportIntentCounts.clearAoe}, controlSynergy=${summary.supportIntentCounts.controlSynergy}, utilityDefense=${summary.supportIntentCounts.utilityDefense}, unclassified=${summary.unclassifiedSupportCount}.`,
    );
    if (summary.unresolvedGemEffects.length > 0) {
      console.warn(
        `[data-sync] Warning: ${summary.unresolvedGemEffects.length} gems had no matching effect definition.`,
      );
    }
    return;
  }

  if (command === "validate-curated") {
    const config = resolveSyncConfig(restArgs);
    const result = await runValidateCurated(config);
    console.log(
      `[data-sync] Curated YAML valid: ${result.curatedSupportCount} support overrides, ${result.curatedSkillCount} skill combo overrides, ${result.germanNameCount} German name translations, ${result.scalingGlossaryCount} scaling glossary entries, ${result.profileRuleCount} profile rules.`,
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
