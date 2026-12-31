import { readFile } from "node:fs/promises";
import path from "node:path";
import type { GeneratedTreeDataset } from "@poe2-planner/domain";
import { formatAscendancyReport } from "./ascendancy-report.js";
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
      `[data-sync] Done: ${summary.skillCount} skills (${summary.skillIconCount} icons, ${summary.skillCoreEffectCount} core effects, ${summary.secondarySkillCount} secondary skills, ${summary.skillLevelTableCount} level tables, ${summary.curatedSkillCount} curated), ${summary.supportCount} supports (${summary.supportIconCount} icons, ${summary.curatedSupportCount} curated), ${summary.scalingGlossaryCount} scaling glossary entries, ${summary.profileRuleCount} profile rules, ${summary.keywordCount} ingame keywords, ${summary.treeNodeCount} tree nodes (${summary.connectedMainNotables} connected notables, ${summary.anointOnlyNotables} anoint-only, ${summary.keystoneCount} keystones).`,
    );
    console.log(
      `[data-sync] Support intents: damage=${summary.supportIntentCounts.damage}, clearAoe=${summary.supportIntentCounts.clearAoe}, controlSynergy=${summary.supportIntentCounts.controlSynergy}, utilityDefense=${summary.supportIntentCounts.utilityDefense}, unclassified=${summary.unclassifiedSupportCount}.`,
    );
    console.log(
      `[data-sync] Passive icons: ${summary.passiveIconCount} total (${summary.passiveIconsWritten} written, ${summary.passiveIconsUnchanged} unchanged, ${summary.passiveIconsRemoved} removed), ${summary.skippedPassiveIcons.length} skipped.`,
    );
    for (const skipped of summary.skippedPassiveIcons) {
      console.warn(
        `[data-sync] Skipped passive icon "${skipped.rawIconPath}": ${skipped.reason}.`,
      );
    }
    const { notablesWithoutIcon, grantsWithoutSkill, namesWithoutGerman } =
      summary.ascendancyDataGaps;
    if (notablesWithoutIcon.length > 0) {
      console.warn(
        `[data-sync] Warning: ${notablesWithoutIcon.length} ascendancy notables have no icon: ${notablesWithoutIcon.join(", ")}.`,
      );
    }
    if (grantsWithoutSkill.length > 0) {
      console.warn(
        `[data-sync] Warning: ${grantsWithoutSkill.length} skills granted by ascendancies are not in the skill catalog: ${grantsWithoutSkill.join(", ")}.`,
      );
    }
    if (namesWithoutGerman.length > 0) {
      console.warn(
        `[data-sync] Warning: ${namesWithoutGerman.length} names of ascendancy nodes, options and variants have no German translation: ${namesWithoutGerman.join(", ")}.`,
      );
    }
    if (summary.unresolvedGemEffects.length > 0) {
      console.warn(
        `[data-sync] Warning: ${summary.unresolvedGemEffects.length} gems had no matching effect definition.`,
      );
    }
    if (summary.unresolvedSecondaryEffects.length > 0) {
      console.warn(
        `[data-sync] Warning: ${summary.unresolvedSecondaryEffects.length} secondary effects have no definition in the loaded files: ${summary.unresolvedSecondaryEffects.join(", ")}.`,
      );
    }
    return;
  }

  if (command === "validate-curated") {
    const config = resolveSyncConfig(restArgs);
    const result = await runValidateCurated(config);
    console.log(
      `[data-sync] Curated YAML valid: ${result.curatedSupportCount} support overrides, ${result.curatedSkillCount} skill combo overrides, ${result.germanNameCount} German name translations, ${result.scalingGlossaryCount} scaling glossary entries, ${result.profileRuleCount} profile rules, ${result.passiveCount} passives.`,
    );
    return;
  }

  if (command === "ascendancy-report") {
    const { outputDir } = resolveSyncConfig(restArgs);
    const treeJson = await readFile(path.join(outputDir, "tree.json"), "utf8");
    console.log(
      formatAscendancyReport(JSON.parse(treeJson) as GeneratedTreeDataset),
    );
    return;
  }

  console.log(
    "Usage: tsx src/index.ts <sync [--offline] [--refresh] [--repo ...] [--ref ...] [--tree-version ...] | validate-curated | ascendancy-report>",
  );
}

main().catch((err: unknown) => {
  console.error("[data-sync] Failed:", err);
  process.exitCode = 1;
});
