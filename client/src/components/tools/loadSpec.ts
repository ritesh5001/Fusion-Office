import { SPEC_MODULE_OF, type SpecModule, type Specs } from "./specModules";
import type { ToolSpec } from "./ToolRunner";

/** Each spec module as its own chunk. */
export const SPEC_LOADERS: Record<SpecModule, () => Promise<Specs>> = {
  core: () => import("./specs").then((m) => m.CORE_SPECS),
  image: () => import("./imageSpecs").then((m) => m.IMAGE_SPECS as unknown as Specs),
  more: () => import("./moreSpecs").then((m) => m.MORE_SPECS),
  pdf3: () => import("./pdfSpecs3").then((m) => m.PDF_SPECS_3 as unknown as Specs),
  photo: () => import("./photoSpecs").then((m) => m.PHOTO_SPECS as unknown as Specs),
  doc: () => import("./docSpecs").then((m) => m.DOC_SPECS as unknown as Specs),
  pdf4: () => import("./pdfSpecs4").then((m) => m.PDF_SPECS_4 as unknown as Specs),
  ai: () => import("./aiSpecs").then((m) => m.AI_SPECS as unknown as Specs),
  image4: () => import("./imageSpecs4").then((m) => m.IMAGE_SPECS_4 as unknown as Specs),
  text: () => import("./textSpecs").then((m) => m.TEXT_SPECS as unknown as Specs),
  effects: () => import("./effectSpecs").then((m) => m.EFFECT_SPECS),
  transform: () => import("./transformSpecs").then((m) => m.TRANSFORM_SPECS),
  compose: () => import("./composeSpecs").then((m) => m.COMPOSE_SPECS),
  pdf7: () => import("./pdfSpecs7").then((m) => m.PDF_SPECS_7),
};

/** One tool's spec, loading only the module it lives in. */
export async function loadSpec(slug: string): Promise<ToolSpec<never> | undefined> {
  const module = SPEC_MODULE_OF[slug];
  return module ? (await SPEC_LOADERS[module]())[slug] : undefined;
}
