import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SyncConfig } from "./config.js";

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function loadPob2File(
  config: SyncConfig,
  relativeRepoPath: string,
): Promise<string> {
  const safeRef = config.sourceRef.replace(/[^a-zA-Z0-9._-]/g, "_");
  const cachePath = path.join(config.cacheDir, safeRef, relativeRepoPath);

  if (!config.refresh && (await fileExists(cachePath))) {
    return readFile(cachePath, "utf8");
  }

  if (config.offline) {
    throw new Error(
      `Offline mode enabled, but cached file is missing: ${cachePath}`,
    );
  }

  const url = `https://raw.githubusercontent.com/${config.sourceRepo}/${config.sourceRef}/${relativeRepoPath}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const content = await response.text();
  await mkdir(path.dirname(cachePath), { recursive: true });
  await writeFile(cachePath, content, "utf8");
  return content;
}
