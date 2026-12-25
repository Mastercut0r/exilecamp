import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  checkMetaSocketSkillCompatibility, createEmptyBuildPlan, evaluateSupportTargets,
  FOCUS_TAG_CATALOG, getBuildActiveSupportUsage, getFocusTagDefinition, getSkillBoardCategory, inferDefaultSkillFocus,
  MAX_SUPPORT_SOCKETS, parseBuildPlanJson, serializeBuildPlanJson, SKILL_FOCUSES,
  skillMatchesFocusTag, updateBuildPlanMeta, validateBuildPlan,
  type BuildSkillSlot, type SkillDefinition, type SkillFocus, type SupportDefinition,
} from "@poe2-planner/domain";
import skillData from "../../../../data/generated/skills.json";
import supportData from "../../../../data/generated/supports.json";
import { decodeSnapshot } from "./decode.js";
import { normalizedCaseSchema, sampleManifestSchema, type NormalizedCase } from "./schema.js";

const skills = new Map((skillData.skills as SkillDefinition[]).map(s => [s.id, s]));
const supports = new Map((supportData.supports as SupportDefinition[]).map(s => [s.id, s]));
const overridesSchema = z.array(z.strictObject({
  caseId: normalizedCaseSchema.shape.caseId,
  focusTags: z.array(z.string().refine(id => getFocusTagDefinition(id)?.id === id))
    .refine(tags => new Set(tags).size === tags.length).optional(),
  roles: z.array(z.strictObject({
    groupId: z.int().positive(),
    role: z.enum(SKILL_FOCUSES),
  })).default([]).refine(rows => new Set(rows.map(r => r.groupId)).size === rows.length),
})).refine(rows => new Set(rows.map(r => r.caseId)).size === rows.length);

type Group = NormalizedCase["observed"]["groups"][number];
type Override = z.infer<typeof overridesSchema>[number];
type Omission = { socket: number; reasons: readonly string[] };

function convertGroup(group: Group, unresolved: Set<number>, role?: SkillFocus) {
  const { groupId, links, gems } = group;
  const omitted: Omission[] = [];
  const active = gems.filter(g => {
    if (group.enabled && g.enabled && !unresolved.has(g.socket)) return true;
    omitted.push({ socket: g.socket, reasons: [!group.enabled || !g.enabled ? "disabled" : "unresolved"] });
    return false;
  });
  // A directed star has one host. Never promote a secondary gem if the host was lost.
  const hosts = new Set(links.map(l => l.kind === "supports" ? l.to : l.from));
  const host = hosts.size ? [...hosts][0] : gems.length === 1 ? gems[0]!.socket : 1;
  const main = active.find(g => g.socket === host);
  const skill = main?.id && skills.get(main.id);
  if (!skill || hosts.size > 1) {
    const reason = hosts.size > 1 ? "conflicting-links" : "missing-host";
    for (const gem of active) omitted.push({ socket: gem.socket, reasons: [reason] });
    return { report: { groupId, omitted } };
  }

  const embedded: SkillDefinition[] = [];
  const accepted: SupportDefinition[] = [];
  const candidates: { socket: number; support: SupportDefinition }[] = [];
  // Resolve triggers first so supports can match a socketed spell even when listed earlier.
  for (const { socket, id } of active) {
    if (socket === host) continue;
    const child = id && skills.get(id);
    const support = id && supports.get(id);
    if (child && links.some(l => l.kind === "triggers" && l.to === socket)) {
      const result = checkMetaSocketSkillCompatibility(skill, child, embedded);
      if (!result.compatible) omitted.push({ socket, reasons: result.reasons });
      else if (embedded.length >= MAX_SUPPORT_SOCKETS) omitted.push({ socket, reasons: ["socket-limit"] });
      else embedded.push(child);
    } else if (support && links.some(l => l.kind === "supports" && l.from === socket)) {
      candidates.push({ socket, support });
    } else {
      omitted.push({ socket, reasons: ["missing-or-invalid-link"] });
    }
  }
  for (const { socket, support } of candidates) {
    const { compatibility } = evaluateSupportTargets(skill, support, embedded, accepted);
    if (!compatibility.compatible) omitted.push({ socket, reasons: compatibility.reasons });
    else if (embedded.length + accepted.length >= MAX_SUPPORT_SOCKETS)
      omitted.push({ socket, reasons: ["socket-limit"] });
    else accepted.push(support);
  }
  const id = "slot-" + groupId;
  const variantId = "variant-" + groupId;
  const suggested = inferDefaultSkillFocus(skill);
  const category = getSkillBoardCategory(skill);
  const slot: BuildSkillSlot = {
    id, skillId: skill.id, role: role ?? suggested, activeVariantId: variantId,
    variants: [{
      id: variantId, name: "Default", supportIds: accepted.map(s => s.id),
      ...(embedded.length ? { socketedSkillIds: embedded.map(s => s.id) } : {}),
    }],
  };
  return {
    slot,
    report: {
      groupId, slotId: id, category, omitted,
      role: { suggested, source: "inferDefaultSkillFocus", technicalDefault: role === undefined },
    },
    tags: category === "active" ? FOCUS_TAG_CATALOG.filter(tag =>
      tag.profileSection === "identity" && skillMatchesFocusTag(skill, tag.id)).map(tag => tag.id) : [],
  };
}

function convertCase(input: NormalizedCase, override?: Override) {
  const { caseId, observed, derived } = input;
  const roles = new Map(override?.roles.map(r => [r.groupId, r.role]));
  const groups = observed.groups.map(group => {
    const unresolved = derived.unresolved.filter(g => g.groupId === group.groupId);
    return convertGroup(group, new Set(unresolved.map(g => g.socket)), roles.get(group.groupId));
  });
  const slots = groups.flatMap(g => g.slot ? [g.slot] : []);
  if (override?.roles.some(r => !groups.some(g => g.slot && g.report.groupId === r.groupId)))
    throw new Error("Unmapped override");
  const suggestions = FOCUS_TAG_CATALOG.flatMap(({ id }) => {
    const groupIds = groups.filter(g => g.tags?.includes(id)).map(g => g.report.groupId);
    return groupIds.length ? [{ id, groupIds }] : [];
  });
  // Keep cross-slot conflicts as evidence without choosing a winner between groups.
  const usage = getBuildActiveSupportUsage({ skillSlots: slots }, supports);
  const families = new Map<string, { slotId: string; supportId: string }[]>();
  for (const { slotId, supportId, gemFamily } of usage) {
    const key = gemFamily ? "family:" + gemFamily : "id:" + supportId;
    const entries = families.get(key) ?? [];
    entries.push({ slotId, supportId });
    families.set(key, entries);
  }
  const conflicts = [...families.values()].filter(entries => entries.length > 1);
  const report = {
    conflicts,
    input, overrides: override ?? null, groups: groups.map(g => g.report),
    profile: { source: "skillMatchesFocusTag", uncertain: true, suggestions },
  };
  if (!slots.length) return { report: { ...report, status: "unmapped" } };

  const base = updateBuildPlanMeta(createEmptyBuildPlan({
    id: caseId, name: caseId, className: observed.class,
    ascendancyName: observed.ascendancy ?? undefined,
    focusTags: override?.focusTags ?? suggestions.map(s => s.id), skillSlots: slots,
  }), { level: observed.level });
  const plan = { ...base, meta: { ...base.meta, importedNodeIds: observed.treeNodeIds ?? [] } };
  const validated = validateBuildPlan(plan);
  const json = serializeBuildPlanJson(plan);
  const parsed = parseBuildPlanJson(json);
  if (!validated.ok || !parsed.ok || !isDeepStrictEqual(parsed.buildPlan, plan))
    throw new Error("Invalid plan");
  const partial = conflicts.length || derived.unresolved.length || groups.some(g =>
    g.report.omitted.some(o => !o.reasons.includes("disabled")));
  return { report: { ...report, status: partial ? "partial" : "complete" }, json };
}

export function convertBuilds(raw: unknown, edits: unknown = []) {
  const manifest = sampleManifestSchema.safeParse(raw);
  const { cases, report: decoder } = manifest.success
    ? { cases: manifest.data.cases, report: null } : decodeSnapshot(raw);
  const overrides = new Map(overridesSchema.parse(edits).map(row => [row.caseId, row]));
  const plans = new Map<string, string>();
  const results = cases.sort((a, b) => a.caseId < b.caseId ? -1 : 1).map(input => {
    const { report, json } = convertCase(input, overrides.get(input.caseId));
    overrides.delete(input.caseId);
    if (json) plans.set(input.caseId, json);
    return report;
  });
  if (overrides.size) throw new Error("Unknown override");
  return { plans, report: { schemaVersion: 1, decoder, results } };
}
