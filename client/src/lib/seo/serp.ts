/**
 * Search-result wording for tool pages: the trust points people look for
 * (no ads, no sign-up, unlimited) where Google shows them, without making
 * the title so long that Google cuts it off.
 */

/** Google cuts titles off at about 600px, roughly 60–65 characters. */
const TITLE_MAX = 65;

const TITLE_TAGS = [" | No Ads, No Sign-up", " | No Sign-up", " | No Ads"];
/** "Unlimited" only for tools that run on the device: server and AI tools have fair-use rate limits. */
export const trustLine = (unlimited: boolean) => `No ads · No sign-up · ${unlimited ? "Unlimited" : "Free"}.`;

/**
 * Title with the longest trust tag that still fits. Google already shows the
 * site name above the title, so the tag replaces "| Fusion Office"; the brand
 * stays only when no tag fits.
 */
export function serpTitle(title: string, brand: string): string {
  for (const tag of TITLE_TAGS) if ((title + tag).length <= TITLE_MAX) return title + tag;
  const branded = `${title} | ${brand}`;
  return branded.length <= TITLE_MAX ? branded : title;
}

/** The full tag on every tool title: "Unlimited" only where it's true (AI and server tools have fair-use limits). */
export const toolTitleTag = (unlimited: boolean) => ` | No Ads, No Sign-up, ${unlimited ? "Unlimited" : "Free"}`;

/**
 * Tool page title: the main keyword phrase (the part before " – ") followed
 * by the full trust tag, so it shows in the blue link of every result.
 * The rest of the written title ("Thumb Impression to Transparent PNG")
 * would push the tag past Google's cut-off, so it's left to the description.
 * A long phrase loses a trailing "Online"/"Free" first, which the tag implies.
 */
/** Shorter keyword phrases for the few tool names too long to sit next to the tag. */
const SHORT_HEADS: Record<string, string> = {
  "Split PDF by Blank Pages or QR Codes": "Split PDF by Blank Page or QR",
  "Compress PDF to 100 KB, 200 KB or 1 MB Online": "Compress PDF to 100 KB or 200 KB",
  "Scan to PDF with Your Phone Camera": "Scan to PDF with Phone Camera",
  "ID Card Front and Back on One Page PDF": "ID Card Front & Back on One Page",
  "Bank Statement PDF to Excel Converter": "Bank Statement PDF to Excel",
  "Digitally Sign PDF with DSC Certificate (.pfx / .p12) Online": "Sign PDF with DSC (.pfx/.p12)",
  "Photo & Signature Resizer for SSC, UPSC, IBPS, NEET Forms": "Exam Photo & Signature Resizer",
};

export function toolSerpTitle(title: string, unlimited: boolean): string {
  const tag = toolTitleTag(unlimited);
  let head = title.split(/ – | — | \| /)[0].trim();
  head = SHORT_HEADS[head] ?? head;
  if ((head + tag).length > TITLE_MAX) head = head.replace(/(\s+(Online|Free))+$/i, "");
  return head + tag;
}

const NO_SIGNUP = String.raw`no sign-?up(?: needed| required)?`;

/**
 * Description led by the trust line. "No sign-up" is then dropped from the
 * rest so it isn't said twice, keeping the sentence intact:
 * "No sign-up, no watermark." → "No watermark."; "Free, no sign-up, and…" → "Free, and…".
 */
export function serpDescription(description: string, unlimited: boolean): string {
  const d = description
    .trim()
    // Mid-sentence: "Free, no sign-up, and…" → "Free, and…"; "converter, no sign-up." → "converter."
    .replace(new RegExp(String.raw`,\s*(?:and\s+)?${NO_SIGNUP}(?=[,.])`, "gi"), "")
    // In a list: "no daily limit, no sign-up and tools…" → "no daily limit and tools…"
    .replace(new RegExp(String.raw`,\s*${NO_SIGNUP} and `, "gi"), " and ")
    // Starting a sentence: "No sign-up, no watermark." / "No sign-up and no watermarks." → "No watermark."
    .replace(new RegExp(String.raw`(^|[.!?]\s+)No sign-?up(?: needed| required)?(?:,| and) (\w)`, "g"), (_m, pre: string, c: string) => pre + c.toUpperCase())
    // A sentence of its own: "… and sign. No sign-up." → "… and sign."
    .replace(new RegExp(String.raw`(^|\s+)No sign-?up(?: needed| required)?\.(?=\s|$)`, "g"), "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return `${trustLine(unlimited)} ${d}`;
}
