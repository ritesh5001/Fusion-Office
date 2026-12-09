/**
 * "Fancy" text: letters swapped for Unicode look-alikes (mathematical bold,
 * script, circled…) that paste anywhere plain text goes, plus the reverse.
 * These are real Unicode characters, so screen readers may read them oddly;
 * the tool pages say so.
 */

export type StyleId =
  | "bold"
  | "italic"
  | "boldItalic"
  | "script"
  | "boldScript"
  | "fraktur"
  | "boldFraktur"
  | "doubleStruck"
  | "sans"
  | "sansBold"
  | "sansItalic"
  | "sansBoldItalic"
  | "monospace"
  | "circled"
  | "circledNegative"
  | "squared"
  | "squaredNegative"
  | "fullwidth"
  | "smallCaps"
  | "superscript"
  | "upsideDown"
  | "mirrored"
  | "strikethrough"
  | "slash"
  | "underline"
  | "doubleUnderline"
  | "overline"
  | "regional"
  | "parenthesized"
  | "wide";

/** Starting code points for A, a and 0 in the Mathematical Alphanumeric Symbols block. */
const MATH: Partial<Record<StyleId, [number, number, number?]>> = {
  bold: [0x1d400, 0x1d41a, 0x1d7ce],
  italic: [0x1d434, 0x1d44e],
  boldItalic: [0x1d468, 0x1d482],
  script: [0x1d49c, 0x1d4b6],
  boldScript: [0x1d4d0, 0x1d4ea],
  fraktur: [0x1d504, 0x1d51e],
  boldFraktur: [0x1d56c, 0x1d586],
  doubleStruck: [0x1d538, 0x1d552, 0x1d7d8],
  sans: [0x1d5a0, 0x1d5ba, 0x1d7e2],
  sansBold: [0x1d5d4, 0x1d5ee, 0x1d7ec],
  sansItalic: [0x1d608, 0x1d622],
  sansBoldItalic: [0x1d63c, 0x1d656],
  monospace: [0x1d670, 0x1d68a, 0x1d7f6],
};

/** Letters that already existed elsewhere in Unicode, so the math block has a gap there. */
const HOLES: Partial<Record<StyleId, Record<string, string>>> = {
  italic: { h: "ℎ" },
  script: { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" },
  fraktur: { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" },
  doubleStruck: { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" },
};

const zip = (from: string, to: string): Record<string, string> => {
  const t = [...to];
  return Object.fromEntries([...from].map((c, i) => [c, t[i]]));
};

const SMALL_CAPS = zip("abcdefghijklmnopqrstuvwxyz", "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ");
const SUPERSCRIPT = zip("abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVW0123456789+-=()", "ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾");
const UPSIDE = zip(
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,'\"!?()[]{}<>_&;",
  "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ꓭƆꓷƎℲ⅁HIſꓘ˥WNOԀῸꓤS⊥∩ΛMX⅄Z0Ɩᄅ∩ㄣϛ9ㄥ86˙'„,¡¿)(][}{><‾⅋؛",
);
const MIRROR = zip("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()[]{}<>", "ɒdɔbɘʇǫʜiįʞlmnoqpɿƨƚυvwxγzAᙠƆᗡƎꟻᎮHIႱꓘ⅃MИOꟼỌЯƧTUVWXYƸ)(][}{><");
const PAREN = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((c, i) => [c, String.fromCodePoint(0x249c + i)]));
const COMBINING: Partial<Record<StyleId, string>> = { strikethrough: "̶", slash: "̸", underline: "̲", doubleUnderline: "̳", overline: "̅" };

function styleChar(c: string, s: StyleId): string {
  const code = c.codePointAt(0)!;
  const upper = c >= "A" && c <= "Z";
  const lower = c >= "a" && c <= "z";
  const digit = c >= "0" && c <= "9";
  const math = MATH[s];
  if (math) {
    const hole = HOLES[s]?.[c];
    if (hole) return hole;
    if (upper) return String.fromCodePoint(math[0] + code - 65);
    if (lower) return String.fromCodePoint(math[1] + code - 97);
    if (digit && math[2]) return String.fromCodePoint(math[2] + code - 48);
    return c;
  }
  switch (s) {
    case "circled":
      if (upper) return String.fromCodePoint(0x24b6 + code - 65);
      if (lower) return String.fromCodePoint(0x24d0 + code - 97);
      if (c === "0") return "⓪";
      if (digit) return String.fromCodePoint(0x2460 + code - 49);
      return c;
    case "circledNegative":
      if (upper || lower) return String.fromCodePoint(0x1f150 + c.toUpperCase().charCodeAt(0) - 65);
      if (c === "0") return "⓿";
      if (digit) return String.fromCodePoint(0x2776 + code - 49);
      return c;
    case "squared":
      return upper || lower ? String.fromCodePoint(0x1f130 + c.toUpperCase().charCodeAt(0) - 65) : c;
    case "squaredNegative":
      return upper || lower ? String.fromCodePoint(0x1f170 + c.toUpperCase().charCodeAt(0) - 65) : c;
    case "regional":
      // Regional indicators: a zero-width space between them stops pairs turning into flags.
      return upper || lower ? String.fromCodePoint(0x1f1e6 + c.toUpperCase().charCodeAt(0) - 65) + "​" : c;
    case "fullwidth":
      if (c === " ") return "　";
      return code >= 0x21 && code <= 0x7e ? String.fromCodePoint(code + 0xfee0) : c;
    case "wide":
      return c === " " ? "  " : `${c} `;
    case "smallCaps":
      return SMALL_CAPS[c.toLowerCase()] && (lower || upper) ? SMALL_CAPS[c.toLowerCase()] : c;
    case "superscript":
      return SUPERSCRIPT[c] ?? SUPERSCRIPT[c.toLowerCase()] ?? c;
    case "parenthesized":
      return PAREN[c.toLowerCase()] ?? (digit && c !== "0" ? String.fromCodePoint(0x2474 + code - 49) : c);
    default:
      return c;
  }
}

export function stylize(text: string, s: StyleId): string {
  if (s === "upsideDown") return [...text].reverse().map((c) => UPSIDE[c] ?? c).join("");
  if (s === "mirrored") return text.split("\n").map((l) => [...l].reverse().map((c) => MIRROR[c] ?? c).join("")).join("\n");
  const mark = COMBINING[s];
  if (mark) return [...text].map((c) => (/\s/.test(c) ? c : c + mark)).join("");
  return [...text].map((c) => styleChar(c, s)).join("").replace(/​(?=\s|$)/g, "");
}

export const STYLES: { id: StyleId; label: string }[] = [
  { id: "bold", label: "Bold (serif)" },
  { id: "italic", label: "Italic (serif)" },
  { id: "boldItalic", label: "Bold italic" },
  { id: "sansBold", label: "Bold (sans)" },
  { id: "sansItalic", label: "Italic (sans)" },
  { id: "sansBoldItalic", label: "Bold italic (sans)" },
  { id: "sans", label: "Sans" },
  { id: "script", label: "Script" },
  { id: "boldScript", label: "Bold script" },
  { id: "fraktur", label: "Fraktur (gothic)" },
  { id: "boldFraktur", label: "Bold fraktur" },
  { id: "doubleStruck", label: "Double-struck" },
  { id: "monospace", label: "Monospace" },
  { id: "smallCaps", label: "Small caps" },
  { id: "circled", label: "Circled" },
  { id: "circledNegative", label: "Circled (filled)" },
  { id: "squared", label: "Squared" },
  { id: "squaredNegative", label: "Squared (filled)" },
  { id: "parenthesized", label: "Parenthesized" },
  { id: "fullwidth", label: "Full width" },
  { id: "wide", label: "Spaced out" },
  { id: "superscript", label: "Superscript" },
  { id: "regional", label: "Letter emoji" },
  { id: "strikethrough", label: "Strikethrough" },
  { id: "slash", label: "Slashed" },
  { id: "underline", label: "Underline" },
  { id: "doubleUnderline", label: "Double underline" },
  { id: "overline", label: "Overline" },
  { id: "upsideDown", label: "Upside down" },
  { id: "mirrored", label: "Mirrored" },
];

// ── Back to plain text ───────────────────────────────────────────────────

let REVERSE: Map<string, string> | null = null;

/** Every styled character → its plain letter, built from the forward tables. */
function reverseMap(): Map<string, string> {
  if (REVERSE) return REVERSE;
  const m = new Map<string, string>();
  const plain = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  for (const { id } of STYLES) {
    if (id === "upsideDown" || id === "mirrored" || COMBINING[id] || id === "wide") continue;
    for (const c of plain) {
      const styled = styleChar(c, id).replace("​", "");
      if (styled !== c && !m.has(styled)) m.set(styled, c);
    }
  }
  // Small caps and upside-down letters have no case of their own; map to lower case.
  for (const [k, v] of Object.entries(SMALL_CAPS)) if (v !== k) m.set(v, k);
  REVERSE = m;
  return m;
}

const UPSIDE_BACK = new Map(Object.entries(UPSIDE).filter(([k, v]) => k !== v && !/[0-9.,'"!?()[\]{}<>_&;]/.test(k)).map(([k, v]) => [v, k]));
const UPSIDE_ALL_BACK = new Map(Object.entries(UPSIDE).map(([k, v]) => [v, k]));

/** Does this look like upside-down text (several letters that only appear flipped)? */
export function looksUpsideDown(text: string): boolean {
  const letters = [...text].filter((c) => /\p{L}/u.test(c));
  const flipped = letters.filter((c) => UPSIDE_BACK.has(c)).length;
  return letters.length > 0 && flipped >= Math.max(2, letters.length * 0.3);
}

/**
 * Plain letters from any of the styles: compatibility normalisation (NFKC)
 * handles most of them; small caps, filled circles and squares, regional
 * letters, combining strokes and upside-down text are mapped back by hand.
 */
export function toPlain(text: string): string {
  let s = text;
  if (looksUpsideDown(s)) s = [...s].reverse().map((c) => UPSIDE_ALL_BACK.get(c) ?? c).join("");
  s = s.replace(/[̶̸̲̳̅]/g, "").replace(/​/g, "");
  const rev = reverseMap();
  s = [...s].map((c) => rev.get(c) ?? c).join("");
  s = s.normalize("NFKC");
  // "Ａ" etc. are handled by NFKC; the ideographic space too. Spaced-out text ("h e l l o") stays as is: it's ambiguous.
  return s;
}

/** Counts characters that aren't plain (styled letters), to tell people what was changed. */
export const styledCount = (text: string) => [...text].filter((c) => c.codePointAt(0)! > 0x2000 && toPlain(c) !== c).length;
