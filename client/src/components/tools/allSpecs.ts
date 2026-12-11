/**
 * Every spec module, merged. Only for places that genuinely need all of them
 * (Workflows, the homepage drop zone, tests). Tool pages load one module each:
 * see specModules.ts and ToolClient.tsx.
 */
import type { SpecModule, Specs } from "./specModules";
import { CORE_SPECS } from "./specs";
import { IMAGE_SPECS } from "./imageSpecs";
import { MORE_SPECS } from "./moreSpecs";
import { PDF_SPECS_3 } from "./pdfSpecs3";
import { PHOTO_SPECS } from "./photoSpecs";
import { DOC_SPECS } from "./docSpecs";
import { PDF_SPECS_4 } from "./pdfSpecs4";
import { AI_SPECS } from "./aiSpecs";
import { IMAGE_SPECS_4 } from "./imageSpecs4";
import { TEXT_SPECS } from "./textSpecs";
import { EFFECT_SPECS } from "./effectSpecs";
import { TRANSFORM_SPECS } from "./transformSpecs";
import { COMPOSE_SPECS } from "./composeSpecs";
import { PDF_SPECS_7 } from "./pdfSpecs7";

export const SPECS_BY_MODULE: Record<SpecModule, Specs> = {
  core: CORE_SPECS,
  image: IMAGE_SPECS as unknown as Specs,
  more: MORE_SPECS,
  pdf3: PDF_SPECS_3 as unknown as Specs,
  photo: PHOTO_SPECS as unknown as Specs,
  doc: DOC_SPECS as unknown as Specs,
  pdf4: PDF_SPECS_4 as unknown as Specs,
  ai: AI_SPECS as unknown as Specs,
  image4: IMAGE_SPECS_4 as unknown as Specs,
  text: TEXT_SPECS as unknown as Specs,
  effects: EFFECT_SPECS,
  transform: TRANSFORM_SPECS,
  compose: COMPOSE_SPECS,
  pdf7: PDF_SPECS_7,
};

export const SPECS: Specs = Object.assign({}, ...Object.values(SPECS_BY_MODULE));
