import { TOOLS, toolBySlug, type ToolDef } from "@/lib/tools/registry";
import { MIN_INDEXABLE_TOOLS, clusterById, type Cluster, type ClusterId } from "./clusters";

/** The ready tools one section of a hub lists. */
export function sectionTools(s: Cluster["sections"][number]): ToolDef[] {
  const list = s.category ? TOOLS.filter((t) => t.category === s.category) : (s.slugs ?? []).map(toolBySlug).filter((t): t is ToolDef => !!t);
  return list.filter((t) => t.status === "ready");
}

/** Every ready tool a hub lists, once each. */
export const clusterTools = (id: ClusterId) => [...new Map(clusterById(id).sections.flatMap(sectionTools).map((t) => [t.slug, t])).values()];

/** A hub goes into search results once it lists enough tools to be useful. */
export const isClusterIndexable = (id: ClusterId) => clusterTools(id).length >= MIN_INDEXABLE_TOOLS;
