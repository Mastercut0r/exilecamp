// @vitest-environment jsdom
import { deflateSync } from "node:zlib";
import {
  createEmptyBuildPlan,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import realCodes from "../../../../packages/domain/src/__fixtures__/pob-codes.json";
import { waitFor } from "../__fixtures__/wait-for";
import { App } from "../App";
import { getUiMessages } from "../i18n/messages";
import { getPobImportCopy } from "../i18n/pob-import";
import { BUILDS_STORAGE_KEY, savePersistedBuilds } from "../storage/build-storage";

const KNIGHT = realCodes.find(({ source }) => source.endsWith("/3029"))!.code;
const BLOOD_MAGE = realCodes.find(({ source }) => source.endsWith("/3116"))!.code;
const OTHER_BUILD = createEmptyBuildPlan({
  id: "build-other",
  name: "Storm",
  className: "Sorceress",
});
/** Written by hand, unlike the codes above. */
const encode = (xml: string) => deflateSync(xml).toString("base64url");

let host: HTMLDivElement;
let root: Root;
let copy = getPobImportCopy("en");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  root.unmount();
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

const findDialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
const alertText = () => findDialog()?.querySelector('[role="alert"]')?.textContent ?? "";

function click(label: string, scope: Element = findDialog()!) {
  const button = [...scope.querySelectorAll("button")].find(
    (element) => element.textContent === label,
  );
  expect(button, label).toBeDefined();
  flushSync(() => button!.click());
}

function openPanel(builds: readonly BuildPlan[] = [], locale: SupportedLocale = "en") {
  copy = getPobImportCopy(locale);
  localStorage.setItem("poe2-planner:locale:v1", locale);
  savePersistedBuilds({ builds, activeBuildId: builds[0]?.id ?? null });
  root = createRoot(host);
  flushSync(() => root.render(<App />));
  if (builds.length === 0) {
    click(copy.openButton, host);
  } else {
    click(getUiMessages(locale).header.importExport, host);
    click(copy.tab);
  }
}

function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  // Use the native setter so React observes the change as user input.
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(
    field,
    value,
  );
  flushSync(() => field.dispatchEvent(new Event("input", { bubbles: true })));
}

function readCode(code: string) {
  type(findDialog()!.querySelector("textarea")!, code);
  click(copy.read);
}

const isReading = () =>
  [...findDialog()!.querySelectorAll("button")].some(
    ({ textContent }) => textContent === copy.reading,
  );
/**
 * Waits until the panel has finished reading. That is real work: inflating up to the limit takes
 * hundreds of steps and the first build loads the tree. A busy machine may need seconds for it, so
 * only the timeout of the test limits it.
 */
async function waitForReading() {
  // Otherwise this would also pass without reading anything.
  expect(isReading()).toBe(true);
  await new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => {
      if (isReading()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(findDialog()!, { childList: true, subtree: true, characterData: true });
  });
}
async function waitForPreview() {
  await waitForReading();
  expect(findDialog()!.textContent).toContain(copy.previewTitle);
}
const findChip = (label: string) =>
  findDialog()!.querySelector<HTMLButtonElement>(`button[aria-label^="${label},"]`)!;
const saved = (): { builds: BuildPlan[]; activeBuildId: string | null } =>
  JSON.parse(localStorage.getItem(BUILDS_STORAGE_KEY)!);

describe("PobImportPanel", () => {
  it("shows what a real code contains and creates a build with the chosen name and tags", async () => {
    openPanel();
    readCode(BLOOD_MAGE);
    await waitForPreview();
    const text = findDialog()!.textContent;
    expect(text).toContain("Witch · Blood Mage · Level 97");
    expect(text).toContain("162 passives in the main tree · 8 ascendancy points");
    expect(text).toContain("Late Endgame");
    expect(text).toContain("Weapon set points (24 + 24)");
    expect(text).toContain(copy.neverImported);
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(copy.previewTitle),
    );
    // Nothing is created before the confirmation.
    expect(saved().builds).toEqual([]);

    expect(findChip("Chaos").getAttribute("aria-pressed")).toBe("true");
    flushSync(() => findChip("Chaos").click());
    type(findDialog()!.querySelector("input")!, "My Mage");
    click(copy.create);
    await waitFor(() => expect(saved().builds).toHaveLength(1));
    expect(findDialog()).toBeNull();
    const [build] = saved().builds;
    expect(build!.meta).toMatchObject({
      name: "My Mage",
      className: "Witch",
      ascendancyName: "Blood Mage",
      level: 97,
    });
    expect(build!.focusTags).toContain("Spell");
    expect(build!.focusTags).not.toContain("Chaos");
  });

  it("adds a build each time and never changes an existing one (German)", async () => {
    openPanel([OTHER_BUILD], "de");
    readCode(KNIGHT);
    await waitForPreview();
    expect(findDialog()!.textContent).toContain("132 Knoten im Hauptbaum");
    click(copy.create);
    await waitFor(() => expect(saved().builds).toHaveLength(2));

    click(getUiMessages("de").header.importExport, host);
    click(copy.tab);
    readCode(KNIGHT);
    await waitForPreview();
    click(copy.create);
    await waitFor(() => expect(saved().builds).toHaveLength(3));

    const { builds, activeBuildId } = saved();
    expect(builds.find(({ id }) => id === OTHER_BUILD.id)).toEqual(OTHER_BUILD);
    expect(new Set(builds.map(({ id }) => id)).size).toBe(3);
    expect(activeBuildId).not.toBe(OTHER_BUILD.id);
  });

  it("goes back to the code and needs a name", async () => {
    openPanel();
    readCode(KNIGHT);
    await waitForPreview();
    type(findDialog()!.querySelector("input")!, "  ");
    const create = [...findDialog()!.querySelectorAll("button")].find(
      ({ textContent }) => textContent === copy.create,
    );
    expect(create!.disabled).toBe(true);
    expect(alertText()).toBe(getUiMessages("en").createForm.nameRequiredError);
    click(copy.back);
    expect(findDialog()!.querySelector("textarea")!.value).toBe(KNIGHT);
  });

  it.each(["en", "de"] as const)("explains what is wrong with a code (%s)", async (locale) => {
    openPanel([], locale);
    const xml = (className: string) =>
      `<PathOfBuilding2><Build className="${className}"/></PathOfBuilding2>`;
    const cases = [
      ["", copy.errors.empty()],
      ["https://pobb.in/abc", copy.errors.link()],
      ["Hello World", copy.errors.notACode()],
      [KNIGHT.slice(0, -40), copy.errors.damaged()],
      [encode("<PathOfBuilding2>"), copy.errors.damaged()],
      [encode("<PathOfBuilding/>"), copy.errors.pob1()],
      [encode("<html/>"), copy.errors.notPob()],
      [encode(" ".repeat(5_000_000)), copy.errors.tooLarge()],
      [encode(xml("Templar")), copy.errors.unknownClass("Templar")],
    ] as const;
    for (const [code, expected] of cases) {
      readCode(code);
      await waitForReading();
      expect(alertText()).toContain(expected);
      type(findDialog()!.querySelector("textarea")!, "x");
      expect(alertText()).toBe("");
    }
    expect(saved().builds).toEqual([]);
  });

  it("drops the result of a code that was changed while reading", async () => {
    openPanel();
    readCode(KNIGHT);
    type(findDialog()!.querySelector("textarea")!, "Hello World");
    click(copy.read);
    await waitForReading();
    expect(alertText()).toContain(copy.errors.notACode());
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(findDialog()!.textContent).not.toContain(copy.previewTitle);
  });
});
