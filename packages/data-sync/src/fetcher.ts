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

async function loadGitHubRawFile(params: {
  readonly repo: string;
  readonly ref: string;
  readonly cachePath: string;
  readonly relativeRepoPath: string;
  readonly offline: boolean;
  readonly refresh: boolean;
}): Promise<string> {
  if (!params.refresh && (await fileExists(params.cachePath))) {
    return readFile(params.cachePath, "utf8");
  }

  if (params.offline) {
    throw new Error(
      `Offline mode enabled, but cached file is missing: ${params.cachePath}`,
    );
  }

  const url = `https://raw.githubusercontent.com/${params.repo}/${params.ref}/${params.relativeRepoPath}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const content = await response.text();
  await mkdir(path.dirname(params.cachePath), { recursive: true });
  await writeFile(params.cachePath, content, "utf8");
  return content;
}

async function loadGitHubRawBinaryFile(params: {
  readonly repo: string;
  readonly ref: string;
  readonly cachePath: string;
  readonly relativeRepoPath: string;
  readonly offline: boolean;
  readonly refresh: boolean;
}): Promise<Buffer> {
  if (!params.refresh && (await fileExists(params.cachePath))) {
    return readFile(params.cachePath);
  }

  if (params.offline) {
    throw new Error(
      `Offline mode enabled, but cached file is missing: ${params.cachePath}`,
    );
  }

  const url = `https://raw.githubusercontent.com/${params.repo}/${params.ref}/${params.relativeRepoPath}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const content = Buffer.from(await response.arrayBuffer());
  await mkdir(path.dirname(params.cachePath), { recursive: true });
  await writeFile(params.cachePath, content);
  return content;
}

export async function loadPob2File(
  config: SyncConfig,
  relativeRepoPath: string,
): Promise<string> {
  const safeRef = config.sourceRef.replace(/[^a-zA-Z0-9._-]/g, "_");
  const cachePath = path.join(config.cacheDir, safeRef, relativeRepoPath);

  return loadGitHubRawFile({
    repo: config.sourceRepo,
    ref: config.sourceRef,
    cachePath,
    relativeRepoPath,
    offline: config.offline,
    refresh: config.refresh,
  });
}

export async function loadPob2BinaryFile(
  config: SyncConfig,
  relativeRepoPath: string,
): Promise<Buffer> {
  const safeRef = config.sourceRef.replace(/[^a-zA-Z0-9._-]/g, "_");
  const cachePath = path.join(config.cacheDir, safeRef, relativeRepoPath);

  return loadGitHubRawBinaryFile({
    repo: config.sourceRepo,
    ref: config.sourceRef,
    cachePath,
    relativeRepoPath,
    offline: config.offline,
    refresh: config.refresh,
  });
}

export async function loadRepoeFile(
  config: SyncConfig,
  relativeRepoPath: string,
): Promise<string> {
  const safeRef = config.repoeRef.replace(/[^a-zA-Z0-9._-]/g, "_");
  const cachePath = path.join(
    config.cacheDir,
    "repoe-poe2",
    safeRef,
    relativeRepoPath,
  );

  return loadGitHubRawFile({
    repo: config.repoeRepo,
    ref: config.repoeRef,
    cachePath,
    relativeRepoPath,
    offline: config.offline,
    refresh: config.refresh,
  });
}

export async function loadOptionalRepoeFile(
  config: SyncConfig,
  relativeRepoPath: string,
): Promise<string | undefined> {
  try {
    return await loadRepoeFile(config, relativeRepoPath);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("HTTP 404") ||
        (config.offline && error.message.includes("cached file is missing")))
    ) {
      return undefined;
    }
    throw error;
  }
}
