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
  { term: "Gefährte", pattern: /begleiter/i },
  { term: "Festsetzen", pattern: /festnagel|festgenagel|\bnagel\w*\b.*\bfest\b/i },
  { term: "Lähmen", pattern: /behinder/i },
  { term: "Hieb", pattern: /schmetterschl/i },
  // Case-sensitive, so that ids such as `ManaFlaskCharges` do not count.
  { term: "Fläschchen", pattern: /(?:Lebens|Mana)-?flas(?:k|che)|Flask-[A-ZÄÖÜ]/ },
];

/** The same for German texts that keep the English name. */
const ENGLISH_TERMS: readonly { readonly term: string; readonly pattern: RegExp }[] = [
  { term: "Rausch", pattern: /\brage\b/i },
  { term: "Ladung", pattern: /\b(?:power|frenzy|endurance)[- ,]/i },
  { term: "Phiole", pattern: /\bcharms?\b/i },
  { term: "Fläschchen", pattern: /flask|flasche/i },
  // Flasks and Charms have "Füllungen". "Ladungen" are Power, Frenzy and Endurance Charges.
  { term: "Füllung", pattern: /(?:fläschchen|phiole)[^.]*ladung|ladung[^.]*(?:fläschchen|phiole)/i },
  { term: "Gefährte", pattern: /\bcompanions?\b/i },
  { term: "Götze", pattern: /\bidole?[ns]?\b/i },
  { term: "Wille", pattern: /\bspirits?\b/i },
  { term: "Anfälligkeit", pattern: /\bexposures?\b/i },
  { term: "Festsetzen", pattern: /\bpin(?:ned|ning|s)?\b/i },
  { term: "Lindwurm", pattern: /\bwyvern/i },
  { term: "Lähmen", pattern: /\bhinder(?:ed|ing|s)?\b/i },
  { term: "Stärkung", pattern: /(?<!de)buff/i },
  { term: "Schwächung", pattern: /debuff/i },
  { term: "Beeinträchtigung", pattern: /ailment|\bailm\b/i },
  { term: "Hieb", pattern: /\bslam/i },
  { term: "Schlag", pattern: /\bstrikes?\b/i },
  { term: "Abstammung", pattern: /\blineage/i },
  { term: "Finaler Schlag", pattern: /abschlussschl/i },
];

/** German texts keep the English names of skills and passives, e.g. "Furious Slam". */
const PROPER_NAMES: readonly string[] = ["skills", "supports", "tree"].flatMap((file) => {
  const content = readFileSync(join(REPO_ROOT, `data/generated/${file}.json`), "utf8");
  return [...content.matchAll(/"name": ?"([^"]* [^"]*)"/g)]
    .map((match) => match[1]!)
    .filter((name) => ENGLISH_TERMS.some(({ pattern }) => pattern.test(name)));
});

const withoutProperNames = (text: string): string =>
  PROPER_NAMES.reduce((rest, name) => rest.replaceAll(name, ""), text);

const STRING = String.raw`(["'\`])((?:\\.|(?!\1)[^\\])*)\1`;
const TEXT_RE = new RegExp(STRING, "g");
/** `de: "…"` and the German side of `de ? "…" : "…"`, also on the next line. */
const GERMAN_TEXT_RE = new RegExp(String.raw`(?:\bde:|\bde"?\s*\?)\s*${STRING}`, "g");

/** The start of a whole block of German texts: `de: {`, `…_DE = {`, or the terms of `support-labels.ts`. */
const GERMAN_BLOCK_RE = /^(\s*).*(?:\bde:|_DE\b.*=|: Terms =) \{$/;

/** The German texts of a file with their lines. `i18n/de.ts` holds nothing else. */
function listGermanTexts(file: string): readonly { readonly line: number; readonly text: string }[] {
  const content = readFileSync(file, "utf8");
  const lines = content.split("\n");
  const listLineTexts = (line: string, index: number) =>
    [...line.replace(/\$\{[^}]*\}/g, "").matchAll(TEXT_RE)].map((match) => ({
      line: index + 1,
      text: match[2]!,
    }));
  if (file.endsWith(join("i18n", "de.ts"))) return lines.flatMap(listLineTexts);

  let blockEnd: string | undefined;
  const blockTexts = lines.flatMap((line, index) => {
    if (blockEnd === undefined) {
      const start = GERMAN_BLOCK_RE.exec(line);
      if (start) blockEnd = `${start[1]}}`;
      return [];
    }
    if (line.startsWith(blockEnd)) {
      blockEnd = undefined;
      return [];
    }
    // The keys are English.
    return listLineTexts(line.replace(/^\s*"[^"]*":/, ""), index);
  });
  return [
    ...blockTexts,
    ...[...content.matchAll(GERMAN_TEXT_RE)].map((match) => ({
      line: content.slice(0, match.index).split("\n").length,
      text: match[2]!,
    })),
  ];
}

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

describe("German terms match the game (#380, #400, #419, #424, #436, #437, #459)", () => {
  const sourceFiles = [
    ...listSourceFiles("apps/web/src"),
    ...listSourceFiles("packages/domain/src"),
  ];
  const curatedFiles = listCuratedFiles();
  const germanTexts = [...sourceFiles, ...curatedFiles].flatMap((file) =>
    listGermanTexts(file).map((entry) => ({ file, ...entry })),
  );

  it("reads the app texts and the curated texts", () => {
    expect(sourceFiles.length).toBeGreaterThan(50);
    expect(curatedFiles.length).toBeGreaterThan(5);
  });

  it("reads whole blocks of German texts", () => {
    const read = (file: string) =>
      listGermanTexts(join(REPO_ROOT, "apps/web/src/i18n", file)).map(({ text }) => text);
    expect(read("support-gain.ts")).toContain("Die Stärkung ist öfter aktiv.");
    expect(read("support-labels.ts")).toContain("Schläge sind durch Ahnen verstärkt");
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
    const found = germanTexts
      .filter(({ text }) => pattern.test(text) && pattern.test(withoutProperNames(text)))
      .map(({ file, line, text }) => `${relative(REPO_ROOT, file)}:${line} ${text.trim()}`);
    expect(found).toEqual([]);
  });
});
