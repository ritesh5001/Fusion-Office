/**
 * Tools that use one of the new layouts (text, calculator, generator, live,
 * inspector, reference, studio). Each widget module serves several tools: it
 * picks the preset for the slug it's given. ToolClient loads one module per page.
 */
export const WIDGET_MODULE_IDS = ["json", "finance", "random", "timer", "exif", "reference", "css"] as const;
export type WidgetModule = (typeof WIDGET_MODULE_IDS)[number];

export const WIDGET_OF: Record<string, WidgetModule> = {
  "json-formatter": "json",
  "emi-calculator": "finance",
  "password-generator": "random",
  stopwatch: "timer",
  "exif-viewer": "exif",
  "http-status": "reference",
  "gradient-generator": "css",
};
