import { z } from "zod";
import skills from "../../../../data/generated/skills.json";
import supports from "../../../../data/generated/supports.json";
import tree from "../../../../data/generated/tree.json";

const catalog = [...skills.skills, ...supports.supports];
const gemId = z.string().refine((id) => catalog.some((gem) => gem.id === id));
const gemName = z.string().refine((name) => catalog.some((gem) => gem.name === name));
const socket = z.int().positive();
const gem = z.strictObject({
  socket,
  enabled: z.boolean(),
  id: gemId.optional(),
  name: gemName.optional(),
}).refine(({ id, name }) => !id || !name ||
  catalog.some((entry) => entry.id === id && entry.name === name));

function unique(values: readonly unknown[]): boolean {
  return new Set(values).size === values.length;
}

const group = z.strictObject({
  groupId: z.int().positive(),
  enabled: z.boolean(),
  gems: z.array(gem).min(1),
  links: z.array(z.strictObject({
    from: socket,
    to: socket,
    kind: z.enum(["supports", "triggers"]),
  })),
}).refine(({ gems, links }) => {
  const sockets = gems.map((entry) => entry.socket);
  return unique(sockets) && unique(links.map(({ from, to }) => [from, to].join(":"))) &&
    links.every(({ from, to }) => from !== to && sockets.includes(from) && sockets.includes(to));
});

const observation = z.strictObject({
  class: z.string(),
  ascendancy: z.string().nullable(),
  level: z.int().min(1).max(100),
  treeNodeIds: z.array(z.int().nonnegative()).refine(unique).optional(),
  groups: z.array(group).min(1),
}).refine((value) => {
  const base = tree.classes.find((entry) => entry.name === value.class);
  return base && (value.ascendancy === null || base.ascendancies.includes(value.ascendancy)) &&
    unique(value.groups.map((entry) => entry.groupId));
});

const unresolved = z.strictObject({
  groupId: z.int().positive(),
  socket,
  reason: z.enum(["unknown", "ambiguous", "unsupported"]),
});

export const normalizedCaseSchema = z.strictObject({
  schemaVersion: z.literal(1),
  caseId: z.string().regex(/^case-[0-9]{6}$/),
  source: z.enum(["synthetic", "local", "poe.ninja"]),
  league: z.enum(["Standard", "Hardcore", "Runes of Aldur", "Conquerors of Wraeclast", "unknown"]),
  patch: z.union([z.literal("unknown"), z.string().regex(/^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?[a-z]?$/)]),
  snapshot: z.iso.datetime(),
  observed: observation,
  derived: z.strictObject({ unresolved: z.array(unresolved) }),
  editorial: z.strictObject({ purpose: z.enum(["baseline", "trigger", "regression"]) }).optional(),
}).refine(({ observed, derived }) => {
  // Unknown raw labels must never be copied into an export. Keep the socket instead.
  const open = new Set(derived.unresolved.map(({ groupId, socket }) => groupId + ":" + socket));
  if (open.size !== derived.unresolved.length) return false;
  for (const { groupId, gems } of observed.groups) {
    for (const entry of gems) {
      if (!open.delete(groupId + ":" + entry.socket) && !entry.id) return false;
    }
  }
  return open.size === 0;
});

export const sampleManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  cases: z.array(normalizedCaseSchema).min(1),
}).refine(({ cases }) => unique(cases.map((entry) => entry.caseId)));

export type NormalizedCase = z.infer<typeof normalizedCaseSchema>;
export type SampleManifest = z.infer<typeof sampleManifestSchema>;

export function serializeManifest(input: unknown): string {
  const manifest = sampleManifestSchema.parse(input);
  manifest.cases.sort((a, b) => a.caseId < b.caseId ? -1 : a.caseId > b.caseId ? 1 : 0);
  return JSON.stringify(manifest, null, 2) + "\n";
}
