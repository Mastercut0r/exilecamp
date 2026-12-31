// @vitest-environment jsdom
import { buildPassiveTreeIndex, setAscendancyPick, type BuildPlan } from "@poe2-planner/domain";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import { useGrantedSkills } from "./use-granted-skills";

const tree = buildPassiveTreeIndex(POE2_TREE);
const loadTree = vi.fn(() => Promise.resolve(tree));
const BRINGER = POE2_TREE.nodes.find(({ name }) => name === "Bringer of the Apocalypse")!.id;
const planned = setAscendancyPick(REFERENCE_WOLF_BUILD, BRINGER);

let root: Root;
let result: ReadonlySet<string> | undefined;

function Harness({ build, isNeeded }: { readonly build: BuildPlan; readonly isNeeded: boolean }) {
  result = useGrantedSkills(build, isNeeded, loadTree);
  return null;
}
const render = (build: BuildPlan, isNeeded = true) =>
  act(async () => root.render(<Harness build={build} isNeeded={isNeeded} />));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  loadTree.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it("loads the tree only for planned nodes and follows the plan at once (#324)", async () => {
  await render(REFERENCE_WOLF_BUILD);
  expect(result?.size).toBe(0);
  await render(planned, false);
  expect(result).toBeUndefined();
  expect(loadTree).not.toHaveBeenCalled();

  await render(planned);
  expect([...result!]).toEqual(["Apocalypse"]);
  await render(REFERENCE_WOLF_BUILD);
  expect(result?.size).toBe(0);
});

it("stays unknown when the tree cannot be loaded", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  loadTree.mockRejectedValueOnce(new Error("offline"));
  await render(planned);
  expect(result).toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});
