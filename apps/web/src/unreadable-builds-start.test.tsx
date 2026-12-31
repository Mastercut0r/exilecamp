// @vitest-environment jsdom
import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { BUILDS_STORAGE_KEY } from "./storage/build-storage";
import { BUILDS_BACKUP_STORAGE_KEY } from "./storage/builds-backup";

const host = document.createElement("div");
let root: Root;

const good = createEmptyBuildPlan({
  id: "good",
  name: "Good Wolf",
  className: "Druid",
});
const partlyBad = JSON.stringify({
  schemaVersion: 1,
  activeBuildId: "good",
  builds: [good, { ...good, id: "bad", schemaVersion: 99 }],
});

function mount() {
  root = createRoot(host);
  act(() => root.render(<App />));
}

function notice() {
  return host.querySelector('[data-testid="unreadable-builds-notice"]');
}

function saveBadge() {
  return host.querySelector('[data-variant="saved"], [data-variant="unsaved"]')
    ?.textContent;
}

function click(label: string) {
  const button = [...notice()!.querySelectorAll("button")].find(
    (el) => el.textContent === label,
  );
  expect(button, label).toBeDefined();
  act(() => button!.click());
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(host);
  location.hash = "#profile";
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("starting the app with builds that cannot be read (#346)", () => {
  it("starts with damaged storage, keeps the raw data and offers it as a file", async () => {
    const raw = partlyBad.slice(0, -5);
    localStorage.setItem(BUILDS_STORAGE_KEY, raw);
    mount();
    expect(host.textContent).toContain("Create your first build");
    expect(notice()?.textContent).toContain("could not be loaded");
    expect(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)).toBe(
      JSON.stringify([raw]),
    );

    const blobs: Blob[] = [];
    // jsdom has no object URLs.
    URL.createObjectURL = (blob) => {
      blobs.push(blob as Blob);
      return "blob:raw";
    };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    click("Download raw data");
    const text = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(blobs[0]!);
    });
    expect(text).toBe(raw);
  });

  it("closing hides the notice, only confirming deletes the backup", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, partlyBad);
    mount();
    expect(host.textContent).toContain("Good Wolf");
    // The backup worked, so the readable builds are saved.
    expect(saveBadge()).toBe("Saved locally");
    click("Close");
    expect(notice()).toBeNull();
    expect(saveBadge()).toBe("Saved locally");
    expect(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)).not.toBeNull();

    act(() => root.unmount());
    mount();
    click("Delete backup");
    expect(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)).not.toBeNull();
    click("Yes, delete");
    expect(notice()).toBeNull();
    expect(localStorage.getItem(BUILDS_BACKUP_STORAGE_KEY)).toBeNull();
    expect(host.textContent).toContain("Good Wolf");
  });

  it("keeps the original if the backup fails and saves again after deleting it", () => {
    localStorage.setItem(BUILDS_STORAGE_KEY, partlyBad);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === BUILDS_BACKUP_STORAGE_KEY) throw new Error("full");
      setItem.call(this, key, value);
    });
    mount();
    expect(localStorage.getItem(BUILDS_STORAGE_KEY)).toBe(partlyBad);
    expect(notice()?.textContent).toContain("not being saved");
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(saveBadge()).toBe("!Not saved");

    click("Close");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "Could not save changes",
    );
    expect(saveBadge()).toBe("!Not saved");
    expect(localStorage.getItem(BUILDS_STORAGE_KEY)).toBe(partlyBad);

    act(() => root.unmount());
    mount();
    click("Delete raw data");
    click("Yes, delete");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(saveBadge()).toBe("Saved locally");
    expect(
      JSON.parse(localStorage.getItem(BUILDS_STORAGE_KEY)!).builds,
    ).toEqual([good]);
  });
});
