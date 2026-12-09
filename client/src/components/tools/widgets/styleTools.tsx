"use client";

/** Unicode text styles (lib/tools/engines/unicodeStyle.ts). */
import { STYLES, styledCount, stylize, toPlain, type StyleId } from "@/lib/tools/engines/unicodeStyle";
import { Select } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { CopyButton } from "../shells/parts";
import { plural, preset, textWidget } from "./kit";

const NOTE = "Styled letters are separate Unicode characters: screen readers may spell them out or skip them, and search won't find them. Keep names, links and key facts in plain text.";
const label = (id: StyleId) => STYLES.find((s) => s.id === id)!.label;

/** Every style at once, each with its own Copy button. */
const fancy: TextToolSpec<object> = {
  defaults: {},
  sample: "Fusion Office 2026",
  mono: false,
  report: true,
  outputLabel: "Styles",
  placeholder: "Type your text: a name, a bio line, a post heading.",
  outputFilename: () => "fancy-text.txt",
  transform: (input) => {
    const rows = STYLES.map((s) => ({ ...s, value: stylize(input, s.id) }));
    return {
      output: rows.map((r) => `${r.label}: ${r.value}`).join("\n"),
      stats: [`${STYLES.length} styles`],
      view: (
        <div>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <span className="w-[120px] shrink-0 text-[12px] text-fg-subtle">{r.label}</span>
                <span className="min-w-0 flex-1 break-words text-[16px] text-fg">{r.value}</span>
                <CopyButton text={r.value} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-fg-subtle">{NOTE}</p>
        </div>
      ),
    };
  },
};

/** One style, with its close relatives to pick from. */
function single(choices: StyleId[], sample: string): TextToolSpec<{ style: StyleId }> {
  return {
    defaults: { style: choices[0] },
    sample,
    mono: false,
    placeholder: "Type or paste your text.",
    outputFilename: () => "styled-text.txt",
    Options:
      choices.length > 1
        ? ({ options: o, set }) => <Select<StyleId> label="Style" value={o.style} onChange={(style) => set({ style })} options={choices.map((c) => ({ value: c, label: label(c) }))} />
        : undefined,
    transform: (input, o) => ({ output: stylize(input, o.style), stats: [`Works in Instagram, X, WhatsApp and most apps`, "Screen readers may not read it"] }),
  };
}

const plain: TextToolSpec<object> = {
  defaults: {},
  sample: "𝐁𝐨𝐥𝐝 𝘪𝘵𝘢𝘭𝘪𝘤 𝓈𝒸𝓇𝒾𝓅𝓉 Ⓒⓘⓡⓒⓛⓔⓓ ꜱᴍᴀʟʟ ᴄᴀᴘꜱ Ｗｉｄｅ s̶t̶r̶u̶c̶k̶",
  mono: false,
  outputLabel: "Plain text",
  placeholder: "Paste text with fancy Unicode letters.",
  outputFilename: () => "plain-text.txt",
  transform: (input) => {
    const count = styledCount(input);
    return { output: toPlain(input), stats: [count ? `${plural(count, "styled character")} converted` : "No styled letters found"] };
  },
};

export default textWidget({
  "fancy-text-generator": preset(fancy),
  "bold-text-generator": preset(single(["sansBold", "bold", "boldItalic", "sansBoldItalic", "boldScript", "boldFraktur"], "Big news: we're hiring!")),
  "italic-text-generator": preset(single(["sansItalic", "italic", "boldItalic", "sansBoldItalic"], "a little emphasis goes a long way")),
  "cursive-text-generator": preset(single(["script", "boldScript"], "Happy Birthday Asha")),
  "strikethrough-text": preset(single(["strikethrough", "slash", "underline", "doubleUnderline", "overline"], "was ₹999, now ₹499")),
  "upside-down-text": preset(single(["upsideDown", "mirrored"], "Hello, world!")),
  "small-caps-text": preset(single(["smallCaps", "superscript"], "Fusion Office")),
  "bubble-text": preset(single(["circled", "circledNegative", "squared", "squaredNegative", "parenthesized"], "Hello 2026")),
  "fancy-to-plain-text": preset(plain),
});
