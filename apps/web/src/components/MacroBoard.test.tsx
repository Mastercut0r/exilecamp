// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  type BuildSkillSlot,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { MacroBoard } from "./MacroBoard";

function slot(
  skillId: string,
  role: BuildSkillSlot["role"] = "clear",
): BuildSkillSlot {
  return { id: skillId, skillId, role, variants: [] };
}
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
function render(
  skillSlots: BuildSkillSlot[],
  focusTags: string[] = [],
  id = "one",
  locale: SupportedLocale = "en",
) {
  if (!host.isConnected) {
    document.body.append(host);
    root = createRoot(host);
  }
  const build = createEmptyBuildPlan({
    id,
    name: id,
    className: "Druid",
    skillSlots,
    focusTags,
  });
  flushSync(() =>
    root.render(
      <MacroBoard
        build={build}
        skills={POE2_SKILLS}
        supports={POE2_SUPPORTS}
        locale={locale}
        messages={getUiMessages(locale)}
        onAddSkill={vi.fn()}
        onAssignSkill={vi.fn()}
        onRemoveSlot={vi.fn()}
        onChangeSlotFocus={vi.fn()}
        onOptimizeSupports={vi.fn()}
      />,
    ),
  );
  return host.querySelector<HTMLElement>('[data-testid="board-assessment"]')!;
}
afterEach(() => {
  root.unmount();
  host.remove();
  vi.restoreAllMocks();
});

it("invites skill selection without goals or ratings on an empty board", () => {
  const board = render([]);
  expect(board.textContent).toContain("No goals selected");
  expect(board.textContent).toContain("Add your first skill");
  expect(board.textContent).not.toMatch(/%|0\/0|Conflict/);
  expect(
    host.querySelector<HTMLButtonElement>(
      '[data-testid="macro-add-skill-button"]',
    )?.disabled,
  ).toBe(false);
  expect(render([], ["Cold", "custom"]).textContent).toContain(
    "Open 1 · Cannot assess 1",
  );
});

it("shows a single open dependency without goals and replaces it with a link", () => {
  const payoff = slot("WolfShred", "payoff");
  const board = render([payoff, { id: "empty", role: "setup", variants: [] }]);
  expect(host.textContent?.match(/Missing: Freeze/g)).toHaveLength(1);
  expect(board.textContent).toContain("Open 1");
  render([payoff, slot("LunarAssault", "setup")]);
  expect(board.textContent).not.toContain("Missing:");
  expect(board.textContent).toContain("Potential links 1");
  expect(board.textContent).toContain("Lunar Assault");
});

it("separates evidence from conditional setup, focuses the source and follows edits and build switches", () => {
  const attack = slot("LunarAssault");
  const setup = slot("FrostBomb", "setup");
  const tags = ["Wolf", "Cold", "Shock"];
  const board = render([attack, setup], tags, "one", "de");
  expect(board.textContent).toContain("Belegt 2 · Offen 1");
  expect(board.textContent).toContain("Waffen- oder Formwechsel");
  const details = board.querySelector("details")!;
  details.open = true;
  const target = document.getElementById("board-slot-FrostBomb")!;
  target.scrollIntoView = vi.fn();
  board
    .querySelector<HTMLButtonElement>('button[aria-label*="Frostbombe"]')!
    .click();
  expect(document.activeElement).toBe(target);
  expect(target.scrollIntoView).toHaveBeenCalled();
  render([attack, slot("FrostBomb", "utility")], tags);
  expect(board.textContent).not.toContain("Conditional");
  render([attack], ["Cold"]);
  expect(board.textContent).not.toContain("Frost Bomb");
  expect(board.textContent).toContain("Evidenced 1");
  const next = render([slot("LightningArrow")], ["Wolf", "Lightning"], "two");
  expect(next.textContent).not.toContain("Lunar Assault");
  expect(next.textContent).toContain("Conflict");
  expect(next.textContent).toContain("Evidenced 1");
  expect(next.querySelector("details[open]")).toBeNull();
});

it("only cites the active support variant", () => {
  const arc = {
    ...slot("Arc"),
    variants: [
      { id: "a", name: "A", supportIds: [] },
      { id: "b", name: "B", supportIds: ["ShockConductionSupportTwo"] },
    ],
  };
  const board = render([arc], ["Shock"]);
  expect(board.textContent).toContain("Open 1");
  render([{ ...arc, activeVariantId: "b" }], ["Shock"]);
  expect(board.textContent).toContain("Evidenced 1");
  expect(board.textContent).toContain("Requires Shock");
  render([arc], ["Shock"]);
  expect(board.textContent).not.toContain("Requires Shock");
});
