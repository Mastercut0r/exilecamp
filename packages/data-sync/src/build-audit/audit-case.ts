import {
  analyzeMacroCombos, calculateBuildSpiritSummary, checkMetaSocketSkillCompatibility,
  createProfilePlausibilityCatalogIndex, evaluateBuildProfileFocus, evaluateBuildProfilePlausibility,
  evaluateSupportTargets, getBuildSlotBoardCategory, parseBuildPlanJson,
  type BuildPlan, type GeneratedTreeDataset, type ProfileRule, type SkillDefinition, type SupportDefinition,
} from "@poe2-planner/domain";
import skillData from "../../../../data/generated/skills.json";
import supportData from "../../../../data/generated/supports.json";
import rules from "../../../../data/generated/profile-rules.json";
import tree from "../../../../data/generated/tree.json";
import type { convertBuilds } from "./convert.js";
import type { NormalizedCase } from "./schema.js";

type Conversion = ReturnType<typeof convertBuilds>["report"]["results"][number];
const catalog = { skills: skillData.skills as SkillDefinition[], supports: supportData.supports as SupportDefinition[] };
const index = createProfilePlausibilityCatalogIndex({ ...catalog, passives: (tree as unknown as GeneratedTreeDataset).nodes });
const nodes = new Map(tree.nodes.map(n => [n.id, n]));
export const catalogPatch = tree.meta.treeVersion.replaceAll("_", ".");

function treeEvidence({ observed, patch }: NormalizedCase) {
  if (!observed.treeNodeIds?.length) return "absent";
  if (patch !== catalogPatch) return "unverified-patch";
  for (const id of observed.treeNodeIds) {
    const node = nodes.get(id);
    if (!node || (node.ascendancyName && node.ascendancyName !== observed.ascendancy) ||
        (node.classesStart?.length && !node.classesStart.includes(observed.class))) return "unmapped";
  }
  return "used";
}

function coach(plan: Pick<BuildPlan, "focusTags" | "skillSlots"> & Partial<Pick<BuildPlan, "meta">>) {
  const result = evaluateBuildProfilePlausibility({
    buildPlan: plan, catalog: index, profileRules: rules.rules as ProfileRule[],
  });
  const focus = evaluateBuildProfileFocus(plan, result);
  return {
    focus: focus.status,
    reasons: focus.reasons.map(({ code, group, excess }) => ({ code, group, excess })),
    plausibility: result.status,
    findings: result.findings.map(({ id, severity, source, evidence, openExplanations }) => ({
      id, severity, source, expectedSources: evidence.expectedSourceTagIds,
      activeSlots: evidence.activeSlotIds, explanations: openExplanations,
    })),
    resources: result.resourcePlans.map(({ tag, stage, passive }) => ({ tag, stage, allocated: passive?.allocated })),
  };
}

// Read the original links, including sockets missing from the exported variant.
// Keep gem order and the full observed peer set, even when a peer was rejected.
function observedLinks({ observed, derived }: NormalizedCase) {
  return observed.groups.filter(g => g.enabled).flatMap(({ groupId, gems, links }) => {
    const enabled = gems.filter(g => g.enabled);
    const ids = new Map(enabled.map(g => [g.socket, g.id]));
    for (const entry of derived.unresolved) {
      if (entry.groupId === groupId) ids.set(entry.socket, undefined);
    }
    const active = links.filter(l => ids.has(l.from) && ids.has(l.to));
    const skill = (socket: number) => index.skillsById.get(ids.get(socket) ?? "");
    const support = (socket: number) => index.supportsById.get(ids.get(socket) ?? "");
    const children = new Map<number, SkillDefinition[]>();
    const triggers = new Map<typeof links[number], ReturnType<typeof checkMetaSocketSkillCompatibility>>();
    for (const { socket } of enabled) {
      for (const link of active) {
        if (link.kind !== "triggers" || link.to !== socket) continue;
        const main = skill(link.from);
        const child = skill(socket);
        if (!main || !child) continue;
        const embedded = children.get(link.from) ?? [];
        const result = checkMetaSocketSkillCompatibility(main, child, embedded);
        triggers.set(link, result);
        if (result.compatible) embedded.push(child);
        children.set(link.from, embedded);
      }
    }
    return active.map(link => {
      const { from, to, kind } = link;
      const main = skill(to);
      const candidate = support(from);
      const peers = active.flatMap(other => {
        const peer = support(other.from);
        return other !== link && other.kind === "supports" && other.to === to && peer ? [peer] : [];
      });
      // evaluateSupportTargets calls checkSupportCompatibility for the host and valid trigger targets.
      const result = kind === "triggers" ? triggers.get(link)
        : main && candidate && evaluateSupportTargets(main, candidate, children.get(to), peers).compatibility;
      return { groupId, from, to, kind, compatible: result?.compatible ?? null, reasons: result?.reasons ?? [] };
    });
  });
}

export function auditCase(row: Conversion, json?: string) {
  const { input, groups, conflicts, status } = row;
  const { caseId, observed, derived, patch } = input;
  const parsed = json && parseBuildPlanJson(json);
  if (parsed && !parsed.ok) throw new Error("Invalid plan");
  const plan = parsed ? parsed.buildPlan : undefined;
  const treeStatus = treeEvidence(input);
  const links = observedLinks(input);
  const enabledGroups = observed.groups.filter(g => g.enabled);
  const slots = plan?.skillSlots ?? [];
  const spirit = calculateBuildSpiritSummary({ skillSlots: slots }, index.skillsById);
  const verifiedPlan = plan && { ...plan, meta: treeStatus === "used" ? plan.meta : undefined };
  const combos = verifiedPlan && analyzeMacroCombos(verifiedPlan, { ...catalog, passives: index.passives }, { maxSkillSuggestions: 0, maxSupportSuggestions: 0 });
  const categories = slots.map(s => getBuildSlotBoardCategory(s, index.skillsById));
  return {
    caseId, mapping: status, patch: patch === "unknown" ? "unknown" : patch === catalogPatch ? "match" : "different",
    tree: plan ? treeStatus : "no-plan",
    unresolved: derived.unresolved.map(g => g.reason),
    sockets: observed.groups.reduce((n, g) => n + g.gems.length, 0),
    profile: plan ? coach({ focusTags: plan.focusTags, skillSlots: [] }) : null,
    board: verifiedPlan ? coach(verifiedPlan) : null,
    macro: {
      groups: enabledGroups.length, active: categories.filter(c => c === "active").length,
      spirit: spirit.slots.length, reserved: spirit.totalReservedSpirit,
      lost: enabledGroups.filter(g => !slots.some(s => s.id === "slot-" + g.groupId)).map(g => g.groupId),
      triggerSockets: slots.reduce((n, s) => n + (s.variants[0]?.socketedSkillIds?.length ?? 0), 0),
      combos: combos?.links.map(({ producerSlotId, consumerSlotId, mechanic }) =>
        ({ producerSlotId, consumerSlotId, mechanic })) ?? [],
      gaps: combos?.coreGaps.map(g => g.id) ?? [],
    },
    omissions: groups.flatMap(g => g.omitted.filter(o => !o.reasons.includes("disabled"))
      .map(o => ({ groupId: g.groupId, socket: o.socket, reasons: o.reasons }))),
    conflicts: conflicts.length, links,
  };
}

export type AuditCase = ReturnType<typeof auditCase>;
