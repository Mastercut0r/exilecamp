import { createEmptyBuildPlan, serializeBuildPlanJson } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { leaveOutPresentBuilds, readBuildsBackup } from "./read-builds-backup";

const build = (id: string, name = id) =>
  createEmptyBuildPlan({ id, name, className: "Druid" });
const invalid = (id: string, name = id) => ({ ...build(id, name), focusTags: null });
const state = (builds: readonly unknown[], extra: object = {}) =>
  JSON.stringify({ schemaVersion: 1, activeBuildId: null, builds, ...extra });

function read(...lines: readonly string[]) {
  const backup = readBuildsBackup(lines.join("\n"));
  if (!backup) throw new Error("Not recognised as a backup");
  return backup;
}
const names = (...lines: readonly string[]) =>
  read(...lines).builds.map(({ meta }) => meta.name);

describe("readBuildsBackup", () => {
  it("only recognises stored states", () => {
    for (const text of ["", "{ broken", "[]", "null", "{}", "broken\nbroken"]) {
      expect(readBuildsBackup(text), text).toBeNull();
    }
    expect(readBuildsBackup(serializeBuildPlanJson(build("a")))).toBeNull();
  });

  it("reads a state that is formatted over several lines", () => {
    const text = JSON.stringify(JSON.parse(state([build("a"), build("b")])), null, 2);
    expect(read(text)).toMatchObject({ lineCount: 1, problems: [], olderVersions: [] });
    expect(names(text)).toEqual(["a", "b"]);
  });

  it("collects builds from all lines, also with Windows line ends", () => {
    const lines = [state([build("a"), build("b")]), state([build("b"), build("c")]), ""];
    const backup = readBuildsBackup(lines.join("\r\n"));
    expect(backup?.builds).toEqual([build("b"), build("c"), build("a")]);
    expect(backup).toMatchObject({ lineCount: 2, problems: [], olderVersions: [] });
  });

  it("takes the most recent version and names each different older one once", () => {
    const old = state([build("a", "old")]);
    const backup = read(old, old, state([build("a", "new")]));
    expect(backup.builds).toEqual([build("a", "new")]);
    expect(backup.olderVersions).toEqual([{ build: build("a", "old"), line: 2 }]);
  });

  it("falls back to an older version if the most recent one is invalid", () => {
    const backup = read(state([build("a", "old")]), state([invalid("a", "new")]));
    expect(backup.builds).toEqual([build("a", "old")]);
    expect(backup.problems).toMatchObject([
      {
        lines: [2],
        build: { name: "new", position: 1 },
        reasons: [{ path: "focusTags" }],
        importedFromLine: 1,
      },
    ]);
  });

  it("takes all different builds with the same ID within one state", () => {
    const text = state([build("a", "one"), build("a", "two"), build("a", "one")]);
    expect(names(text)).toEqual(["one", "two"]);
    expect(read(text).olderVersions).toEqual([]);
  });

  it("names an invalid build once if several lines hold it", () => {
    const line = state([build("a"), { focusTags: [] }]);
    expect(read(line, line).problems).toMatchObject([
      { lines: [1, 2], build: { name: null, position: 2 }, importedFromLine: null },
    ]);
  });

  it("reports lines that cannot be read next to readable ones", () => {
    const backup = read(
      '{"schemaVersion":1,"builds":[{',
      state([build("future")], { schemaVersion: 99 }),
      serializeBuildPlanJson(build("single")).replace(/\n\s*/g, ""),
      state([], { builds: {} }),
      state([build("a")]),
    );
    expect(backup.builds).toEqual([build("a")]);
    expect(backup.problems.map(({ lines, reasons }) => [lines, reasons[0]!.path])).toEqual([
      [[3, 4], "builds"],
      [[2], "schemaVersion"],
      [[1], "$"],
    ]);
  });

  it("selects the build that was active most recently", () => {
    const first = state([build("a"), build("b")], { activeBuildId: "b" });
    expect(read(first).activeBuildId).toBe("b");
    expect(read(first, state([build("a")], { activeBuildId: "a" })).activeBuildId).toBe("a");
    expect(read(state([build("a")], { activeBuildId: "gone" })).activeBuildId).toBe("a");
  });
});

describe("leaveOutPresentBuilds", () => {
  const leaveOut = (existing: Parameters<typeof leaveOutPresentBuilds>[1], ...lines: readonly string[]) =>
    leaveOutPresentBuilds(read(...lines), existing);

  it("ignores the order of keys and empty optional fields", () => {
    const { meta, ...rest } = build("a");
    const { name, ...otherMeta } = meta;
    const existing = {
      passivePlan: { marks: [] },
      ...rest,
      meta: { ascendancyName: undefined, ...otherMeta, name },
    };
    expect(leaveOut([existing], state([build("a")]))).toMatchObject({
      builds: [],
      alreadyPresent: [build("a")],
    });
  });

  it("keeps builds that differ in the ID or anywhere in the content", () => {
    const changed = { ...build("a"), focusTags: ["Cold", "Wolf"] };
    const reordered = { ...changed, focusTags: ["Wolf", "Cold"] };
    const existing = [build("a"), changed, build("b", "a")];
    expect(leaveOut(existing, state([reordered]))).toMatchObject({
      builds: [reordered],
      alreadyPresent: [],
    });
  });

  it("also leaves out older versions", () => {
    const lines = ["one", "two", "three"].map((name) => state([build("a", name)]));
    expect(leaveOut([build("a", "one")], ...lines)).toMatchObject({
      builds: [build("a", "three")],
      olderVersions: [{ build: build("a", "two"), line: 2 }],
      alreadyPresent: [build("a", "one")],
    });
  });
});
