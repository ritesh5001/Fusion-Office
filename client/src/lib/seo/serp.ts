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
