import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Names the German game does not use, see `data/generated/keywords.json`. */
const WRONG_TERMS: readonly { readonly term: string; readonly pattern: RegExp }[] = [
  { term: "Rausch", pattern: /wut/i },
  { term: "Widerstands-Ladung", pattern: /ausdauer-?(?:ladung|[ ,])/i },
  { term: "Energie-Ladung", pattern: /kraft-(?:ladung|[ ,])|kraftladung/i },
];

/** The same for German texts that keep the English name. */
const ENGLISH_TERMS: readonly { readonly term: string; readonly pattern: RegExp }[] = [
  { term: "Rausch", pattern: /\brage\b/i },
  { term: "Ladung", pattern: /\b(?:power|frenzy|endurance)[- ,]/i },
];

function listSourceFiles(directory: string): readonly string[] {
  return readdirSync(join(REPO_ROOT, directory), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(REPO_ROOT, directory, file));
}

function listCuratedFiles(): readonly string[] {
  return readdirSync(join(REPO_ROOT, "data/curated"))
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => join(REPO_ROOT, "data/curated", file));
}

function findLines(
  files: readonly string[],
  isWrong: (line: string) => boolean,
): readonly string[] {
  return files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, index) =>
        isWrong(line) ? [`${relative(REPO_ROOT, file)}:${index + 1} ${line.trim()}`] : [],
      ),
  );
}

describe("German terms match the game (#380, #400)", () => {
  const sourceFiles = [
    ...listSourceFiles("apps/web/src"),
    ...listSourceFiles("packages/domain/src"),
  ];
  const curatedFiles = listCuratedFiles();

  it("reads the app texts and the curated texts", () => {
    expect(sourceFiles.length).toBeGreaterThan(50);
    expect(curatedFiles.length).toBeGreaterThan(5);
  });

  it.each(WRONG_TERMS)("says $term instead of $pattern", ({ pattern }) => {
    const found = findLines(
      [...sourceFiles, ...curatedFiles],
      // Names of skills keep their word, and the search still knows the former terms.
      (line) => pattern.test(line) && !/^\s*(?:- name:|searchAliases:)/.test(line),
    );
    expect(found).toEqual([]);
  });

  it.each(ENGLISH_TERMS)("says $term instead of $pattern in German texts", ({ pattern }) => {
    const found = findLines([...sourceFiles, ...curatedFiles], (line) => {
      const german = /\bde:\s*(["'`])(.*?)\1/.exec(line)?.[2];
      return german !== undefined && pattern.test(german);
    });
    expect(found).toEqual([]);
  });
});
