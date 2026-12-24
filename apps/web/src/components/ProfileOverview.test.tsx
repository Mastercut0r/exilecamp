// @vitest-environment jsdom
import {
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  FOCUS_TAG_CATALOG,
  updateBuildProfile,
  type ProfileAssessment,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { POE2_PASSIVES } from "virtual:poe2-classes";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { getUiMessages } from "../i18n/messages";
import { assessProfile } from "../state/assess-profile";
import { BuildProfileCard } from "./BuildProfileCard";
import { ProfileOverview } from "./ProfileOverview";

const catalog = createProfilePlausibilityCatalogIndex({
  passives: POE2_PASSIVES,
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
  locale: SupportedLocale = "de",
) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <ProfileOverview
      tags={tags}
      assessment={assessment}
      locale={locale}
      messages={getUiMessages(locale).profile.overview}
    />,
  );
  return {
    gauge: host.querySelector("svg")!,
    bar: host.querySelector('div[aria-hidden="true"]')!,
    statuses: [...host.querySelectorAll("[aria-live] strong")].map(
      (el) => el.textContent,
    ),
    text: host.textContent,
    conversions: [...host.querySelectorAll('[data-ui="callout"]')].map(
      (el) => el.textContent,
    ),
  };
}

it.each(["de", "en"] as const)("renders both independent scales in %s", (locale) => {
  const base = assessProfile({ focusTags: [], skillSlots: [] }, catalog);
  const m = getUiMessages(locale).profile.overview;
  const ratings = ["contradictory", "low", "conditional", "supported", "strong", "open"] as const;
  const spreads = ["extreme", "overloaded", "scattered", "balanced", "focused", "open"] as const;
  for (const [i, rating] of ratings.entries()) {
    for (const [j, spread] of spreads.entries()) {
      const { gauge, bar, statuses } = render([], {
        plausibility: { ...base.plausibility, status: rating },
        focus: { ...base.focus, status: spread },
      }, locale);
      expect(statuses[0]).toBe(m.plausibility[rating]);
      expect(statuses[2]).toBe(m.spread[spread]);
      const arcs = gauge.querySelectorAll('path[stroke="currentColor"]');
      expect(arcs).toHaveLength(5);
      expect(bar.children).toHaveLength(5);
      expect(gauge.querySelector("circle")?.parentElement?.getAttribute("transform"))
        .toBe(rating === "open" ? undefined : `rotate(${[-72, -36, 0, 36, 72][i]})`);
      expect([...bar.children].findIndex((zone) => zone.querySelector("span")))
        .toBe(spread === "open" ? -1 : j);
      for (const [k, color] of [
        "text-accent-crimson", "text-scale-orange", "text-accent-brass-bright",
        "text-scale-lime", "text-accent-jade",
      ].entries()) {
        expect(arcs[k]!.classList.contains(rating === "open" ? "text-ink-muted" : color)).toBe(true);
        expect(bar.children[k]!.classList.contains(spread === "open" ? "text-ink-muted" : color)).toBe(true);
      }
    }
  }
});

it.each(["de", "en"] as const)(
  "explains conversion and prerequisites in %s",
  (locale) => {
    const tags = [...cold, "Physical", "Armour"];
    const slots = [
      "LunarAssault",
      "WolfArcticHowl",
      "WolfShred",
      "WolfCrossSlash",
      "WolfPounce",
      "HeraldOfIce",
    ].map((skillId) => ({
      id: skillId,
      skillId,
      role: "clear" as const,
      variants: [],
    }));
    const view = (skillSlots: typeof slots) =>
      render(
        tags,
        assessProfile(
          {
            focusTags: tags,
            profilePriorities: {
              primaryIdentity: "Wolf",
              primaryDamage: "Physical",
            },
            skillSlots,
          },
          catalog,
        ),
        locale,
      );
    const active = view(slots);
    const de = locale === "de";
    expect(active.statuses).toEqual(
      de
        ? ["Sehr plausibel", "Wolf · Physisch", "Fokussiert"]
        : ["Very plausible", "Wolf · Physical", "Focused"],
    );
    expect(active.conversions).toHaveLength(1);
    expect(active.conversions[0]).toContain(
      de
        ? "Mondangriff wandelt 80 % des physischen Schadens in Kälte um. 20 % bleiben als physischer Schaden erhalten."
        : "Lunar Assault converts 80% of its Physical damage to Cold damage. 20% remains as Physical damage.",
    );
    for (const phrase of de
      ? [
          "Arctic Howl",
          "gefrorenen Gegner mit Shred",
          "Eisfragmente",
          "Pounce markiert",
          "beide Hiebe von Cross Slash",
          "Herold des Eises",
          "zerschmettert",
          "nicht von einem Herold",
        ]
      : [
          "Arctic Howl",
          "frozen enemy with Shred",
          "Ice Fragments",
          "Pounce applies a Mark",
          "both slashes of Cross Slash",
          "Herald of Ice",
          "non-Herald attack hit shatters",
        ]) {
      expect(active.text).toContain(phrase);
    }
    for (const remaining of [slots.slice(1), []]) {
      const plan = view(remaining);
      expect(plan.conversions[0]).toContain(
        de ? "Katalogoption" : "Catalog option",
      );
      expect(plan.text?.match(de ? /Mondangriff/g : /Lunar Assault/g)).toHaveLength(1);
    }
    expect(view([]).text).not.toContain(
      getUiMessages(locale).profile.overview.interactions,
    );
  },
);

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
        expect(view.gauge.outerHTML).toBe(expected.gauge.outerHTML);
      }
    }
  }
  expect(render(fire).gauge.outerHTML).not.toBe(reference.gauge.outerHTML);
  expect(render(fire).text).toContain("Typische Quelle · Blitz");
});

it("changes only the bar when plausibility stays fixed", () => {
  const first = render(cold);
  for (const [extra, expected] of [
    [["Fire"], "Ausgewogen"],
    [["Fire", "Lightning"], "Verstreut"],
    [FOCUS_TAG_CATALOG.map((t) => t.id), "Extrem überladen"],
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
    expect(other.gauge.outerHTML).toBe(first.gauge.outerHTML);
    expect(other.statuses[2]).toBe(expected);
    expect(other.bar.outerHTML).not.toBe(first.bar.outerHTML);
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
  expect(view.statuses[0]).toBe("Stark widersprüchlich");
  expect(view.statuses[2]).toBe("Extrem überladen");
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
        catalog={catalog}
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

it.each(["de", "en"] as const)(
  "previews only on request, preserves the build and invalidates stale actions in %s",
  (locale) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const initial = createEmptyBuildPlan({
      id: "coach",
      name: "Wolf",
      className: "Druid",
      focusTags: [
        "Ranged",
        "Wolf",
        "Shapeshift",
        "Fire",
        "Shock",
        "Armour",
        "Life",
        "Custom85",
      ],
      profilePriorities: { primaryIdentity: "Wolf" },
    });
    let build = initial;
    const ui = getUiMessages(locale);
    const c = ui.profile.coach;
    const draw = () =>
      root.render(
        <BuildProfileCard
          build={build}
          classes={[]}
          catalog={catalog}
          assessment={assessProfile(build, catalog)}
          messages={ui}
          locale={locale}
          onUpdateProfile={(patch) => {
            build = updateBuildProfile(build, patch);
            draw();
          }}
          onUpdateMeta={() => {}}
          onDuplicateBuild={() => {}}
          onExportBuild={() => {}}
          onDeleteBuild={() => {}}
        />,
      );
    const button = (name: string) =>
      [...host.querySelectorAll("button")].find((b) => b.textContent === name);
    const click = (name: string) => flushSync(() => button(name)!.click());
    const coach = () => host.querySelector('[data-testid="profile-coach"]')!;
    const statuses = () =>
      [...host.querySelectorAll("[aria-live] strong")].map(
        (s) => s.textContent,
      );
    const replace = (next: typeof build) => {
      build = next;
      flushSync(draw);
    };
    try {
      flushSync(draw);
      const before = statuses();
      expect(coach().textContent).toContain(c.shred);
      expect(coach().textContent).toContain(c.fire);
      expect(coach().textContent).toContain(c.more + " (2)");
      expect(button(c.apply)).toBeUndefined();
      const info = host.querySelector<HTMLButtonElement>(
        'button[aria-label^="Wolf ·"]',
      )!;
      flushSync(() => info.focus());
      expect(
        document.querySelector('[data-testid="info-tooltip-popover"]')
          ?.textContent,
      ).toContain(c.shred);
      click(c.show);
      expect(coach().textContent).toContain(
        ui.profile.overview.spread.focused +
          " → " +
          ui.profile.overview.spread.focused,
      );
      click(ui.profile.cancel);
      expect(button(c.apply)).toBeUndefined();
      click(c.show);
      click(c.keep);
      expect(document.activeElement).toBe(button(c.open));
      expect(build).toBe(initial);
      click(c.open);
      click(c.show);
      click(c.apply);
      expect(build.focusTags).toEqual(
        expect.arrayContaining([...cold, "Custom85", "Armour", "Life"]),
      );
      expect(statuses()).toEqual([
        ui.profile.overview.plausibility.supported,
        locale === "de" ? "Wolf · Kälte" : "Wolf · Cold",
        before[2],
      ]);
      expect(document.activeElement).toBe(button(c.undo));
      const meta = { ...build.meta, name: "Renamed" };
      replace({ ...build, meta });
      click(c.undo);
      expect(build).toEqual({ ...initial, meta });
      expect(statuses()).toEqual(before);
      click(c.show);
      const slot = {
        id: "p",
        role: "setup" as const,
        skillId: "WolfPounce",
        activeVariantId: "a",
        variants: [
          { id: "a", name: "A", supportIds: [] },
          { id: "b", name: "B", supportIds: ["ShockingLeapSupport"] },
        ],
      };
      replace({ ...initial, skillSlots: [slot] });
      expect(button(c.apply)).toBeUndefined();
      click(c.keep);
      replace({ ...initial, skillSlots: [{ ...slot, activeVariantId: "b" }] });
      expect(coach().textContent).toContain(ui.profile.overview.active);
      expect(coach().textContent).toContain(c.fire);
      expect(coach().textContent).not.toContain(
        ui.profile.overview.findings.MECHANIC_SOURCE_UNRESOLVED,
      );
      replace(initial);
      click(c.show);
      click(c.apply);
      replace(updateBuildProfile(build, { toggleTags: ["Life"] }));
      expect(button(c.undo)).toBeUndefined();
      replace(initial);
      click(c.show);
      replace({ ...initial, id: "import" });
      expect(button(c.apply)).toBeUndefined();
      replace({
        ...initial,
        focusTags: [...cold, "Physical"],
        skillSlots: [{ ...slot, skillId: "LunarAssault" }],
      });
      expect(coach().textContent).toContain(locale === "de" ? "Mondangriff" : "Lunar Assault");
      expect(button(c.show) ?? button(c.one)).toBeUndefined();
      replace({
        ...initial,
        focusTags: [...cold, "Physical", "Rage", "Armour"],
      });
      expect(statuses()).toEqual([
        ui.profile.overview.plausibility.supported,
        locale === "de" ? "Wolf · Physisch" : "Wolf · Physical",
        ui.profile.overview.spread.focused,
      ]);
      expect(coach().textContent).toContain("Rage on Melee Hit");
      expect(coach().textContent).toContain(ui.profile.overview.trigger.melee);
      expect(coach().textContent).toContain(locale === "de" ? "80 %" : "80%");
      expect(button(c.show) ?? button(c.one)).toBeUndefined();
    } finally {
      root.unmount();
      host.remove();
    }
  },
);

it.each(["en", "de"] as const)("explains complementary style evidence in %s", locale => {
  const base = [...cold, "Physical", "Rage", "Armour"];
  const m = getUiMessages(locale).profile.overview;
  expect(render(base, undefined, locale).statuses).toContain(m.plausibility.supported);
  for (const [tags, attack, setup, linked] of [
    [[...base, "Spell"], "LunarAssault", "", false],
    [[...base, "Spell"], "LunarAssault", "Arc", false],
    [[...base, "Spell"], "LunarAssault", "FrostBomb", true],
    [["Bear", "Melee", "Spell", "Fire"], "MoltenCrash", "FrostBomb", true],
  ] as const) {
    const view = render([...tags], assessProfile({ focusTags: tags, skillSlots: [
      { id: "attack", skillId: attack, role: "clear", variants: [] },
      { id: "setup", skillId: setup, role: "setup", variants: [] },
    ] }, catalog), locale);
    expect(view.statuses).toContain(m.plausibility[linked ? "supported" : "conditional"]);
    expect(view.text).toContain(m.findings[linked ? "INDIRECT_EXPOSURE" : "COMPLEMENTARY_STYLE"]);
    expect(view.text).toContain(locale === "de" ? "ohne Talisman" : "without a Talisman");
    if (linked) expect(view.text).toContain(locale === "de" ? "Gegnerstufe" : "enemy level");
  }
});
