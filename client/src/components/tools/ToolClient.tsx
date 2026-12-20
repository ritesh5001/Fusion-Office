"use client";

/**
 * Picks what a tool page runs, and loads only that code:
 * - custom tools: their own full interface,
 * - new-layout tools (widgets/): the module with their preset,
 * - upload → options → result tools: ToolRunner plus the one spec module they live in.
 *
 * Each `dynamic()` below is its own chunk. The `import()` calls are written out
 * (not built in a loop) so Next can see them and pre-render the tool's HTML.
 */
import { useEffect, type ComponentType } from "react";
import dynamic from "next/dynamic";
import type { ToolDef } from "@/lib/tools/registry";
import { isCustomTool, type CustomTool } from "@/lib/tools/custom";
import { recordVisit } from "@/lib/tools/prefs";
import { SPEC_MODULE_OF, type SpecModule, type Specs } from "./specModules";
import { WIDGET_OF, type WidgetModule } from "./widgets";
import { ToolLoading } from "./ToolLoading";

// Tools with their own interface (browser-only, so no server rendering).
const CUSTOM: Record<CustomTool, ComponentType> = {
  "organize-pdf": dynamic(() => import("./custom/OrganizeTool").then((m) => m.OrganizeTool), { ssr: false }),
  "crop-pdf": dynamic(() => import("./custom/CropTool").then((m) => m.CropTool), { ssr: false }),
  "pdf-forms": dynamic(() => import("./custom/FormsTool").then((m) => m.FormsTool), { ssr: false }),
  "compare-pdf": dynamic(() => import("./custom/CompareTool").then((m) => m.CompareTool), { ssr: false }),
  "scan-to-pdf": dynamic(() => import("./custom/ScanTool").then((m) => m.ScanTool), { ssr: false }),
  workflows: dynamic(() => import("./custom/WorkflowsTool").then((m) => m.WorkflowsTool), { ssr: false }),
  "remove-watermark": dynamic(() => import("./custom/UnwatermarkTool").then((m) => m.UnwatermarkTool), { ssr: false }),
  "remove-watermark-image": dynamic(() => import("./custom/ImageUnwatermarkTool").then((m) => m.ImageUnwatermarkTool), { ssr: false }),
  "image-editor": dynamic(() => import("./custom/ImageEditor").then((m) => m.ImageEditor), { ssr: false }),
  "crop-image": dynamic(() => import("./custom/ImageEditor").then((m) => () => <m.ImageEditor mode="crop" />), { ssr: false }),
  "chat-with-pdf": dynamic(() => import("./custom/ChatPdfTool").then((m) => m.ChatPdfTool), { ssr: false }),
  "pdf-to-audio": dynamic(() => import("./custom/ReadAloudTool").then((m) => m.ReadAloudTool), { ssr: false }),
  "gst-invoice": dynamic(() => import("./custom/GstInvoiceTool").then((m) => m.GstInvoiceTool), { ssr: false }),
  "quotation-maker": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="quotation" />), { ssr: false }),
  "proforma-invoice": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="proforma" />), { ssr: false }),
  "blur-image": dynamic(() => import("./custom/BlurImageTool").then((m) => m.BlurImageTool), { ssr: false }),
  "markdown-editor": dynamic(() => import("./custom/MarkdownEditorTool").then((m) => m.MarkdownEditorTool), { ssr: false }),
  "delivery-challan": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="challan" />), { ssr: false }),
  "bill-generator": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="bill" />), { ssr: false }),
  "purchase-order": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="purchase" />), { ssr: false }),
  "credit-note": dynamic(() => import("./custom/GstInvoiceTool").then((m) => () => <m.GstInvoiceTool kind="credit" />), { ssr: false }),
  "pdf-presentation": dynamic(() => import("./custom/PresentationTool").then((m) => m.PresentationTool), { ssr: false }),
};

type Props = { tool: ToolDef };
const loading = () => <ToolLoading />;

// New-layout tools. Server-rendered, so the tool's controls are in the page's HTML.
const WIDGETS: Record<WidgetModule, ComponentType<Props>> = {
  json: dynamic(() => import("./widgets/jsonTools"), { loading }),
  finance: dynamic(() => import("./widgets/financeTools"), { loading }),
  random: dynamic(() => import("./widgets/randomTools"), { loading }),
  timer: dynamic(() => import("./widgets/timerTools"), { loading }),
  exif: dynamic(() => import("./widgets/exifTools"), { loading }),
  reference: dynamic(() => import("./widgets/referenceTools"), { loading }),
  css: dynamic(() => import("./widgets/cssTools"), { loading }),
  case: dynamic(() => import("./widgets/caseTools"), { loading }),
  count: dynamic(() => import("./widgets/countTools"), { loading }),
  encode: dynamic(() => import("./widgets/encodeTools"), { loading }),
  extract: dynamic(() => import("./widgets/extractTools"), { loading }),
  lines: dynamic(() => import("./widgets/lineTools"), { loading }),
  style: dynamic(() => import("./widgets/styleTools"), { loading }),
  diff: dynamic(() => import("./widgets/diffTools"), { loading }),
  format: dynamic(() => import("./widgets/formatTools"), { loading }),
  markdown: dynamic(() => import("./widgets/markdownTools"), { loading }),
  regex: dynamic(() => import("./widgets/regexTools"), { loading }),
  math: dynamic(() => import("./widgets/mathTools"), { loading }),
  tax: dynamic(() => import("./widgets/taxTools"), { loading }),
  business: dynamic(() => import("./widgets/businessTools"), { loading }),
  life: dynamic(() => import("./widgets/lifeTools"), { loading }),
  date: dynamic(() => import("./widgets/dateTools"), { loading }),
  unit: dynamic(() => import("./widgets/unitTools"), { loading }),
  barcode: dynamic(() => import("./widgets/barcodeTools"), { loading }),
  qrscan: dynamic(() => import("./widgets/qrScanTools"), { loading }),
  csv: dynamic(() => import("./widgets/csvTools"), { loading }),
  dataconv: dynamic(() => import("./widgets/dataTools"), { loading }),
  devgen: dynamic(() => import("./widgets/devgenTools"), { loading }),
  crypto: dynamic(() => import("./widgets/cryptoTools"), { loading }),
  web: dynamic(() => import("./widgets/webTools"), { loading }),
  device: dynamic(() => import("./widgets/deviceTools"), { loading }),
  http: dynamic(() => import("./widgets/httpTools"), { loading }),
  network: dynamic(() => import("./widgets/networkTools"), { loading }),
  playground: dynamic(() => import("./widgets/playgroundTools"), { loading }),
  seopreview: dynamic(() => import("./widgets/seoPreviewTools"), { loading }),
  mock: dynamic(() => import("./widgets/mockTools"), { loading }),
  har: dynamic(() => import("./widgets/harTools"), { loading }),
  imagestudio: dynamic(() => import("./widgets/imageStudioTools"), { loading }),
  texture: dynamic(() => import("./widgets/textureTools"), { loading }),
  webcam: dynamic(() => import("./widgets/webcamTools"), { loading }),
  imagecalc: dynamic(() => import("./widgets/imageCalcTools"), { loading }),
  color: dynamic(() => import("./widgets/colorTools"), { loading }),
  cssstudio: dynamic(() => import("./widgets/cssStudioTools"), { loading }),
  designcalc: dynamic(() => import("./widgets/designCalcTools"), { loading }),
  social: dynamic(() => import("./widgets/socialCanvasTools"), { loading }),
  socialtext: dynamic(() => import("./widgets/socialTextTools"), { loading }),
  svg: dynamic(() => import("./widgets/svgTools"), { loading }),
  font: dynamic(() => import("./widgets/fontTools"), { loading }),
  audio: dynamic(() => import("./widgets/audioTools"), { loading }),
  recorder: dynamic(() => import("./widgets/recorderTools"), { loading }),
  tone: dynamic(() => import("./widgets/toneTools"), { loading }),
  video: dynamic(() => import("./widgets/videoTools"), { loading }),
  bizdocs: dynamic(() => import("./widgets/bizDocTools"), { loading }),
  career: dynamic(() => import("./widgets/careerTools"), { loading }),
  files: dynamic(() => import("./widgets/fileTools"), { loading }),
  pdfinspect: dynamic(() => import("./widgets/pdfInspectTools"), { loading }),
  vault: dynamic(() => import("./widgets/vaultTools"), { loading }),
  httpclient: dynamic(() => import("./widgets/httpClientTools"), { loading }),
  videoconvert: dynamic(() => import("./widgets/videoConvert"), { loading }),
  player: dynamic(() => import("./widgets/videoPlayer"), { loading }),
};

type RunnerModule = typeof import("./ToolRunner");
/** ToolRunner bound to one spec module. */
const bind = ([{ ToolRunner }, specs]: [RunnerModule, Specs]) =>
  function Runner({ tool }: Props) {
    const spec = specs[tool.slug];
    return spec ? <ToolRunner tool={tool} spec={spec} /> : null;
  };

const RUNNERS: Record<SpecModule, ComponentType<Props>> = {
  core: dynamic(() => Promise.all([import("./ToolRunner"), import("./specs").then((m) => m.CORE_SPECS)]).then(bind), { loading }),
  image: dynamic(() => Promise.all([import("./ToolRunner"), import("./imageSpecs").then((m) => m.IMAGE_SPECS as unknown as Specs)]).then(bind), { loading }),
  more: dynamic(() => Promise.all([import("./ToolRunner"), import("./moreSpecs").then((m) => m.MORE_SPECS)]).then(bind), { loading }),
  pdf3: dynamic(() => Promise.all([import("./ToolRunner"), import("./pdfSpecs3").then((m) => m.PDF_SPECS_3 as unknown as Specs)]).then(bind), { loading }),
  photo: dynamic(() => Promise.all([import("./ToolRunner"), import("./photoSpecs").then((m) => m.PHOTO_SPECS as unknown as Specs)]).then(bind), { loading }),
  doc: dynamic(() => Promise.all([import("./ToolRunner"), import("./docSpecs").then((m) => m.DOC_SPECS as unknown as Specs)]).then(bind), { loading }),
  pdf4: dynamic(() => Promise.all([import("./ToolRunner"), import("./pdfSpecs4").then((m) => m.PDF_SPECS_4 as unknown as Specs)]).then(bind), { loading }),
  ai: dynamic(() => Promise.all([import("./ToolRunner"), import("./aiSpecs").then((m) => m.AI_SPECS as unknown as Specs)]).then(bind), { loading }),
  image4: dynamic(() => Promise.all([import("./ToolRunner"), import("./imageSpecs4").then((m) => m.IMAGE_SPECS_4 as unknown as Specs)]).then(bind), { loading }),
  text: dynamic(() => Promise.all([import("./ToolRunner"), import("./textSpecs").then((m) => m.TEXT_SPECS as unknown as Specs)]).then(bind), { loading }),
  effects: dynamic(() => Promise.all([import("./ToolRunner"), import("./effectSpecs").then((m) => m.EFFECT_SPECS)]).then(bind), { loading }),
  transform: dynamic(() => Promise.all([import("./ToolRunner"), import("./transformSpecs").then((m) => m.TRANSFORM_SPECS)]).then(bind), { loading }),
  compose: dynamic(() => Promise.all([import("./ToolRunner"), import("./composeSpecs").then((m) => m.COMPOSE_SPECS)]).then(bind), { loading }),
  pdf7: dynamic(() => Promise.all([import("./ToolRunner"), import("./pdfSpecs7").then((m) => m.PDF_SPECS_7)]).then(bind), { loading }),
};

/** `tool` is required for every registry tool; only the Workflows page (not a registry tool) passes a slug alone. */
export function ToolClient({ slug, tool }: { slug: string; tool?: ToolDef }) {
  // Remember the tool for "Recent" in search (this device only).
  useEffect(() => {
    if (tool) recordVisit(tool.slug);
  }, [tool]);

  if (isCustomTool(slug)) {
    const Custom = CUSTOM[slug];
    return <Custom />;
  }
  if (!tool) return null;
  const widget = WIDGET_OF[slug];
  if (widget) {
    const Widget = WIDGETS[widget];
    return <Widget tool={tool} />;
  }
  const module = SPEC_MODULE_OF[slug];
  if (!module) return null;
  const Runner = RUNNERS[module];
  return <Runner tool={tool} />;
}
