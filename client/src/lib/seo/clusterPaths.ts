/**
 * Which hub page each category lives on, kept apart from the hub copy in
 * clusters.ts so the site header can link to hubs without shipping it.
 */
import type { Category } from "@/lib/tools/categories";

export type ClusterId = "pdf-tools" | "pdf-converter" | "office-tools" | "image-tools" | "ai-pdf-tools" | "developer-tools" | "calculators" | "utilities" | "design-tools" | "text-tools" | "audio-video-tools";

/** The cluster that is the breadcrumb parent of each registry category. */
export const CATEGORY_CLUSTER: Record<Category, ClusterId> = {
  view: "office-tools",
  office: "office-tools",
  organize: "pdf-tools",
  optimize: "pdf-tools",
  edit: "pdf-tools",
  security: "pdf-tools",
  "convert-to": "pdf-converter",
  "convert-from": "pdf-converter",
  intelligence: "ai-pdf-tools",
  image: "image-tools",
  media: "audio-video-tools",
  developer: "developer-tools",
  data: "developer-tools",
  calculator: "calculators",
  utility: "utilities",
  design: "design-tools",
  text: "text-tools",
};

/** A hub's page is its id at the site root (a test holds CLUSTERS to this). */
export const clusterPath = (id: ClusterId) => `/${id}`;

/** Where a category's tools are listed: its section on its cluster page. */
export const categoryHref = (category: Category) => `${clusterPath(CATEGORY_CLUSTER[category])}#cat-${category}`;
