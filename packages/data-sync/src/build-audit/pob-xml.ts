import { SaxesParser } from "saxes";

type Attributes = Record<string, string>;
export type PobGem = Pick<Partial<Attributes>, "gemId" | "skillId" | "variantId" | "nameSpec"> & {
  enabled: boolean;
};
type Group = { enabled: boolean; gems: PobGem[] };

function enabled(value?: string) {
  if (value === undefined || value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw new Error("Invalid flag");
}

// Keep only structural fields. No text nodes, labels, items or XML diagnostics leave here.
export function parsePobXml(xml: string) {
  const parser = new SaxesParser();
  const path: string[] = [];
  let build: Attributes | undefined;
  let activeSet: string | undefined;
  let activeSpec = 1;
  let spec = 0;
  let nodes: string | undefined;
  let selected = false;
  let setCount = 0;
  let selectedCount = 0;
  let hasSkills = false;
  let direct = false;
  const groups: Group[] = [];
  let group: Group | undefined;
  parser.on("doctype", () => { throw new Error("DTD prohibited"); });
  parser.on("opentag", ({ name, attributes: a }) => {
    path.push(name);
    if (path.length > 64 || path[0] !== "PathOfBuilding2") throw new Error("Invalid structure");
    switch (path.slice(1).join("/")) {
      case "Build":
        if (build) throw new Error("Duplicate build");
        build = a;
        break;
      case "Tree":
        activeSpec = Number(a.activeSpec ?? 1);
        break;
      case "Tree/Spec":
        if (++spec === activeSpec) nodes = a.nodes;
        break;
      case "Skills":
        if (hasSkills) throw new Error("Duplicate skills");
        hasSkills = true;
        activeSet = a.activeSkillSet;
        break;
      case "Skills/SkillSet":
        setCount++;
        selected = activeSet === undefined ? setCount === 1 : a.id === activeSet;
        if (selected) selectedCount++;
        break;
      case "Skills/SkillSet/Skill":
        if (!selected) break;
        // fall through for older exports with direct Skill children
      case "Skills/Skill":
        if (path.length === 3) direct = true;
        group = { enabled: enabled(a.enabled), gems: [] };
        break;
      case "Skills/SkillSet/Skill/Gem":
      case "Skills/Skill/Gem":
        if (!group) break;
        if (group.gems.length >= 64) throw new Error("Too many sockets");
        const { gemId, skillId, variantId, nameSpec } = a;
        group.gems.push({ enabled: enabled(a.enabled), gemId, skillId, variantId, nameSpec });
        break;
    }
  });
  parser.on("closetag", () => {
    if (path.pop() === "Skill" && group) {
      if (group.gems.length) groups.push(group);
      group = undefined;
    }
  });
  parser.write(xml).close();
  if ((direct && setCount) || selectedCount > 1 || (activeSet === undefined && setCount > 1)) {
    throw new Error("Ambiguous skill set");
  }
  if (!build || !/^\d+$/.test(build.level ?? "")) throw new Error("Invalid build");
  const treeNodeIds = nodes?.trim() ? [...new Set(nodes.split(",").map((id) => {
    if (!/^\d+$/.test(id.trim())) throw new Error("Invalid node");
    return Number(id);
  }))] : undefined;
  return {
    class: build.className,
    ascendancy: build.ascendClassName && build.ascendClassName !== "None" ? build.ascendClassName : null,
    level: Number(build.level),
    treeNodeIds,
    groups,
  };
}
