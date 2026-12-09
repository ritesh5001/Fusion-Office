/**
 * Where each upload → options → result tool's spec lives. A tool page loads
 * only its own module, so adding tools doesn't make every tool page heavier.
 *
 * SPEC_MODULE_OF is checked against the modules by tests/specs.test.mts: add
 * a tool's slug here when you add its spec.
 */
import type { ToolSpec } from "./ToolRunner";

export type Specs = Record<string, ToolSpec<never>>;

export const SPEC_MODULE_IDS = ["core", "image", "more", "pdf3", "photo", "doc", "pdf4", "ai", "image4", "text", "effects"] as const;
export type SpecModule = (typeof SPEC_MODULE_IDS)[number];

const s = (slugs: string, module: SpecModule) => Object.fromEntries(slugs.split(/\s+/).filter(Boolean).map((slug) => [slug, module]));

/** Slug → the module that defines its spec. */
export const SPEC_MODULE_OF: Record<string, SpecModule> = {
  ...s(
    `merge-pdf split-pdf rotate-pdf compress-pdf repair-pdf ocr-pdf hindi-ocr jpg-to-pdf pdf-to-jpg pdf-to-word pdf-to-powerpoint
     pdf-to-excel pdf-to-markdown word-to-pdf cdr-converter powerpoint-to-pdf excel-to-pdf html-to-pdf watermark-pdf page-numbers
     protect-pdf unlock-pdf redact-pdf summarize-pdf translate-pdf`,
    "core",
  ),
  ...s("jpg-to-svg compress-image resize-image convert-image rotate-image", "image"),
  ...s(
    `alternate-mix pages-per-sheet flip-pdf split-in-half split-by-size split-by-bookmarks split-by-text pdf-to-zip gst-filing-prep
     bates-numbering header-footer flatten-pdf edit-metadata invert-colours text-to-handwriting pdf-to-handwriting markdown-to-pdf
     csv-to-pdf ebook-to-pdf pdf-to-html pdf-to-epub pdf-to-csv extract-text extract-images remove-restrictions auto-redact-pii
     privacy-scanner file-fingerprint thumbmark-maker`,
    "more",
  ),
  ...s(
    `delete-pdf-pages extract-pdf-pages add-blank-pages reverse-pdf booklet-pdf poster-pdf compress-pdf-to-size remove-blank-pages
     deskew-pdf trim-pdf-margins resize-pdf-pages grayscale-pdf stamp-pdf qr-code-pdf pdf-bookmarks pdf-attachments remove-annotations
     bank-statement-to-excel`,
    "pdf3",
  ),
  ...s(
    `remove-background passport-photo-maker exam-photo-resizer id-card-to-pdf heic-to-jpg heic-to-pdf webp-to-jpg png-to-jpg
     jpg-to-png tiff-to-jpg`,
    "photo",
  ),
  ...s("rent-receipt salary-slip", "doc"),
  ...s(
    `pdf-to-pdfa web-optimize-pdf pdf-to-svg pdf-to-tiff pdf-to-png office-converter email-to-pdf pdf-to-json enhance-scan
     split-by-separator overlay-pdf sanitize-pdf sign-pdf-certificate verify-pdf-signature`,
    "pdf4",
  ),
  ...s("quiz-generator flashcard-maker ai-data-extraction pdf-to-presentation-ai ats-resume-checker", "ai"),
  ...s("image-to-text watermark-image photo-collage batch-rename qr-code-generator", "image4"),
  ...s("unicode-to-krutidev krutidev-to-unicode resume-builder", "text"),
  ...s("grayscale-image", "effects"),
};
