/**
 * Tool categories, on their own so the site shell and navigation can use them
 * without loading the whole tool registry (registry.ts re-exports them).
 */
export type Category =
  | "view"
  | "office"
  | "organize"
  | "optimize"
  | "convert-to"
  | "convert-from"
  | "edit"
  | "security"
  | "intelligence"
  | "image"
  | "media"
  | "developer"
  | "data"
  | "calculator"
  | "utility"
  | "design"
  | "text";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "view", label: "Viewers" },
  { id: "office", label: "Word, Excel, PowerPoint" },
  { id: "organize", label: "Organize" },
  { id: "optimize", label: "Optimize" },
  { id: "convert-to", label: "Convert to PDF" },
  { id: "convert-from", label: "Convert from PDF" },
  { id: "edit", label: "Edit" },
  { id: "security", label: "Security" },
  { id: "intelligence", label: "Intelligence" },
  { id: "image", label: "Images" },
  { id: "media", label: "Audio & video" },
  { id: "developer", label: "Developer" },
  { id: "data", label: "Data & CSV" },
  { id: "calculator", label: "Calculators" },
  { id: "utility", label: "Utilities" },
  { id: "design", label: "Design" },
  { id: "text", label: "Text" },
];
