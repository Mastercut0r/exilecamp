// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  FOCUS_TAG_CATALOG,
  updateBuildProfile,
  type ProfileAssessment,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { assessProfile } from "../state/assess-profile";
import { BuildProfileCard } from "./BuildProfileCard";
import { ProfileOverview } from "./ProfileOverview";

const catalog = createProfilePlausibilityCatalogIndex({
  skills: POE2_SKILLS,
  supports: POE2_SUPPORTS,
});
const cold = ["Wolf", "Shapeshift", "Melee", "Cold", "Freeze"];
const fire = ["Wolf", "Shapeshift", "Ranged", "Fire", "Shock"];
const messages = getUiMessages("de").profile.overview;

function render(
  tags: string[],
  assessment: ProfileAssessment = assessProfile(
    { focusTags: tags, skillSlots: [] },
    catalog,
  ),
) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <ProfileOverview
      tags={tags}
      assessment={assessment}
      locale="de"
      messages={messages}
    />,
  );
  return {
    compass: host.querySelector("svg")!.outerHTML,
    bar: host.querySelector('div[aria-hidden="true"]')!,
    statuses: [...host.querySelectorAll("[aria-live] strong")].map(
      (el) => el.textContent,
    ),
    text: host.textContent,
  };
}

it("keeps the same focus across wolf profiles, tag order and defense", () => {
  const reference = render(cold);
  for (const tags of [cold, fire]) {
    const expected = render(tags);
    for (const ordered of [tags, [...tags].reverse()]) {
      for (const extra of [[], ["Armour"]]) {
        const view = render([...ordered, ...extra]);
        expect(view.statuses).toEqual(
          tags === cold
            ? ["Plausibel", "Wolf · Kälte", "Fokussiert"]
            : ["Geringe Plausibilität", "Wolf · Feuer", "Fokussiert"],
        );
        expect(view.text).toContain(`5 offensiv · ${extra.length} defensiv`);
        expect(view.bar.outerHTML).toBe(reference.bar.outerHTML);
        expect(view.compass).toBe(expected.compass);
      }
    }
  }
  expect(render(fire).compass).not.toBe(reference.compass);
  expect(render(fire).text).toContain("Typische Quelle · Blitz");
});

it("changes only the bar when plausibility stays fixed", () => {
  const first = render(cold);
  for (const [extra, expected] of [
    [["Fire"], "Ausgewogen"],
    [["Fire", "Lightning"], "Verstreut"],
    [FOCUS_TAG_CATALOG.map((t) => t.id), "Überladen"],
  ] as const) {
    const focus = assessProfile(
      { focusTags: [...new Set([...cold, ...extra])], skillSlots: [] },
      catalog,
    ).focus;
    const plausibility = assessProfile(
      { focusTags: cold, skillSlots: [] },
      catalog,
    ).plausibility;
    const other = render(cold, { focus, plausibility });
    expect(other.compass).toBe(first.compass);
    expect(other.bar.querySelector("div:has(> div > span)")?.textContent).toBe(
      expected,
    );
  }
});

it("shows neutral states without markers and uses the actual all-tag evaluation", () => {
  for (const tags of [[], ["Armour"]]) {
    const view = render(tags);
    expect(view.statuses[0]).toBe("Noch offen");
    expect(view.statuses[2]).toBe("Noch offen");
    expect(view.bar.querySelector("span")).toBeNull();
  }
  const empty = assessProfile(
    { focusTags: cold, skillSlots: [] },
    { skills: [], supports: [] },
  );
  // The Freeze rule still supports Cold, even without skill data.
  expect(render(cold, empty).statuses[0]).toBe("Bedingt plausibel");
  const pair = ["Wolf", "Melee"];
  const unknown = assessProfile(
    { focusTags: pair, skillSlots: [] },
    { skills: [], supports: [] },
  );
  expect(render(pair, unknown).statuses[0]).toBe("Noch offen");
  const tags = FOCUS_TAG_CATALOG.map((t) => t.id);
  const assessment = assessProfile(
    { focusTags: tags, skillSlots: [] },
    catalog,
  );
  const view = render(tags);
  expect(view.statuses[0]).toBe(
    messages.plausibility[assessment.plausibility.status],
  );
  expect(view.statuses[2]).toBe("Überladen");
});

it("updates the overview from editor clicks and exposes the explanation", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let build = createEmptyBuildPlan({
    id: "wolf",
    name: "Wolf",
    className: "Druid",
    focusTags: cold,
  });
  const draw = () =>
    root.render(
      <BuildProfileCard
        build={build}
        classes={[]}
        locale="en"
        messages={getUiMessages("en")}
        assessment={assessProfile(build, catalog)}
        onUpdateProfile={(patch) => {
          build = updateBuildProfile(build, patch);
          draw();
        }}
        onUpdateMeta={() => {}}
        onDuplicateBuild={() => {}}
        onDeleteBuild={() => {}}
        onExportBuild={() => {}}
      />,
    );
  try {
    flushSync(draw);
    const click = (name: string) =>
      flushSync(() =>
        [...host.querySelectorAll("button")]
          .find(
            (b) => b.dataset.optionValue === name || b.textContent === name,
          )!
          .click(),
      );
    click("damage");
    click("Fire");
    expect(host.querySelector("[aria-live]")!.textContent).toContain(
      "Balanced",
    );
    const select = host.querySelector<HTMLSelectElement>("#profile-priority")!;
    select.value = "Fire";
    flushSync(() =>
      select.dispatchEvent(new Event("change", { bubbles: true })),
    );
    expect(host.querySelector("[aria-live]")!.textContent).toContain(
      "Wolf · Fire",
    );
    host.querySelector("summary")!.click();
    expect(host.querySelector("details")!.open).toBe(true);
    expect(host.querySelector("details")!.textContent).toContain(
      "Multiple damage types",
    );
  } finally {
    root.unmount();
    host.remove();
  }
});
