// @vitest-environment jsdom
import type { SupportedLocale } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useGermanSkillTexts, type GermanSkillTexts } from "./use-german-skill-texts";

let root: Root;
let shown: GermanSkillTexts | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Probe({
  locale,
  load,
}: {
  readonly locale: SupportedLocale;
  readonly load?: () => Promise<GermanSkillTexts>;
}) {
  shown = useGermanSkillTexts(locale, load);
  return null;
}

it("loads the texts once and only for the German app (#458)", async () => {
  const load = vi.fn(async () => ({ Skill: "Trifft." }));
  await act(async () => root.render(<Probe locale="en" load={load} />));
  expect(load).not.toHaveBeenCalled();
  await act(async () => root.render(<Probe locale="de" load={load} />));
  expect(shown).toEqual({ Skill: "Trifft." });
  await act(async () => root.render(<Probe locale="en" load={load} />));
  expect(shown).toBeUndefined();
  await act(async () => root.render(<Probe locale="de" load={load} />));
  expect(shown).toEqual({ Skill: "Trifft." });
  expect(load).toHaveBeenCalledTimes(1);
});

it("keeps the English texts if loading fails", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const load = async () => Promise.reject(new Error("offline"));
  await act(async () => root.render(<Probe locale="de" load={load} />));
  expect(shown).toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
});
