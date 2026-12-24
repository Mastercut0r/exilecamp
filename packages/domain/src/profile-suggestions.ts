import {
  updateBuildProfile,
  type BuildPlan,
  type BuildProfilePrioritiesPatch,
} from "./build-plan.js";
import {
  FOCUS_TAG_CATALOG,
  getFocusTagDefinition,
  getFocusTagProfileGroup,
  getFocusTagsByProfileGroup,
  type ProfileTagGroup,
} from "./focus-tags.js";
import {
  evaluateBuildProfileFocus,
  mechanicRole,
  type BuildProfileFocusResult,
} from "./profile-focus.js";
import {
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfilePlausibility,
  isPlausible,
  hasLowPlausibility,
  type BuildProfilePlausibilityInput,
  type BuildProfilePlausibilityResult,
  type ProfilePlausibilityFinding,
} from "./profile-plausibility.js";

type Input = BuildProfilePlausibilityInput;
type Plan = Input["buildPlan"];

export interface ProfileAssessment {
  readonly focus: BuildProfileFocusResult;
  readonly plausibility: BuildProfilePlausibilityResult;
}

export function assessBuildProfile(input: Input): ProfileAssessment {
  const plausibility = evaluateBuildProfilePlausibility(input);
  return {
    plausibility,
    focus: evaluateBuildProfileFocus(input.buildPlan, plausibility),
  };
}

function prepare(input: Input) {
  const catalog =
    "kind" in input.catalog
      ? input.catalog
      : createProfilePlausibilityCatalogIndex(input.catalog);
  function assess(buildPlan: Plan): ProfileAssessment {
    return assessBuildProfile({ ...input, catalog, buildPlan });
  }
  return { catalog, assess, before: assess(input.buildPlan) };
}

export interface ProfileTagHint {
  readonly active: boolean;
  readonly focus: {
    readonly group: ProfileTagGroup;
    readonly role: "neutral" | "subsumed" | "withinAllowance" | "sharedExcess";
    readonly excessDelta: number;
  };
  /** Includes indirect links, e.g. adding Lightning resolves an existing Shock gap. */
  readonly mechanics: readonly ProfilePlausibilityFinding[];
  readonly mechanicalRole: "neutral" | "unassessed" | "linked";
  readonly preview: ProfileAssessment;
}

/** Active tags describe the current profile. Inactive ones preview exactly one addition. */
export function evaluateBuildProfileTagHints(
  input: Input,
): ReadonlyMap<string, ProfileTagHint> {
  const { assess, before } = prepare(input);
  const selected = new Set(input.buildPlan.focusTags.map((tag) => tag.trim()));
  const hints = new Map<string, ProfileTagHint>();
  for (const { id, profileGroup: group } of FOCUS_TAG_CATALOG) {
    const active = selected.has(id);
    const preview = active
      ? before
      : assess(updateBuildProfile(input.buildPlan, { addTags: [id] }));
    const summary =
      group === "defense" ? undefined : preview.focus.groups[group];
    const mechanics = preview.plausibility.findings.filter(
      (f) =>
        f.tagIds.includes(id) || f.evidence.expectedSourceTagIds.includes(id),
    );
    hints.set(id, {
      active,
      preview,
      focus: {
        group,
        role: !summary
          ? "neutral"
          : summary.subsumedTagIds.includes(id)
            ? "subsumed"
            : preview.focus.reasons.some(
                  (r) => r.group === group && r.tagIds.includes(id) && r.excess,
                )
              ? "sharedExcess"
              : "withinAllowance",
        excessDelta: preview.focus.totalExcess - before.focus.totalExcess,
      },
      mechanics,
      mechanicalRole: mechanics.length
        ? "linked"
        : !summary || group === "playstyleTrait"
          ? "neutral"
          : "unassessed",
    });
  }
  return hints;
}

interface SuggestionBase {
  readonly id: string;
  readonly goalTagIds: readonly string[];
  /** Original findings with provenance and evidence IDs. New evidence is in after. */
  readonly findings: readonly ProfilePlausibilityFinding[];
  readonly before: ProfileAssessment;
  readonly after: ProfileAssessment;
}

export interface ProfileAdvice extends SuggestionBase {
  readonly kind: "advice";
  readonly reason:
    | "CHOOSE_IDENTITY"
    | "CHECK_SOURCE"
    | "MATCHING_SKILLS"
    | "INSUFFICIENT_EVIDENCE";
}

export interface ProfileChange extends SuggestionBase {
  readonly kind: "change";
  readonly reason:
    "ADD_DAMAGE" | "REDUCE_SPREAD" | "KEEP_IDENTITY" | "SWITCH_IDENTITY";
  readonly update: {
    readonly addTags: readonly string[];
    readonly removeTags: readonly string[];
    readonly priorities: BuildProfilePrioritiesPatch;
  };
  readonly basis: string;
}

export type BuildProfileSuggestion = ProfileChange | ProfileAdvice;

function snapshot(plan: Plan): string {
  return JSON.stringify([
    "id" in plan ? plan.id : null,
    [...plan.focusTags].sort(),
    plan.profilePriorities?.primaryIdentity,
    plan.profilePriorities?.primaryDamage,
    plan.skillSlots,
    plan.meta?.importedNodeIds,
  ]);
}

const damageTags = getFocusTagsByProfileGroup("damage").map((t) => t.id);
const styles = getFocusTagsByProfileGroup("combatStyle").map((t) => t.id);

interface Candidate {
  change: ProfileChange;
  directProducer: boolean;
  skillCount: number;
}

/**
 * Prefer the current identity, then primary damage, active evidence, a primary
 * skill producing the target mechanic, retained goals, broader skill evidence,
 * and finally the stable ID. A consumer alone never counts as active evidence.
 */
function compareCandidates(a: Candidate, b: Candidate): number {
  const x = a.change;
  const y = b.change;
  const { primaryIdentity, primaryDamage } = x.before.focus.priorities;
  const retains = (tag?: string) =>
    Number(y.goalTagIds.includes(tag ?? "")) -
    Number(x.goalTagIds.includes(tag ?? ""));
  return (
    retains(primaryIdentity.value) ||
    retains(primaryDamage.value) ||
    y.after.plausibility.summary.activeEvidenceCount -
      x.after.plausibility.summary.activeEvidenceCount ||
    Number(b.directProducer) - Number(a.directProducer) ||
    x.update.removeTags.length - y.update.removeTags.length ||
    b.skillCount - a.skillCount ||
    (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)
  );
}

/** Search selected identity anchors × catalog styles × damage types, never tag subsets. */
export function suggestBuildProfile(
  input: Input,
): readonly BuildProfileSuggestion[] {
  const { buildPlan } = input;
  const { catalog, assess, before } = prepare(input);
  const { focus, plausibility } = before;
  const { primaryIdentity, primaryDamage } = focus.priorities;
  const identity = primaryIdentity.value;
  const selected = new Set(buildPlan.focusTags.map((tag) => tag.trim()));
  const offensive = FOCUS_TAG_CATALOG.filter(
    (t) => t.profileGroup !== "defense",
  ).map((t) => t.id);
  const current = offensive.filter((id) => selected.has(id));
  function advice(
    reason: ProfileAdvice["reason"],
    findings: readonly ProfilePlausibilityFinding[],
  ): ProfileAdvice {
    return {
      kind: "advice",
      reason,
      id: reason,
      goalTagIds: current,
      findings,
      before,
      after: before,
    };
  }
  if (!identity) return [advice("CHOOSE_IDENTITY", [])];
  const sources = plausibility.issues.filter((f) =>
    f.code.startsWith("MECHANIC_"),
  );
  if (focus.hasDamage && !focus.totalExcess) {
    if (isPlausible(plausibility.status)) {
      return [advice("MATCHING_SKILLS", plausibility.supportedConnections)];
    }
    if (!plausibility.issues.length) {
      return [advice("INSUFFICIENT_EVIDENCE", plausibility.dataLimitations)];
    }
    if (
      sources.length === plausibility.issues.length &&
      sources.every((f) => f.severity === "conditional")
    ) {
      return [advice("CHECK_SOURCE", sources)];
    }
  }

  const basis = snapshot(buildPlan);
  const candidates = new Map<string, Candidate>();
  const { archetype, combatStyle, mechanic, playstyleTrait } = focus.groups;
  const rules =
    "rules" in input.profileRules
      ? input.profileRules.rules
      : input.profileRules;
  const activeMechanics = mechanic.countedTagIds.filter((tag) =>
    plausibility.supportedConnections.some(
      (f) =>
        (f.source === "activeBuild" || f.source === "allocatedPassive") &&
        f.tagIds.includes(tag),
    ),
  );
  const skills = (tag: string) => catalog.skillIdsByFocusTag.get(tag) ?? [];

  const consider = (
    anchor: string,
    style: string | undefined,
    damage: string,
  ) => {
    const core = [...new Set([anchor, ...(style ? [style] : []), damage])];
    const matches = skills(anchor).filter((id) =>
      core.every((tag) => skills(tag).includes(id)),
    );
    if (!matches.length) return;
    const goals = new Set(core);
    // Retain a coherent conversion even when narrowing unrelated choices.
    const conversion = focus.conversion;
    if (
      conversion &&
      matches.includes(conversion.skillId) &&
      (damage === conversion.from ||
        conversion.targets.some((t) => t.to === damage))
    ) {
      goals.add(conversion.from);
      for (const { to } of conversion.targets)
        if (selected.has(to)) goals.add(to);
    }
    const parent = getFocusTagDefinition(anchor)?.parentTagId;
    if (parent && selected.has(parent)) goals.add(parent);
    for (const tag of playstyleTrait.countedTagIds.slice(
      0,
      playstyleTrait.allowance,
    ))
      goals.add(tag);

    // Keep active sources first. Replace unsupported mechanics only with documented
    // typical sources. The evaluator below still has to verify the whole proposal.
    if (mechanic.count) {
      const typical = rules
        .filter(
          (rule) =>
            rule.applicationMode !== "explicitChanceRequired" &&
            rule.typicalSourceFocusTags.some((tag) => goals.has(tag)),
        )
        .map((rule) => rule.targetFocusTag);
      const roles = new Set<string>();
      for (const tag of [...activeMechanics, ...mechanic.countedTagIds]) {
        const role = mechanicRole(tag);
        if (roles.has(role)) continue;
        if (
          activeMechanics.includes(tag) ||
          typical.includes(tag) ||
          role === "resource" ||
          (!rules.some((r) => r.targetFocusTag === tag) &&
            plausibility.supportedConnections.some(
              (f) =>
                f.tagIds.includes(tag) &&
                f.evidence.catalogSkillIds.some((id) =>
                  skills(anchor).includes(id),
                ),
            ))
        ) {
          goals.add(tag);
          roles.add(role);
        }
      }
      if (
        !roles.size ||
        (roles.size === 1 && roles.has("resource") && mechanic.count > 1)
      ) {
        const replacement = getFocusTagsByProfileGroup("mechanic").find((t) =>
          typical.includes(t.id),
        );
        if (replacement) goals.add(replacement.id);
      }
    }

    const goalTagIds = offensive.filter((tag) => goals.has(tag));
    const addTags = goalTagIds.filter((tag) => !selected.has(tag));
    const removeTags = current.filter((tag) => !goals.has(tag));
    if (!addTags.length && !removeTags.length) return;
    // Narrow a coherent hybrid using only its own goals.
    if (
      focus.hasDamage &&
      isPlausible(plausibility.status) &&
      addTags.length
    )
      return;
    const priorities: BuildProfilePrioritiesPatch = {
      ...(!goals.has(identity) ? { primaryIdentity: anchor } : {}),
      ...(primaryDamage.value && !goals.has(primaryDamage.value)
        ? { primaryDamage: damage }
        : {}),
    };
    const update = { addTags, removeTags, priorities };
    const after = assess(updateBuildProfile(buildPlan, update));
    if (
      !isPlausible(after.plausibility.status) ||
      after.focus.totalExcess > focus.totalExcess
    )
      return;
    const reason = priorities.primaryIdentity
      ? "SWITCH_IDENTITY"
      : !focus.hasDamage
        ? "ADD_DAMAGE"
        : focus.totalExcess && !addTags.length
          ? "REDUCE_SPREAD"
          : "KEEP_IDENTITY";
    const id = reason + ":" + goalTagIds.join("+");
    const directProducer = after.plausibility.supportedConnections.some(
      (f) =>
        f.code === "MECHANIC_SOURCE_SUPPORTED" &&
        f.evidence.catalogSkillIds.some((s) => matches.includes(s)),
    );
    candidates.set(id, {
      change: {
        kind: "change",
        id,
        reason,
        goalTagIds,
        update,
        basis,
        before,
        after,
        findings: plausibility.findings.filter(
          (f) =>
            f.tagIds.some((tag) => removeTags.includes(tag)) ||
            f.severity !== "supported",
        ),
      },
      directProducer,
      skillCount: matches.length,
    });
  };

  for (const anchor of [
    ...archetype.countedTagIds,
    ...combatStyle.countedTagIds,
  ]) {
    const options =
      getFocusTagProfileGroup(anchor) === "combatStyle" || !combatStyle.count
        ? [undefined]
        : styles;
    for (const style of options) {
      for (const damage of damageTags) consider(anchor, style, damage);
    }
  }

  const ranked = [...candidates.values()]
    .sort(compareCandidates)
    .map((c) => c.change);
  // Give an incompatible secondary identity its own route when one is proven.
  const alternative =
    hasLowPlausibility(plausibility.status)
      ? ranked.find((c) => c.reason === "SWITCH_IDENTITY")
      : undefined;
  const result: BuildProfileSuggestion[] = ranked.slice(0, 2);
  if (alternative && alternative !== ranked[0]) result[1] = alternative;
  if (sources.length) result.push(advice("CHECK_SOURCE", sources));
  if (!ranked.length || !ranked[0]?.goalTagIds.includes(identity)) {
    result.unshift(
      advice("INSUFFICIENT_EVIDENCE", [
        ...plausibility.issues,
        ...plausibility.dataLimitations,
      ]),
    );
  }
  return result.slice(0, 3);
}

/** Revalidate against the current catalog and rules. Apply only the newly computed patch. */
export function applyBuildProfileSuggestion(
  input: Input & { readonly buildPlan: BuildPlan },
  suggestion: BuildProfileSuggestion,
): BuildPlan {
  const { buildPlan } = input;
  if (suggestion.kind === "advice" || suggestion.basis !== snapshot(buildPlan))
    return buildPlan;
  const current = suggestBuildProfile(input).find(
    (option) => option.id === suggestion.id,
  );
  return current?.kind === "change"
    ? updateBuildProfile(buildPlan, current.update)
    : buildPlan;
}
