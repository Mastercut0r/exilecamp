// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  serializeBuildPlanJson,
  type BuildPlan,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POE2_TREE } from "virtual:poe2-tree";
import { waitFor } from "../__fixtures__/wait-for";
import { App } from "../App";
import { getUiMessages } from "../i18n/messages";
import {
  BUILDS_STORAGE_KEY,
  savePersistedBuilds,
} from "../storage/build-storage";

const CHOICE_NODE = POE2_TREE.nodes.find(
  (node) => node.name === "The Grand Heist",
)!;
const NOTABLES = POE2_TREE.nodes
  .filter((node) => node.kind === "notable")
  .slice(0, 2);

/** Uses every optional field, so that a field lost on the way fails the round trip. */
const FULL_BUILD: BuildPlan = {
  schemaVersion: 1,
  id: "build-full",
  meta: {
    name: "Frost Wolf – Eis!",
    className: "Shadow",
    ascendancyName: "Infiltrator",
    level: 92,
    importedNodeIds: [55, 94],
  },
  focusTags: ["Shapeshift", "Wolf", "Cold", "Eigener Tag"],
  profilePriorities: { primaryIdentity: "Wolf", primaryDamage: "Cold" },
  skillSlots: [
    {
      id: "slot-pounce",
      role: "setup",
      skillId: "WolfPounce",
      socketLimit: 4,
      activeVariantId: "var-boss",
      variants: [
        { id: "var-map", name: "Maps", supportIds: ["AddedColdDamageSupport"] },
        {
          id: "var-boss",
          name: "Boss",
          supportIds: ["AbidingHexSupport"],
          socketedSkillIds: ["FreezingMark"],
        },
      ],
    },
    {
      id: "slot-moon",
      role: "utility",
      skillId: "WolfLunarBlessing",
      grantedByAscendancy: true,
      variants: [],
    },
  ],
  passivePlan: {
    marks: [
      { nodeId: NOTABLES[0]!.id, priority: "must" },
      { nodeId: NOTABLES[1]!.id, priority: "nice" },
    ],
    pointLimit: 80,
  },
  ascendancyPlan: {
    picks: [{ nodeId: CHOICE_NODE.id, choiceId: CHOICE_NODE.choices![0]!.id }],
  },
};
const FULL_JSON = serializeBuildPlanJson(FULL_BUILD);
const OTHER_BUILD = createEmptyBuildPlan({
  id: "build-other",
  name: "Storm",
  className: "Sorceress",
});
const FILE_PATH = "C:\\fakepath\\build.json";

let host: HTMLDivElement;
let root: Root;
let text: ReturnType<typeof getUiMessages>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  root.unmount();
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(URL, "createObjectURL");
  Reflect.deleteProperty(URL, "revokeObjectURL");
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Starts the app with saved builds and opens the dialog from the header. */
function openDialog(
  tab: "import" | "export",
  builds: readonly BuildPlan[] = [],
  locale: SupportedLocale = "en",
) {
  text = getUiMessages(locale);
  localStorage.setItem("poe2-planner:locale:v1", locale);
  savePersistedBuilds({ builds, activeBuildId: builds[0]?.id ?? null });
  root = createRoot(host);
  flushSync(() => root.render(<App />));
  click(
    builds.length > 0 ? text.header.importExport : text.header.importOnly,
    host,
  );
  click(tab === "import" ? text.importExport.tabImport : text.importExport.tabExport);
}

const findDialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
const dialog = () => {
  const element = findDialog();
  if (!element) throw new Error("The dialog is not open");
  return element;
};
const alertText = () => findDialog()?.querySelector('[role="alert"]')?.textContent;
const findButton = (label: string, scope: Element = dialog()) =>
  [...scope.querySelectorAll("button")].find((b) => b.textContent === label);

function click(label: string, scope: Element = dialog()) {
  const button = findButton(label, scope);
  expect(button, label).toBeDefined();
  flushSync(() => button!.click());
}

function paste(value: string) {
  const field = dialog().querySelector("textarea")!;
  // Use the native setter so React observes the change as user input.
  Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )!.set!.call(field, value);
  flushSync(() => field.dispatchEvent(new Event("input", { bubbles: true })));
}
function importText(value: string) {
  paste(value);
  click(text.importExport.importButton);
}

/** Like a browser: no change event if the input still holds the same file. */
function chooseFile(content: BlobPart) {
  const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
  if (input.value === FILE_PATH) return;
  let files = [new File([content], "build.json", { type: "application/json" })];
  Object.defineProperties(input, {
    files: { configurable: true, get: () => files },
    value: {
      configurable: true,
      get: () => (files.length > 0 ? FILE_PATH : ""),
      set: () => {
        files = [];
      },
    },
  });
  flushSync(() => input.dispatchEvent(new Event("change", { bubbles: true })));
}

/** Raw storage content, without the repairs made when loading. */
const saved = (): { builds: BuildPlan[]; activeBuildId: string | null } =>
  JSON.parse(localStorage.getItem(BUILDS_STORAGE_KEY)!);
/** The app saves shortly after the dialog closes. */
const waitForImport = (buildCount: number) =>
  waitFor(() => {
    expect(findDialog()).toBeNull();
    expect(saved().builds).toHaveLength(buildCount);
  });

function stubClipboard(writeText: (value: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
}

/** Clicks the download button and returns the file the browser would save. */
function download() {
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob) => {
    const url = `blob:test-${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  const revoke = vi.fn();
  URL.revokeObjectURL = revoke;
  const files: { name: string; blob: Blob; url: string }[] = [];
  const anchorClick = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(revoke).not.toHaveBeenCalled();
      files.push({ name: this.download, blob: blobs.get(this.href)!, url: this.href });
    });
  click(text.importExport.downloadButton);
  anchorClick.mockRestore();
  expect(files).toHaveLength(1);
  expect(revoke).toHaveBeenCalledWith(files[0]!.url);
  expect(document.querySelector("a[download]")).toBeNull();
  return files[0]!;
}

function readBlob(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("import", () => {
  it("adds a pasted build, activates it and confirms the import", () => {
    openDialog("import", [OTHER_BUILD]);
    importText(FULL_JSON);

    expect(findDialog()).toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      text.importExport.importSuccessToast(1),
    );
    expect(saved()).toMatchObject({
      builds: [OTHER_BUILD, FULL_BUILD],
      activeBuildId: FULL_BUILD.id,
    });
  });

  it("imports a chosen file", async () => {
    openDialog("import");
    chooseFile(FULL_JSON);
    await waitForImport(1);
    expect(saved()).toMatchObject({
      builds: [FULL_BUILD],
      activeBuildId: FULL_BUILD.id,
    });
  });

  it("reads the same file again when it is chosen twice in a row", async () => {
    openDialog("import");
    chooseFile("{ broken");
    await waitFor(() => expect(alertText()).toBeDefined());
    // The file was corrected on disk. The dialog stays open, so it is still the same input.
    chooseFile(FULL_JSON);
    await waitForImport(1);
    expect(saved().builds).toEqual([FULL_BUILD]);
  });
});

describe.each(["en", "de"] as const)("import errors (%s)", (locale) => {
  const syntaxError = {
    en: "Invalid JSON syntax.",
    de: "Ungültige JSON-Syntax.",
  }[locale];
  const nameError = {
    en: "Build name ('meta.name') must be a non-empty string.",
    de: "Der Build-Name ('meta.name') darf nicht leer sein.",
  }[locale];
  const invalidBuild = JSON.stringify({
    ...FULL_BUILD,
    meta: { ...FULL_BUILD.meta, name: "" },
  });

  function expectRejected(...messages: readonly string[]) {
    for (const message of [text.importExport.errorHeading, ...messages]) {
      expect(alertText()).toContain(message);
    }
    expect(saved()).toMatchObject({
      builds: [OTHER_BUILD],
      activeBuildId: OTHER_BUILD.id,
    });
  }

  it("explains invalid pasted text until it is edited", () => {
    openDialog("import", [OTHER_BUILD], locale);
    importText("{ broken");
    expectRejected(syntaxError);

    paste("{}");
    expect(alertText()).toBeUndefined();

    importText(invalidBuild);
    expectRejected("meta.name", nameError);
  });

  it.each([
    ["syntax", "{ broken", syntaxError],
    ["build", invalidBuild, nameError],
  ])("explains a file with invalid %s and shows its content", async (_, content, message) => {
    openDialog("import", [OTHER_BUILD], locale);
    chooseFile(content);
    await waitFor(() => expectRejected(message));
    expect(dialog().querySelector("textarea")!.value).toBe(content);
  });

  it("reports a file that cannot be read", async () => {
    openDialog("import", [OTHER_BUILD], locale);
    vi.spyOn(FileReader.prototype, "readAsText").mockImplementation(function (
      this: FileReader,
    ) {
      queueMicrotask(() => this.dispatchEvent(new ProgressEvent("error")));
    });
    chooseFile(FULL_JSON);
    await waitFor(() => expectRejected(text.importExport.fileReadError));

    paste("{");
    expect(alertText()).toBeUndefined();
  });
});

describe.each(["en", "de"] as const)("backup with several builds (%s)", (locale) => {
  const state = (builds: readonly unknown[], activeBuildId?: string) =>
    JSON.stringify({ schemaVersion: 1, activeBuildId, builds });
  const named = (build: BuildPlan, name: string): BuildPlan => ({
    ...build,
    meta: { ...build.meta, name },
  });
  const THIRD_BUILD = named({ ...OTHER_BUILD, id: "build-third" }, "Third");
  const names = () => saved().builds.map(({ meta }) => meta.name);

  it("imports all builds and never overwrites an existing one", async () => {
    const existing = named(OTHER_BUILD, "Changed since the backup");
    openDialog("import", [existing], locale);
    chooseFile(state([FULL_BUILD, OTHER_BUILD], OTHER_BUILD.id));
    await waitForImport(3);

    const { builds, activeBuildId } = saved();
    expect(builds.slice(0, 2)).toEqual([existing, FULL_BUILD]);
    expect(builds[2]).toEqual({ ...OTHER_BUILD, id: builds[2]!.id });
    expect(builds[2]!.id).not.toBe(OTHER_BUILD.id);
    expect(activeBuildId).toBe(builds[2]!.id);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      text.importExport.importSuccessToast(2),
    );
  });

  it("says which builds were left out and why", async () => {
    openDialog("import", [], locale);
    chooseFile(
      [
        '{"schemaVersion":1,"builds":[{"id"',
        state([FULL_BUILD, { ...THIRD_BUILD, focusTags: "x" }]),
      ].join("\n"),
    );
    await waitFor(() => expect(alertText()).toBeDefined());

    expect(alertText()).toContain(text.importExport.backupWholeLine);
    expect(alertText()).toContain(text.importExport.backupLines("1", 1));
    expect(alertText()).toContain("Third");
    expect(alertText()).toContain({ en: "must be an array", de: "muss ein Array" }[locale]);
    expect(dialog().textContent).toContain(text.importExport.backupImported(1));
    // The focus moves in an effect, which may run after the alert is visible.
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(text.importExport.close),
    );
    await waitFor(() => expect(saved().builds).toEqual([FULL_BUILD]));
  });

  it("offers older versions once and keeps the selected build", async () => {
    openDialog("import", [], locale);
    importText(
      [
        state([named(FULL_BUILD, "Older"), OTHER_BUILD]),
        state([FULL_BUILD, OTHER_BUILD], OTHER_BUILD.id),
      ].join("\n"),
    );
    expect(dialog().textContent).toContain(text.importExport.backupOlderHint);
    const add = text.importExport.backupAddOlder(1);
    click(add);
    click(text.importExport.tabExport);
    click(text.importExport.tabImport);
    expect(findButton(add)).toBeUndefined();

    click(text.importExport.close);
    await waitForImport(3);
    expect(names()).toEqual([FULL_BUILD.meta.name, "Storm", "Older"]);
    expect(saved().activeBuildId).toBe(OTHER_BUILD.id);
  });

  const reordered = (build: BuildPlan) =>
    Object.fromEntries(Object.entries(build).reverse());

  it("leaves out unchanged builds and says so", async () => {
    openDialog("import", [OTHER_BUILD, THIRD_BUILD], locale);
    importText(
      state([reordered(OTHER_BUILD), FULL_BUILD, THIRD_BUILD], THIRD_BUILD.id),
    );

    const content = dialog().textContent;
    expect(content).toContain(text.importExport.backupImported(1));
    expect(content).toContain(text.importExport.backupPresentTitle);
    expect(content).toContain(`${text.importExport.backupPresentHint}Storm, Third`);
    await waitFor(() =>
      expect(saved()).toMatchObject({
        builds: [OTHER_BUILD, THIRD_BUILD, FULL_BUILD],
        activeBuildId: THIRD_BUILD.id,
      }),
    );
  });

  it("says so if all readable builds are already there", () => {
    openDialog("import", [FULL_BUILD, OTHER_BUILD], locale);
    const before = saved();
    importText(
      state([OTHER_BUILD, FULL_BUILD, { ...THIRD_BUILD, focusTags: "x" }], OTHER_BUILD.id),
    );

    const content = dialog().textContent;
    expect(content).toContain(
      `${text.importExport.backupPresentHint}Storm, ${FULL_BUILD.meta.name}`,
    );
    expect(content).not.toContain(text.importExport.backupImported(0));
    expect(alertText()).toContain("Third");
    expect(host.textContent).not.toContain(
      text.importExport.importSuccessToast(0),
    );
    click(text.importExport.close);
    expect(saved()).toEqual(before);
  });

  it("does not offer an older version that is already there", async () => {
    const older = named(FULL_BUILD, "Older");
    openDialog("import", [older], locale);
    importText([state([older]), state([FULL_BUILD])].join("\n"));

    const content = dialog().textContent;
    expect(content).toContain(text.importExport.backupImported(1));
    expect(content).toContain(`${text.importExport.backupPresentHint}Older`);
    expect(content).not.toContain(text.importExport.backupOlderTitle);
    await waitFor(() => expect(names()).toEqual(["Older", FULL_BUILD.meta.name]));
    expect(saved().builds[0]).toEqual(older);
  });

  it("imports nothing if no build is valid", () => {
    openDialog("import", [OTHER_BUILD], locale);
    importText(state([{ ...FULL_BUILD, id: "" }]));
    expect(alertText()).toContain(text.importExport.errorHeading);
    expect(alertText()).toContain(FULL_BUILD.meta.name);
    expect(saved().builds).toEqual([OTHER_BUILD]);

    paste(state([]));
    expect(alertText()).toBeUndefined();
    click(text.importExport.importButton);
    expect(alertText()).toContain(text.importExport.backupEmpty);
  });
});

describe("export", () => {
  it("downloads the active build under its name", async () => {
    openDialog("export", [FULL_BUILD, OTHER_BUILD]);
    const file = download();
    expect(file.name).toBe("poe2-build-frost-wolf-eis.json");
    expect(file.blob.type).toBe("application/json");
    expect(await readBlob(file.blob)).toBe(FULL_JSON);
  });

  it("copies the build and confirms it for a moment", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    openDialog("export", [FULL_BUILD]);
    vi.useFakeTimers();

    click(text.importExport.copyButton);
    await waitFor(() =>
      expect(findButton(text.importExport.copiedFeedback)).toBeDefined(),
    );
    expect(writeText).toHaveBeenCalledExactlyOnceWith(FULL_JSON);
    expect(alertText()).toBeUndefined();

    vi.advanceTimersByTime(1800);
    await waitFor(() =>
      expect(findButton(text.importExport.copyButton)).toBeDefined(),
    );
  });

  it.each(["en", "de"] as const)(
    "selects the text for manual copying without clipboard access (%s)",
    async (locale) => {
      // jsdom has no clipboard, like a page opened without HTTPS.
      expect(navigator.clipboard).toBeUndefined();
      openDialog("export", [FULL_BUILD], locale);
      click(text.importExport.copyButton);

      await waitFor(() =>
        expect(alertText()).toBe(text.importExport.copyError),
      );
      expect(findButton(text.importExport.copiedFeedback)).toBeUndefined();
      const field = dialog().querySelector("textarea")!;
      expect(document.activeElement).toBe(field);
      expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe(
        FULL_JSON,
      );
    },
  );

  it("clears the copy error once copying works", async () => {
    const writeText = vi
      .fn<(value: string) => Promise<void>>()
      .mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"))
      .mockResolvedValue();
    stubClipboard(writeText);
    openDialog("export", [FULL_BUILD]);

    click(text.importExport.copyButton);
    await waitFor(() =>
      expect(alertText()).toBe(text.importExport.copyError),
    );
    click(text.importExport.copyButton);
    await waitFor(() => expect(alertText()).toBeUndefined());
    expect(findButton(text.importExport.copiedFeedback)).toBeDefined();
  });

  it("asks for a build when there is none to export", () => {
    openDialog("export");
    expect(dialog().textContent).toContain(
      text.importExport.noActiveBuildToExport,
    );
    expect(findButton(text.importExport.downloadButton)).toBeUndefined();
  });
});

describe("export and import again", () => {
  it("restores the same build in an empty app", async () => {
    openDialog("export", [FULL_BUILD]);
    const { blob } = download();
    root.unmount();
    localStorage.clear();

    openDialog("import");
    expect(saved().builds).toEqual([]);
    chooseFile(blob);
    await waitForImport(1);
    expect(saved().builds).toEqual([FULL_BUILD]);
  });

  it("keeps an existing build with the same ID and adds a copy", async () => {
    const changed: BuildPlan = {
      ...FULL_BUILD,
      meta: { ...FULL_BUILD.meta, name: "Changed since the export" },
      skillSlots: [],
    };
    openDialog("import", [changed, OTHER_BUILD]);
    chooseFile(FULL_JSON);
    await waitForImport(3);

    const { builds, activeBuildId } = saved();
    expect(builds.slice(0, 2)).toEqual([changed, OTHER_BUILD]);
    const { id, ...copy } = builds[2]!;
    const { id: originalId, ...original } = FULL_BUILD;
    expect(copy).toEqual(original);
    expect(id).not.toBe(originalId);
    expect(activeBuildId).toBe(id);
  });
});

describe("closing", () => {
  it.each([
    ["Escape", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))],
    ["the backdrop", () => dialog().click()],
    ["the close button", () => findButton(text.importExport.close)!.click()],
  ])("closes with %s and imports nothing", (_, close) => {
    openDialog("import", [OTHER_BUILD]);
    paste(FULL_JSON);
    flushSync(close);
    expect(findDialog()).toBeNull();
    expect(saved().builds).toEqual([OTHER_BUILD]);
  });
});
