import type { PassiveNode, SupportedLocale } from "@poe2-planner/domain";
import { useState } from "react";
import {
  PassiveIcon,
  PassiveNotableBadge,
  PassiveNotableCard,
  type PassiveNotableInfo,
} from "../PassiveNotable";
import {
  Button,
  Callout,
  InfoTrigger,
  SectionPanel,
  SegmentedControl,
  Select,
  StatusBadge,
  SurfaceCard,
  TextInput,
  ToggleChip,
} from "./index";

type DemoCategory = "recommended" | "damage" | "aoe" | "comfort";
type DemoStage = "I" | "II" | "III";

const FOCUS_TAG_OPTIONS = [
  { id: "shapeshift", label: "Shapeshift", count: 14 },
  { id: "cold", label: "Cold", count: 28 },
  { id: "melee", label: "Melee", count: 42 },
  { id: "freeze", label: "Freeze", count: 9 },
  { id: "crit", label: "Critical", count: 17 },
] as const;

const SURFACE_SWATCHES = [
  { name: "Canvas", token: "--color-surface-canvas", hex: "#090807" },
  { name: "Panel", token: "--color-surface-panel", hex: "#110f0c" },
  { name: "Card", token: "--color-surface-card", hex: "#171410" },
  { name: "Card Header", token: "--color-surface-card-header", hex: "#211c14" },
  { name: "Inset", token: "--color-surface-inset", hex: "#0b0907" },
  { name: "Elevated", token: "--color-surface-elevated", hex: "#201b14" },
] as const;

const ACCENT_SWATCHES = [
  { name: "Antique Brass", hex: "#c5a664" },
  { name: "Brass Bright", hex: "#e3c888" },
  { name: "Moss Jade", hex: "#5ec285" },
  { name: "Blood Seal", hex: "#d96b64" },
  { name: "Frost Hint", hex: "#72b4de" },
  { name: "Lineage Violet", hex: "#c084d4" },
] as const;

function demoNode(
  id: number,
  name: string,
  de: string | undefined,
  iconFile: string | undefined,
  stats: readonly string[],
  kind: PassiveNode["kind"] = "notable",
): PassiveNode {
  return {
    id,
    name,
    ...(de ? { localizedName: { en: name, de } } : {}),
    ...(iconFile ? { iconFile } : {}),
    kind,
    stats,
    neighbors: [],
    x: 0,
    y: 0,
  };
}

/** Real tree nodes covering every `PassiveNotable` state. */
function getPassiveNotableDemos(
  locale: SupportedLocale,
): readonly { readonly label: string; readonly info: PassiveNotableInfo }[] {
  const t = (en: string, de: string) => (locale === "de" ? de : en);
  return [
    {
      label: "Condition met",
      info: {
        node: demoNode(
          3348,
          "Spirit of the Wolf",
          "Geist des Wolfs",
          "druidshapeshiftwolfnotable.png",
          [
            "Damage Penetrates 12% of Enemy Elemental Resistances while Shapeshifted",
            "6% increased Skill Speed while Shapeshifted",
          ],
        ),
        reason: t(
          "Strengthens all of your wolf skills.",
          "Stärkt alle deine Wolf-Skills.",
        ),
        condition: { tone: "met", text: t("Wolf form", "Werwolf-Gestalt") },
      },
    },
    {
      label: "Situational + ingame terms",
      info: {
        node: demoNode(
          4627,
          "Climate Change",
          "Klimawandel",
          "colddamage.png",
          [
            "Gain 25% of Cold Damage as Extra Fire Damage against Frozen targets",
            "20% increased Freeze Buildup",
          ],
        ),
        reason: t(
          "Supports your Freeze combo.",
          "Stützt deine Einfrieren-Kombo.",
        ),
        condition: {
          tone: "situational",
          text: t("against frozen enemies", "gegen eingefrorene Gegner"),
        },
      },
    },
    {
      label: "Condition missing",
      info: {
        node: demoNode(
          19249,
          "Valako's Tempest",
          "Valakos Sturm",
          "totemandbranddamage.png",
          [
            "Gain 10% of Damage as Extra Lightning Damage while you have a Totem",
            "50% reduced duration of Shock inflicted on you while you have a Totem",
          ],
        ),
        condition: {
          tone: "missing",
          text: t(
            "You would need a Totem in your build",
            "Du bräuchtest ein Totem im Build",
          ),
        },
      },
    },
    {
      label: "Keystone + drawback",
      info: {
        node: demoNode(
          56349,
          "Chaos Inoculation",
          undefined,
          "keystonechaosinoculation.png",
          ["Maximum Life is 1", "Immune to Chaos Damage and Bleeding"],
          "keystone",
        ),
        drawbackStatIndexes: [0],
      },
    },
    {
      label: "Keystone without icon",
      info: {
        node: demoNode(
          33369,
          "Vaal Pact",
          undefined,
          undefined,
          [
            "50% more amount of Life Leeched",
            "Leech Life 67% less quickly",
            "Cannot Recover Life other than from Leech",
            "Life Leech effects are not removed when Unreserved Life is Filled",
          ],
          "keystone",
        ),
        drawbackStatIndexes: [1, 2],
      },
    },
    {
      label: "Icon fails to load",
      info: {
        node: demoNode(
          2863,
          "Perpetual Freeze",
          "Ewiger Frost",
          "missing-demo-icon.png",
          [
            "20% increased Freeze Buildup",
            "15% increased Chill and Freeze Duration on Enemies",
            "15% increased Magnitude of Chill you inflict",
          ],
        ),
      },
    },
  ];
}

function PassiveNotablePanel() {
  const [locale, setLocale] = useState<SupportedLocale>("de");
  const demos = getPassiveNotableDemos(locale);
  const wolf = demos[0]!.info;
  const chaosInoculation = demos[3]!.info;
  const vaalPact = demos[4]!.info;

  return (
    <SectionPanel
      title="Passive Notables"
      subtitle="Icon + name + tooltip. A notable never appears as a bare name; keystones carry a double brass frame."
      headerMeta={
        <SegmentedControl<SupportedLocale>
          ariaLabel="Notable demo language"
          size="sm"
          value={locale}
          onChange={setLocale}
          options={[
            { value: "de", label: "DE" },
            { value: "en", label: "EN" },
          ]}
        />
      }
    >
      <div data-testid="ui-kit-passive-notables" className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {demos.map(({ label, info }) => (
            <div key={info.node.id} className="space-y-1.5">
              <StatusBadge variant="meta" items={[label]} />
              <div>
                <PassiveNotableBadge info={info} locale={locale} />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-border-hairline pt-3">
          <StatusBadge
            variant="meta"
            items={["sm 24 px", "md 40 px", "lg 44 px", "dimmed"]}
          />
          {[wolf, chaosInoculation, vaalPact].map(({ node }) => (
            <div key={node.id} className="flex items-center gap-3">
              <PassiveIcon node={node} size="sm" />
              <PassiveIcon node={node} size="md" />
              <PassiveIcon node={node} size="lg" />
              <PassiveIcon node={node} size="lg" dimmed />
              <span className="text-xs text-ink-secondary">{node.name}</span>
            </div>
          ))}
        </div>

        <p className="border-t border-border-hairline pt-3 text-sm leading-loose text-ink-secondary">
          {locale === "de" ? "Als Nächstes: " : "Up next: "}
          <PassiveNotableBadge info={wolf} locale={locale} inline />
          {locale === "de" ? ", noch 12 Punkte." : ", 12 points to go."}
        </p>

        <div className="grid items-start gap-4 border-t border-border-hairline pt-3 md:grid-cols-2 lg:grid-cols-3">
          {demos.map(({ info }) => (
            <div key={info.node.id} className="ui-popover-frame p-3">
              <PassiveNotableCard info={info} locale={locale} />
            </div>
          ))}
        </div>
      </div>
    </SectionPanel>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" strokeLinecap="square" />
    </svg>
  );
}

/**
 * Dev-only design system showcase (`?ui-kit`), tree-shaken out of production builds.
 * Displays all 4 affordance classes and interactive primitive states side by side.
 */
export function UiKitShowcase() {
  const [lastAction, setLastAction] = useState<string>("None yet");
  const [category, setCategory] = useState<DemoCategory>("recommended");
  const [selectedStage, setSelectedStage] = useState<DemoStage>("II");
  const [socketedStage, setSocketedStage] = useState<DemoStage | null>("II");
  const [selectedTags, setSelectedTags] = useState<readonly string[]>([
    "shapeshift",
    "cold",
  ]);
  const [searchValue, setSearchValue] = useState("Heavy Swing");
  const [roleValue, setRoleValue] = useState("payoff");

  function toggleTag(id: string) {
    setSelectedTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const isSelectedStageSocketed = socketedStage === selectedStage;

  return (
    <div
      data-testid="ui-kit-showcase"
      className="min-h-screen bg-surface-canvas text-ink-primary"
    >
      {/* Top Dev Header */}
      <header className="sticky top-0 z-30 border-b border-border-card bg-surface-panel/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-brass bg-surface-card-header text-sm font-bold tracking-wider text-accent-brass-bright shadow-[inset_0_0_0_1px_#0c0a07]">
              P2
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <h1 className="font-display text-sm font-semibold tracking-[0.06em] text-ink-primary uppercase sm:text-base">
                  Wraeclast Brass &amp; Smoked Umber
                </h1>
                <StatusBadge
                  variant="meta"
                  items={["UI Kit", "DEV ONLY", "3 / 4 / 8 px"]}
                />
              </div>
              <p className="text-xs text-ink-muted">
                4-Class Affordance Grammar &amp; Primitive Verification Showcase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusBadge variant="saved">Tokens active</StatusBadge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.assign(window.location.pathname || "/");
                }
              }}
            >
              ← Back to Planner
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Affordance Grammar At-a-Glance */}
        <SectionPanel
          title="Affordance Grammar — 4 Distinct Visual Classes"
          subtitle="Only clickable actions & controls get depth and borders; static info and hover explanations stay flat and borderless."
          headerMeta={
            <StatusBadge variant="highlight">0 oval text pills</StatusBadge>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SurfaceCard padding="sm" className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="font-display text-xs font-semibold tracking-[0.05em] text-accent-brass-bright uppercase">
                  1. Action Buttons
                </span>
                <StatusBadge
                  variant="meta"
                  className="shrink-0 whitespace-nowrap"
                  items={["4 px", "Clickable"]}
                />
              </div>
              <p className="text-xs text-ink-secondary">
                Solid fill, PoE 2 double-frame rim, shadow, active press.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setLastAction("Overview: Primary")}
                >
                  Socket Gem
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setLastAction("Overview: Secondary")}
                >
                  Compare
                </Button>
              </div>
            </SurfaceCard>

            <SurfaceCard padding="sm" className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="font-display text-xs font-semibold tracking-[0.05em] text-accent-brass-bright uppercase">
                  2. Controls &amp; Toggles
                </span>
                <StatusBadge
                  variant="meta"
                  className="shrink-0 whitespace-nowrap"
                  items={["4 / 3 px", "Stateful"]}
                />
              </div>
              <p className="text-xs text-ink-secondary">
                Recessed obsidian track with brass thumb or square checkbox.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <SegmentedControl
                  ariaLabel="Overview gem stage"
                  size="sm"
                  roman
                  value={selectedStage}
                  onChange={setSelectedStage}
                  options={[
                    { value: "I", label: "I" },
                    {
                      value: "II",
                      label: "II",
                      indicator: socketedStage === "II" ? "jade" : undefined,
                    },
                    { value: "III", label: "III" },
                  ]}
                />
                <ToggleChip
                  size="sm"
                  selected={selectedTags.includes("cold")}
                  onToggle={() => toggleTag("cold")}
                >
                  Cold
                </ToggleChip>
              </div>
            </SurfaceCard>

            <SurfaceCard padding="sm" className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="font-display text-xs font-semibold tracking-[0.05em] text-accent-brass-bright uppercase">
                  3. Status &amp; Meta
                </span>
                <StatusBadge
                  variant="meta"
                  className="shrink-0 whitespace-nowrap"
                  items={["0 px", "Static"]}
                />
              </div>
              <p className="text-xs text-ink-secondary">
                Flat &amp; borderless: 6 px jade dot, mono middot meta, gold
                star.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
                <StatusBadge variant="socketed">Socketed</StatusBadge>
                <StatusBadge variant="meta" items={["Tier 1", "Schema v1"]} />
                <StatusBadge variant="highlight">Matches Profile</StatusBadge>
              </div>
            </SurfaceCard>

            <SurfaceCard padding="sm" className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="font-display text-xs font-semibold tracking-[0.05em] text-accent-brass-bright uppercase">
                  4. Hover Explanations
                </span>
                <StatusBadge
                  variant="meta"
                  className="shrink-0 whitespace-nowrap"
                  items={["3 px", "cursor: help"]}
                />
              </div>
              <p className="text-xs text-ink-secondary">
                Borderless tinted chip with dotted underline for tooltips.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <InfoTrigger
                  tone="jade"
                  tooltipContent={
                    <div className="space-y-1">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        More Damage (Multiplicative)
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Multiplies total damage independently of additive
                        increased modifiers.
                      </p>
                    </div>
                  }
                >
                  +35% more Damage
                </InfoTrigger>
                <InfoTrigger
                  tone="frost"
                  tooltipContent={
                    <div className="space-y-1">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        Freeze
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Cold ailment that immobilizes enemies once Freeze
                        buildup reaches threshold.
                      </p>
                    </div>
                  }
                >
                  Freeze
                </InfoTrigger>
              </div>
            </SurfaceCard>
          </div>
        </SectionPanel>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Panel 1: Buttons */}
          <SectionPanel
            title="Class 1 · Action Buttons"
            subtitle="Brushed Antique Brass primary, Smoked Umber secondary, Blood Seal danger, transparent ghost."
            headerMeta={
              <StatusBadge
                variant="meta"
                dataTestId="ui-kit-last-action"
                items={[`Last click: ${lastAction}`]}
              />
            }
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <StatusBadge variant="meta" items={["Size md (34 px)"]} />
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="primary"
                    onClick={() => setLastAction("Primary md")}
                  >
                    Optimize Supports
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setLastAction("Secondary md")}
                  >
                    Import / Export
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => setLastAction("Danger md")}
                  >
                    Remove Slot
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setLastAction("Ghost md")}
                  >
                    Cancel
                  </Button>
                </div>
              </div>

              <div className="space-y-2 border-t border-border-hairline pt-3">
                <StatusBadge variant="meta" items={["Size sm (28 px)"]} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setLastAction("Primary sm")}
                  >
                    + Socket
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setLastAction("Secondary sm")}
                  >
                    Duplicate
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setLastAction("Danger sm")}
                  >
                    Delete
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLastAction("Ghost sm")}
                  >
                    Clear all
                  </Button>
                </div>
              </div>

              <div className="space-y-2 border-t border-border-hairline pt-3">
                <StatusBadge variant="meta" items={["Disabled (flat, no sheen)"]} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" size="sm" disabled>
                    Sockets Full (5/5)
                  </Button>
                  <Button variant="secondary" size="sm" disabled>
                    Unavailable
                  </Button>
                  <Button variant="danger" size="sm" disabled>
                    Cannot Remove
                  </Button>
                  <Button variant="ghost" size="sm" disabled>
                    Reset
                  </Button>
                </div>
              </div>
            </div>
          </SectionPanel>

          {/* Panel 2: Controls, Switches & Form Inputs */}
          <SectionPanel
            title="Class 2 · Controls, Toggles & Inputs"
            subtitle="Recessed obsidian tracks & inputs with 4 px radius and warm brass focus rim."
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <StatusBadge
                  variant="meta"
                  items={[`SegmentedControl`, `Active: ${category}`]}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <SegmentedControl<DemoCategory>
                    ariaLabel="Support category filter"
                    dataTestId="ui-kit-category-switch"
                    value={category}
                    onChange={setCategory}
                    options={[
                      { value: "recommended", label: "Recommended" },
                      { value: "damage", label: "Damage" },
                      { value: "aoe", label: "Clear / AoE" },
                      { value: "comfort", label: "Comfort" },
                    ]}
                  />
                  <SegmentedControl<DemoStage>
                    ariaLabel="Gem tier stages"
                    dataTestId="ui-kit-stage-switch"
                    roman
                    value={selectedStage}
                    onChange={setSelectedStage}
                    options={[
                      {
                        value: "I",
                        label: "I",
                        indicator: socketedStage === "I" ? "jade" : undefined,
                      },
                      {
                        value: "II",
                        label: "II",
                        indicator: socketedStage === "II" ? "jade" : undefined,
                      },
                      {
                        value: "III",
                        label: "III",
                        indicator: socketedStage === "III" ? "jade" : undefined,
                      },
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-border-hairline pt-3">
                <StatusBadge
                  variant="meta"
                  items={[
                    "ToggleChip (12×12 px checkbox)",
                    `${selectedTags.length} selected`,
                  ]}
                />
                <div className="flex flex-wrap items-center gap-2">
                  {FOCUS_TAG_OPTIONS.map((tag) => (
                    <ToggleChip
                      key={tag.id}
                      dataTestId={`ui-kit-toggle-${tag.id}`}
                      selected={selectedTags.includes(tag.id)}
                      count={tag.count}
                      onToggle={() => toggleTag(tag.id)}
                    >
                      {tag.label}
                    </ToggleChip>
                  ))}
                  <ToggleChip selected={false} disabled onToggle={() => {}}>
                    Locked Tag
                  </ToggleChip>
                </div>
              </div>

              <div className="grid gap-3 border-t border-border-hairline pt-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-xs font-medium text-ink-secondary">
                    TextInput (Search)
                  </span>
                  <TextInput
                    aria-label="Search supports"
                    placeholder="Filter supports by name or effect..."
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    leadingIcon={<SearchIcon />}
                    trailingElement={
                      searchValue.length > 0 ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="!h-5 !px-1.5 text-[11px]"
                          aria-label="Clear search"
                          onClick={() => setSearchValue("")}
                        >
                          ✕
                        </Button>
                      ) : undefined
                    }
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-xs font-medium text-ink-secondary">
                    Select (Skill Slot Role)
                  </span>
                  <Select
                    aria-label="Skill slot role"
                    fullWidth
                    value={roleValue}
                    onChange={(event) => setRoleValue(event.target.value)}
                  >
                    <option value="clear">Clear / Allrounder</option>
                    <option value="setup">Setup / Generator</option>
                    <option value="payoff">Boss / Payoff</option>
                    <option value="utility">Utility / Mobility</option>
                    <option value="spirit">Spirit / Buffs</option>
                  </Select>
                </label>
              </div>
            </div>
          </SectionPanel>

          {/* Panel 3: Static Status, Meta & Callouts */}
          <SectionPanel
            title="Class 3 · Status, Meta & Callouts (Non-Clickable)"
            subtitle="Flat, borderless inline status + left-accented callouts without 4-sided boxes."
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[var(--radius-control)] bg-surface-card/70 px-3 py-2.5">
                <StatusBadge variant="socketed">Socketed · Stage II</StatusBadge>
                <StatusBadge variant="saved">Saved locally</StatusBadge>
                <StatusBadge variant="unsaved">Not saved</StatusBadge>
                <StatusBadge
                  variant="meta"
                  items={["Tier 1", "Schema v1", "110% Mana"]}
                />
                <StatusBadge variant="highlight">Matches Profile</StatusBadge>
                <StatusBadge variant="lineage">Lineage Support</StatusBadge>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <Callout tone="brass" title="Playstyle & Feel Note">
                  Hits noticeably slower, so pair with an attack speed setup or
                  reserve for heavy boss punish windows.
                </Callout>
                <Callout tone="crimson" title="Trade-offs & Restrictions">
                  10% less Attack Speed and 120% Mana Multiplier — can starve
                  low-mana shapeshift rotations.
                </Callout>
                <Callout tone="frost" title="Used in other slot">
                  Already active on Lunar Assault (Setup). Duplicate supports
                  are restricted in PoE 2.
                </Callout>
                <Callout tone="jade" title="Closes Build Gap">
                  Adds Armour Break production, feeding Molten Crash in your
                  Payoff slot.
                </Callout>
              </div>
            </div>
          </SectionPanel>

          {/* Panel 4: Hover Explanations (InfoTrigger) */}
          <SectionPanel
            title="Class 4 · Hover / Focus / Tap Explanations"
            subtitle="Flat, borderless 3 px chips with dotted underline and elevated Wraeclast Brass popovers. Hover, focus, or click any term."
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <InfoTrigger
                  tone="neutral"
                  dataTestId="ui-kit-info-neutral"
                  tooltipContent={
                    <div className="space-y-1.5">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        Shapeshift
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Transforms the Druid into an animal form for the
                        duration of the skill or until another form is used.
                      </p>
                    </div>
                  }
                >
                  Shapeshift
                </InfoTrigger>

                <InfoTrigger
                  tone="jade"
                  dataTestId="ui-kit-info-jade"
                  tooltipContent={
                    <div className="space-y-1.5">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        More Melee Damage
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Multiplicative scaling factor applied after all additive
                        increased modifiers.
                      </p>
                      <p className="border-t border-border-hairline pt-1 text-[11px] text-accent-brass-bright">
                        ✦ Rule of thumb: High priority in 4- to 5-socket Boss
                        setups.
                      </p>
                    </div>
                  }
                >
                  +35% more Melee Damage
                </InfoTrigger>

                <InfoTrigger
                  tone="brass"
                  dataTestId="ui-kit-info-brass"
                  tooltipContent={
                    <div className="space-y-1.5">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        Mana Multiplier (120%)
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Multiplies the active skill&apos;s base Mana cost.
                        Multiple supports multiply together.
                      </p>
                    </div>
                  }
                >
                  120% Mana Cost
                </InfoTrigger>

                <InfoTrigger
                  tone="crimson"
                  dataTestId="ui-kit-info-crimson"
                  tooltipContent={
                    <div className="space-y-1.5">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        Less Attack Speed
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Multiplicative speed penalty that directly slows swing
                        recovery and combo fluidity.
                      </p>
                    </div>
                  }
                >
                  -10% less Attack Speed
                </InfoTrigger>

                <InfoTrigger
                  tone="frost"
                  dataTestId="ui-kit-info-frost"
                  tooltipContent={
                    <div className="space-y-1.5">
                      <div className="font-display text-xs font-semibold text-accent-brass-bright">
                        Freeze (Produces)
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        Builds Freeze against enemies, enabling Payoff skills
                        that consume Freeze for burst damage.
                      </p>
                    </div>
                  }
                >
                  +Produces Freeze
                </InfoTrigger>
              </div>

              {/* Static elevated popover preview for immediate visual contrast check */}
              <div className="ui-popover-frame max-w-md p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-xs font-semibold tracking-[0.04em] text-accent-brass-bright">
                    Popover Frame Preview · Elevated Surface
                  </span>
                  <StatusBadge variant="meta" items={["#201b14", "Double seam"]} />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Uses <code className="font-mono text-ink-primary">--color-surface-elevated</code>{" "}
                  with outer brass border (<code className="font-mono text-ink-primary">#7a643d</code>)
                  and inner dark obsidian groove (<code className="font-mono text-ink-primary">#0d0b08</code>).
                </p>
              </div>
            </div>
          </SectionPanel>
        </div>

        <PassiveNotablePanel />

        {/* Panel 5: SurfaceCards & Realistic Mini-Composition */}
        <SectionPanel
          title="Surfaces, Cards & Mini-Composition"
          subtitle="SurfaceCard variants (default, socketed, empty) alongside palette tokens."
        >
          <div className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-3">
              {/* Socketed Card Composition */}
              <SurfaceCard
                variant={isSelectedStageSocketed ? "socketed" : "default"}
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-ink-primary">
                          Heavy Swing
                        </h3>
                        {isSelectedStageSocketed && (
                          <StatusBadge variant="socketed">
                            Socketed · {socketedStage}
                          </StatusBadge>
                        )}
                      </div>
                      <StatusBadge
                        variant="meta"
                        items={["Tier 1", "Strength", "Melee Physical"]}
                      />
                    </div>
                    <SegmentedControl<DemoStage>
                      ariaLabel="Heavy Swing stage"
                      size="sm"
                      roman
                      value={selectedStage}
                      onChange={setSelectedStage}
                      options={[
                        {
                          value: "I",
                          label: "I",
                          indicator: socketedStage === "I" ? "jade" : undefined,
                        },
                        {
                          value: "II",
                          label: "II",
                          indicator:
                            socketedStage === "II" ? "jade" : undefined,
                        },
                        {
                          value: "III",
                          label: "III",
                          indicator:
                            socketedStage === "III" ? "jade" : undefined,
                        },
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <InfoTrigger
                      tone="jade"
                      tooltipContent={
                        <span className="text-xs text-ink-secondary">
                          Multiplicative melee physical damage boost.
                        </span>
                      }
                    >
                      +35% more Physical
                    </InfoTrigger>
                    <InfoTrigger
                      tone="crimson"
                      tooltipContent={
                        <span className="text-xs text-ink-secondary">
                          Slower attack cadence on heavy melee swings.
                        </span>
                      }
                    >
                      -10% less Speed
                    </InfoTrigger>
                    <InfoTrigger
                      tone="brass"
                      tooltipContent={
                        <span className="text-xs text-ink-secondary">
                          No additional mana penalty.
                        </span>
                      }
                    >
                      100% Mana
                    </InfoTrigger>
                  </div>

                  <Callout tone="brass" title="Playstyle & Feel Note">
                    Strong boss burst multiplier; best paired with a fast setup
                    skill to offset the slower swing feel.
                  </Callout>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border-hairline pt-3">
                  <StatusBadge variant="highlight">Recommended</StatusBadge>
                  {isSelectedStageSocketed ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setSocketedStage(null);
                        setLastAction("Unsocket Heavy Swing");
                      }}
                    >
                      Unsocket
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setSocketedStage(selectedStage);
                        setLastAction(`Socket Stage ${selectedStage}`);
                      }}
                    >
                      Socket Stage {selectedStage}
                    </Button>
                  )}
                </div>
              </SurfaceCard>

              {/* Default Card */}
              <SurfaceCard
                variant="default"
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink-primary">
                      Default SurfaceCard
                    </h3>
                    <StatusBadge variant="lineage">Lineage</StatusBadge>
                  </div>
                  <StatusBadge
                    variant="meta"
                    items={["#171410", "border #3b3123", "8 px radius"]}
                  />
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Standard card depth sitting cleanly above{" "}
                    <code className="font-mono text-ink-primary">
                      surface-panel
                    </code>{" "}
                    with high-contrast parchment ink (&gt;13:1 WCAG AAA).
                  </p>
                  <Callout tone="frost" title="Cross-Slot Synergy">
                    Produces Chill on hit, unlocking bonus freeze buildup on
                    your Boss Payoff skill.
                  </Callout>
                </div>
                <div className="flex justify-end gap-2 border-t border-border-hairline pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLastAction("Inspect Default Card")}
                  >
                    Details
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setLastAction("Compare Variant")}
                  >
                    Compare
                  </Button>
                </div>
              </SurfaceCard>

              {/* Empty Dashed Card */}
              <SurfaceCard
                variant="empty"
                className="flex flex-col items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <StatusBadge variant="meta" items={["Empty Slot", "Dashed"]} />
                  <h3 className="text-sm font-semibold text-ink-primary">
                    Unassigned Utility Slot
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Use <code className="font-mono text-ink-secondary">variant=&quot;empty&quot;</code>{" "}
                    for open macro skill slots or empty variant placeholders.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setLastAction("Assign Empty Slot")}
                >
                  + Choose Skill
                </Button>
              </SurfaceCard>
            </div>

            {/* Color Token Swatches */}
            <div className="grid gap-4 border-t border-border-hairline pt-4 md:grid-cols-2">
              <div className="space-y-2">
                <StatusBadge variant="meta" items={["Surface Depth Layers"]} />
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {SURFACE_SWATCHES.map((swatch) => (
                    <div
                      key={swatch.name}
                      className="rounded-[var(--radius-control)] border border-border-card bg-surface-card p-1.5"
                    >
                      <div
                        className="h-7 w-full rounded-[2px] border border-border-hairline"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <div className="mt-1.5 truncate text-[11px] font-medium text-ink-primary">
                        {swatch.name}
                      </div>
                      <div className="font-mono text-[10px] text-ink-muted">
                        {swatch.hex}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <StatusBadge variant="meta" items={["Semantic Accents"]} />
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <div
                      key={swatch.name}
                      className="rounded-[var(--radius-control)] border border-border-card bg-surface-card p-1.5"
                    >
                      <div
                        className="h-7 w-full rounded-[2px] border border-black/30"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <div className="mt-1.5 truncate text-[11px] font-medium text-ink-primary">
                        {swatch.name}
                      </div>
                      <div className="font-mono text-[10px] text-ink-muted">
                        {swatch.hex}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </SectionPanel>
      </main>
    </div>
  );
}
