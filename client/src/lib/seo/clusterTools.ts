import { TOOLS, toolBySlug, type ToolDef } from "@/lib/tools/registry";
import { MIN_INDEXABLE_TOOLS, clusterById, type Cluster, type ClusterId } from "./clusters";

/** The ready tools one section of a hub lists. */
export function sectionTools(s: Cluster["sections"][number]): ToolDef[] {
  // A section can list some of a category's tools (category + slugs), a whole category, or hand-picked slugs.
  const picked = (s.slugs ?? []).map(toolBySlug).filter((t): t is ToolDef => !!t);
  const list = s.category ? (s.slugs ? picked.filter((t) => t.category === s.category) : TOOLS.filter((t) => t.category === s.category)) : picked;
  return list.filter((t) => t.status === "ready");
}

/** Every ready tool a hub lists, once each. */
export const clusterTools = (id: ClusterId) => [...new Map(clusterById(id).sections.flatMap(sectionTools).map((t) => [t.slug, t])).values()];

/** A hub goes into search results once it lists enough tools to be useful. */
export const isClusterIndexable = (id: ClusterId) => clusterTools(id).length >= MIN_INDEXABLE_TOOLS;
