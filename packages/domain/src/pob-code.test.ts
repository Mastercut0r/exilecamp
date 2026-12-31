import { deflateSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import realCodes from "./__fixtures__/pob-codes.json";
import {
  MAX_POB_CODE_LENGTH,
  PobImportError,
  decodePobCode,
  parsePobXml,
} from "./pob-code.js";

function getError(run: () => unknown): PobImportError {
  try {
    run();
  } catch (error) {
    if (error instanceof PobImportError) return error;
    throw error;
  }
  throw new Error("Expected a PobImportError");
}

const encode = (xml: string) => deflateSync(xml).toString("base64url");
const decode = (code: string) => inflateSync(decodePobCode(code)).toString();

const BUILD = '<Build className="Witch" ascendClassName="None" level="1"/>';
/** Written by hand, unlike the codes in `pob-codes.json`. */
const pobXml = (content: string) => `<PathOfBuilding2>${content}</PathOfBuilding2>`;

describe("decodePobCode", () => {
  it.each(realCodes)("decodes the real code of $source like Node", ({ code }) => {
    expect(Buffer.from(decodePobCode(code))).toEqual(Buffer.from(code, "base64url"));
    expect(decode(code)).toContain("<PathOfBuilding2>");
  });

  it("ignores line breaks and accepts standard base64 with padding", () => {
    const { code } = realCodes[0]!;
    const standard = Buffer.from(code, "base64url").toString("base64");
    const wrapped = ` ${standard.replace(/(.{76})/g, "$1\r\n")}\n`;
    expect(decode(wrapped)).toBe(decode(code));
  });

  it.each([
    ["empty", " \n "],
    ["link", "https://pobb.in/abcDEF123"],
    ["link", "pobb.in/abcDEF123"],
    ["link", "pob2://pobbin/abcDEF123"],
    ["notACode", "Cyclone Duelist!"],
    ["notACode", "eNrt*Vtz"],
    ["notACode", '{"schemaVersion":1}'],
    // Valid base64, but no zlib data.
    ["notACode", "SGVsbG8gV29ybGQ"],
    ["notACode", "A"],
    ["tooLarge", "e".repeat(MAX_POB_CODE_LENGTH + 1)],
  ])("reports %s", (expected, text) => {
    expect(getError(() => decodePobCode(text)).code).toBe(expected);
  });
});

describe("parsePobXml", () => {
  it("reads class, ascendancy, level and the active of several trees and skill sets", () => {
    const code = realCodes.find(({ source }) => source.endsWith("/3116"))!.code;
    const pob = parsePobXml(decode(code));
    expect(pob).toMatchObject({
      className: "Witch",
      ascendancyName: "Blood Mage",
      level: 97,
      treeCount: 3,
      skillSetCount: 3,
      skillSetTitle: "Late Endgame",
    });
    expect([...pob.tree!.weaponSetCounts]).toEqual([
      [1, 24],
      [2, 24],
    ]);
  });

  it.each([
    ["pob1", "<PathOfBuilding><Build className='Witch'/></PathOfBuilding>"],
    ["notPob", "<html/>"],
    ["notPob", pobXml("")],
    ["notPob", pobXml('<Build level="3" className="nil"/>')],
    [
      "notPob",
      `<!DOCTYPE x [<!ENTITY a "aaaa">]>${pobXml('<Build className="&a;"/>')}`,
    ],
    ["damaged", ""],
    ["damaged", "Hello"],
    ["damaged", `<PathOfBuilding2>${BUILD}`],
    ["damaged", pobXml('<Build className="Witch>')],
    ["tooLarge", pobXml("<a>".repeat(100))],
    [
      "tooLarge",
      pobXml(
        `${BUILD}<Skills><SkillSet id="1">${"<Skill/>".repeat(301)}</SkillSet></Skills>`,
      ),
    ],
    [
      "tooLarge",
      pobXml(
        `${BUILD}<Skills><SkillSet id="1"><Skill>${"<Gem/>".repeat(65)}</Skill></SkillSet></Skills>`,
      ),
    ],
  ])("reports %s", (expected, xml) => {
    expect(getError(() => parsePobXml(xml)).code).toBe(expected);
  });

  it("limits the numbers of tree and level like PoB2", () => {
    const parse = (activeSpec: string, level: string) =>
      parsePobXml(
        pobXml(
          `<Build className="Witch" level="${level}"/><Tree activeSpec="${activeSpec}"><Spec title="a" nodes="1"/><Spec title="b" nodes="2,2,x,3"/></Tree>`,
        ),
      );
    expect(parse("9", "250")).toMatchObject({
      level: 100,
      tree: { title: "b", nodeIds: [2, 3] },
    });
    expect(parse("0", "0")).toMatchObject({ tree: { title: "a", nodeIds: [1] } });
    expect(parse("nil", "x").level).toBeUndefined();
  });

  it("reads groups without a skill set and leaves out removed ones", () => {
    const pob = parsePobXml(
      pobXml(
        `${BUILD}<Skills><Skill enabled="true"><Gem nameSpec="^xFFAA00Spark^7" skillId="nil"/></Skill><Skill removed="true" enabled="true"><Gem nameSpec="Arc"/></Skill></Skills>`,
      ),
    );
    expect(pob.ascendancyName).toBeUndefined();
    expect(pob.tree).toBeUndefined();
    expect(pob.skillGroups).toEqual([
      { enabled: true, gems: [{ name: "Spark", enabled: true }] },
    ]);
  });

  it("falls back to the first skill set and survives odd element names", () => {
    const pob = parsePobXml(
      pobXml(
        `${BUILD}<constructor/><toString/><Skills activeSkillSet="7"><SkillSet id="1" title="First"/><SkillSet id="2"/></Skills>`,
      ),
    );
    expect(pob).toMatchObject({ skillSetTitle: "First", skillSetCount: 2 });
  });

  it("reads what it wrote through a code", () => {
    expect(parsePobXml(decode(encode(pobXml(BUILD)))).className).toBe("Witch");
  });
});
