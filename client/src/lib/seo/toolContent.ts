import { TOOLS, type ToolDef } from "@/lib/tools/registry";
import type { ToolSeo } from "./content/types";
import { toolDescription } from "@/lib/tools/descriptions";
import { ORGANIZE } from "./content/organize";
import { OPTIMIZE, EDIT } from "./content/optimize-edit";
import { CONVERT_TO, CONVERT_FROM } from "./content/convert";
import { SECURITY, AI } from "./content/security-ai";
import { IMAGE, OFFICE } from "./content/image-office";
import { WAVE3 } from "./content/wave3";
import { WAVE4 } from "./content/wave4";
import { VIEWERS } from "./content/viewers";
import { UTILITIES } from "./content/utilities";
import { TEXT_TOOLS } from "./content/textTools";
import { DEV_TOOLS } from "./content/devTools";
import { DEV_TOOLS_3 } from "./content/devTools3";
import { IMAGE_TOOLS_4 } from "./content/imageTools4";
import { DESIGN_TOOLS_5 } from "./content/designTools5";
import { MEDIA_TOOLS_6 } from "./content/mediaTools6";
import { VIDEO_PAGES } from "./content/videoPages";
import { AUDIO_PAGES } from "./content/audioPages";
import { OFFICE_TOOLS_7 } from "./content/phase7Tools";
import { CALCULATORS } from "./content/calculators";
import { EVERYDAY } from "./content/everyday";
import { PDF_CORE_EXTRAS } from "./content/extras/pdfCore";
import { IMAGE_EXTRAS } from "./content/extras/images";
import { MEDIA_EXTRAS } from "./content/extras/media";
import { DEVELOPER_EXTRAS } from "./content/extras/developer";
import { TEXT_DESIGN_EXTRAS } from "./content/extras/textDesign";
import { UTILITY_EXTRAS } from "./content/extras/utility";
import type { ToolExtra } from "./content/extras/types";

export type { ToolSeo };

/** Each tool's own page content. */
const BASE_CONTENT: Record<string, ToolSeo> = {
  workflows: {
    title: "PDF Workflows – Chain PDF Tools and Run Them in One Go",
    description: "Build a reusable PDF workflow: chain steps like rotate, OCR, compress, watermark and protect, save it, and run it on as many PDFs as you like. Free.",
    intent: ["pdf workflow", "batch process pdf", "automate pdf tasks", "pdf batch processing"],
    anchor: "Automate PDF tasks with a workflow",
    howTo: "create a PDF workflow",
    intro: "Do the same PDF steps often? Chain tools into a workflow, save it on this device, and run the whole sequence on any number of PDFs at once.",
    steps: ["Add steps in the order they should run, such as Repair, Rotate, Compress and Protect.", "Adjust each step's settings.", "Give the workflow a name and save it to reuse later.", "Choose your PDFs and run it; download each result or all of them as a ZIP."],
    features: ["Chain any tool that turns one PDF into another PDF.", "Saved workflows stay on this device.", "Runs on many files in one go, in your browser."],
    uses: ["Compress and watermark every report before sending it out.", "OCR and protect batches of scanned documents."],
    related: ["compress-pdf", "ocr-pdf", "watermark-pdf", "protect-pdf", "rotate-pdf"],
  },
  ...OFFICE,
  ...ORGANIZE,
  ...OPTIMIZE,
  ...CONVERT_TO,
  ...CONVERT_FROM,
  ...EDIT,
  ...SECURITY,
  ...AI,
  ...IMAGE,
  ...WAVE3,
  ...WAVE4,
  ...VIEWERS,
  ...UTILITIES,
  ...TEXT_TOOLS,
  ...DEV_TOOLS,
  ...DEV_TOOLS_3,
  ...IMAGE_TOOLS_4,
  ...DESIGN_TOOLS_5,
  ...MEDIA_TOOLS_6,
  ...VIDEO_PAGES,
  ...AUDIO_PAGES,
  ...OFFICE_TOOLS_7,
  ...CALCULATORS,
  ...EVERYDAY,
};

/** FAQs and limits written per tool after the first pass (SEO phases, docs/SEO_PLAN.md). */
const EXTRAS: Record<string, ToolExtra> = { ...PDF_CORE_EXTRAS, ...IMAGE_EXTRAS, ...MEDIA_EXTRAS, ...DEVELOPER_EXTRAS, ...TEXT_DESIGN_EXTRAS, ...UTILITY_EXTRAS };

/** Page content and search intent for every tool, keyed by slug. */
export const TOOL_CONTENT: Record<string, ToolSeo> = Object.fromEntries(
  Object.entries(BASE_CONTENT).map(([slug, c]) => {
    const x = EXTRAS[slug];
    if (!x) return [slug, c];
    return [slug, { ...c, faq: [...(c.faq ?? []), ...(x.faq ?? [])], limits: [...(c.limits ?? []), ...(x.limits ?? [])] }];
  }),
);

export function contentFor(tool: Pick<ToolDef, "slug" | "name">): ToolSeo {
  return (
    TOOL_CONTENT[tool.slug] ?? {
      title: `${tool.name} – Free Online Tool`,
      description: toolDescription(tool.slug),
      intent: [tool.name.toLowerCase()],
      anchor: tool.name,
      intro: toolDescription(tool.slug),
      steps: [],
      features: [],
      uses: [],
    }
  );
}

/** Slugs in the registry without written content (should be empty; checked by tests). */
export const missingContent = () => TOOLS.filter((t) => !TOOL_CONTENT[t.slug]).map((t) => t.slug);

/** Is this tool's page meant to be in search results? */
export const isIndexable = (t: Pick<ToolDef, "status">) => t.status === "ready";
