// FAQs and limits for the text and design tools (SEO phase E, docs/SEO_PLAN.md).
import type { ToolExtra } from "./types";

const LIVE = "Very long texts (hundreds of pages) can make the page slow, since everything runs in your browser.";
const UNICODE_STYLE = "Screen readers may read styled letters oddly, and search engines don't treat them as normal words.";
const BROWSERS = "The CSS works in current browsers; check older ones you still support.";
const APPS_CHANGE = "Platforms change their sizes and crops from time to time; check the app's current guidance for important posts.";
const SOCIAL_FAQ: [string, string] = ["Is my photo uploaded?", "No. The image is designed and saved in your browser, at the platform's full size."];

export const TEXT_DESIGN_EXTRAS: Record<string, ToolExtra> = {
  "case-converter": { limits: ["Title case follows common publishing rules; a style guide such as AP or Chicago may differ on a few small words.", LIVE] },
  uppercase: {
    faq: [["How do I change text to capitals without retyping?", "Paste it here and copy the result; numbers, punctuation and line breaks stay as they were."]],
    limits: ["Some letters change length in capitals, such as German ß becoming SS."],
  },
  lowercase: {
    faq: [["How do I undo Caps Lock typing?", "Paste the text here to get it in lower case, or use Sentence case to get capitals back at the start of each sentence."]],
    limits: ["Names and acronyms become lower case too; use Sentence case to keep sentence starts."],
  },
  "title-case": { faq: [["Which words stay lower case in a title?", "Short articles, conjunctions and prepositions such as a, an, the, and, but, of, in, on and to, unless they start or end the title."]] },
  "sentence-case": { faq: [["What is sentence case?", "Only the first letter of each sentence is a capital, plus I and acronyms, the way normal writing looks."]] },
  "word-counter": { limits: ["Words follow Unicode rules, so a hyphenated word like well-known counts as two; Word counts it as one.", LIVE] },
  "character-counter": { limits: ["Platforms such as X count some characters as two; use the social character counter for those.", LIVE] },
  "reading-time": {
    faq: [["How long does it take to read 1,000 words?", "About 4 minutes at an average 238 words a minute, and about 7 minutes to say aloud at 150."]],
    limits: ["Averages: technical text, a second language or a slow speaker take longer."],
  },
  "text-analyzer": { faq: [["What is a good Flesch reading ease score?", "60 to 70 reads easily for most adults. Under 30 is very hard, like academic papers; over 80 is very easy."]] },
  "sentence-counter": {
    faq: [["How long should a sentence be?", "An average of 15 to 20 words reads well. Sentences over 25 words are worth splitting."]],
    limits: ["Unusual abbreviations not in its list can occasionally end a sentence early; check the longest sentences it lists."],
  },
  "paragraph-counter": {
    faq: [["What counts as a paragraph?", "A block of text separated from the next by a blank line. Single line breaks stay within the same paragraph."]],
    limits: ["Text without blank lines, such as some copied web text, counts as one paragraph."],
  },
  "line-counter": {
    faq: [["Does it count blank lines?", "Yes, separately: you see lines with text, blank lines and the total."]],
    limits: ["Files up to 8 MB."],
  },
  "duplicate-word-finder": {
    faq: [["How do I find words I repeat too often?", "Paste your draft: words are ranked by how often you use them, with common words like the and and left out."]],
    limits: ["Some doubled words are correct, such as \"had had\" or \"that that\"; read each one before deleting."],
  },
  "repeated-phrase-finder": {
    faq: [["How long a phrase does it find?", "From 2 to 5 words. Longer phrases aren't listed again as their shorter parts."]],
    limits: ["Some repetition is intentional, like a slogan; decide case by case.", LIVE],
  },
  "fancy-text-generator": { faq: [["Is this a font?", "No. The letters are special Unicode characters, so they keep their style when pasted into Instagram, WhatsApp or anywhere that takes text."]] },
  "bold-text-generator": { faq: [["How do I write bold on Instagram or LinkedIn?", "Type your text here, copy a bold style and paste it into your post or bio. It stays bold because the letters themselves are bold characters."]] },
  "italic-text-generator": { faq: [["Can I use italic text in an Instagram bio?", "Yes. Copy an italic style here and paste it; it works in bios, captions and comments."]] },
  "cursive-text-generator": { faq: [["Will cursive text show on every phone?", "On almost all current phones, yes. Very old devices may show boxes for some letters."]] },
  "strikethrough-text": { faq: [["How do I cross out text on WhatsApp?", "WhatsApp has its own: put ~ before and after the text. Use this for apps without formatting, such as Instagram or LinkedIn."]] },
  "upside-down-text": {
    faq: [["Can I paste upside-down text into any app?", "Yes. The flipped letters are Unicode characters, so they work wherever text does."]],
    limits: [UNICODE_STYLE],
  },
  "small-caps-text": { faq: [["Where can I use small caps text?", "In bios, names and headings on social apps that don't offer formatting."]] },
  "bubble-text": {
    faq: [["Do bubble letters work in usernames?", "Many apps allow them in display names but not in usernames, which usually only accept plain letters and numbers."]],
    limits: [UNICODE_STYLE],
  },
  "fancy-to-plain-text": {
    faq: [["Why can't I search for fancy text?", "Styled letters are different characters from normal ones. Converting them back makes the text searchable and readable by screen readers."]],
    limits: ["Rare styles from other sites may not have a mapping and are left as they are."],
  },
  "text-cleaner": {
    faq: [["How do I fix line breaks in text copied from a PDF?", "Turn on joining broken lines: lines that break mid-sentence are joined, while real paragraph breaks are kept."]],
    limits: ["Line joining works by rule; check poems, lists and addresses, where short lines are intentional."],
  },
  "prompt-cleaner": { faq: [["What hidden characters does it remove?", "Zero-width spaces and joiners, byte-order marks, directional marks and unusual spaces, all listed before they're removed."]] },
  "remove-duplicate-lines": {
    faq: [["Does it keep the original order?", "Yes. The first copy of each line stays where it was; later copies are removed."]],
    limits: ["Lines must match exactly, apart from the case and spacing options; near-duplicates with typos stay."],
  },
  "sort-lines": {
    faq: [["Why does file10 come before file2?", "That's plain alphabetical order. Choose natural sort and numbers inside lines are compared as numbers."]],
    limits: [LIVE],
  },
  "reverse-lines": {
    faq: [["How do I reverse the order of a list?", "Paste it here: the last line becomes the first, and each line itself stays unchanged."]],
    limits: ["Reverses the order of lines, not the letters within them."],
  },
  "shuffle-lines": {
    faq: [["Is the shuffle fair for a draw?", "Yes. It uses the browser's cryptographic random generator and a Fisher–Yates shuffle, so every order is equally likely."]],
    limits: ["Each press gives a new order; save or copy the one you use as proof of the draw."],
  },
  "remove-empty-lines": {
    faq: [["Can I keep one blank line between paragraphs?", "Yes. Choose to collapse gaps to a single blank line instead of removing them all."]],
    limits: [LIVE],
  },
  "trim-whitespace": {
    faq: [["Why trim spaces at the ends of lines?", "Invisible trailing spaces make matching, imports and code reviews fail even when the text looks identical."]],
    limits: ["Spaces inside lines are left alone; use Remove extra spaces for those."],
  },
  "remove-extra-spaces": {
    faq: [["How do I remove double spaces?", "Paste the text: every run of spaces and tabs becomes one space, while line breaks stay."]],
    limits: ["Tables aligned with spaces lose their alignment."],
  },
  "find-replace": {
    faq: [["Can I use a regex with groups?", "Yes. Turn on regular expressions and use $1 or $<name> in the replacement, for example to swap first and last names."]],
    limits: ["Uses JavaScript's regex engine; other tools differ in a few features."],
  },
  "line-numbers": {
    faq: [["How do I remove line numbers from copied code?", "Switch to removing: list numbers at the start of each line are taken off, while numbers like years in the text stay."]],
    limits: [LIVE],
  },
  "strip-html-tags": {
    faq: [["How do I get plain text from HTML?", "Paste the HTML: tags are removed, paragraphs and headings become line breaks, and entities like &amp; are decoded."]],
    limits: ["Tables become plain lines of text; their columns aren't kept aligned."],
  },
  "smart-quotes": {
    faq: [["Why do curly quotes break my code?", "Code needs straight quotes (\" and '). Word processors and phones swap them for curly ones; convert them back here."]],
    limits: ["Quotes inside code samples in the same text are converted too; convert code separately."],
  },
  "extract-urls": {
    faq: [["Does it find links without http?", "Yes, links starting with www are found too. Bare domains like example.com are not, to avoid false matches."]],
    limits: ["Bare domains without http or www aren't picked up."],
  },
  "extract-emails": { faq: [["Does it remove duplicate emails?", "Yes. Addresses that differ only in capital letters are treated as the same and listed once."]] },
  "extract-phone-numbers": {
    faq: [["Which phone formats does it understand?", "Indian mobiles and landlines with or without +91 or 0, with spaces, dashes or brackets, plus international numbers with a + code."]],
    limits: ["Tuned for Indian formats; local numbers from other countries without a + code may be missed."],
  },
  "extract-numbers": {
    faq: [["Does it understand lakh formatting?", "Yes. 1,50,000 and 150,000 are both read as one hundred and fifty thousand."]],
    limits: ["Numbers written in words, such as \"five hundred\", aren't found."],
  },
  "extract-hashtags": {
    faq: [["Does it work with Hindi hashtags?", "Yes. Hashtags in Hindi and other scripts are found, while # in links is ignored."]],
    limits: [LIVE],
  },
  "extract-mentions": {
    faq: [["Does it pick up email addresses?", "No. The @ in an email address is skipped, so only real mentions are listed."]],
    limits: ["Mentions are found by pattern; display names with spaces aren't mentions and aren't listed."],
  },
  "markdown-link-extractor": {
    faq: [["How do I find broken links in a README?", "Paste it here to list every link with its line number; undefined reference-style links are flagged. Then check the URLs."]],
    limits: ["Lists links; it doesn't visit them to check whether they work."],
  },
  "text-redactor": { faq: [["Is it safe to paste sensitive text here?", "The text is checked in your browser and never uploaded. Still read the result before sharing it, as names need adding to the list."]] },
  "text-diff": {
    faq: [["How do I compare two versions of a document?", "Paste the old version on the left and the new on the right; added, removed and changed words are highlighted."]],
    limits: ["For Word or PDF files, copy the text out first; formatting changes aren't compared.", LIVE],
  },
  "markdown-diff": {
    faq: [["Can it ignore formatting changes?", "Yes. Words-only mode ignores heading marks, emphasis, list markers and link syntax, so only wording changes show."]],
    limits: [LIVE],
  },
  "lorem-ipsum": {
    faq: [["What does lorem ipsum mean?", "It's scrambled Latin from a text by Cicero, used since the 1500s as filler so readers look at the layout, not the words."]],
    limits: ["Replace placeholder text before publishing; search engines treat it as low-quality content."],
  },
  "aspect-ratio": { limits: ["Ratios are simplified exactly, so sizes like 1366 × 768 give an unfamiliar ratio (683:384) rather than 16:9."] },
  "resolution-calculator": { limits: ["Uses the advertised diagonal; real screens can differ slightly, and curved screens more."] },
  "dpi-calculator": { limits: ["Printers and print shops may need bleed or a margin; check their specifications."] },
  "px-to-rem": { limits: ["Assumes the root size you enter; users who change their browser's font size get different pixel sizes, which is the point of rem."] },
  "spacing-calculator": { limits: [BROWSERS] },
  "gradient-generator": { limits: ["Very smooth gradients can show banding in PNG exports; a little noise hides it."] },
  "css-playground": {
    faq: [["Is my CSS saved?", "Yes, in this browser, so it's there next time. It isn't uploaded, so it won't appear on another device."]],
    limits: ["External stylesheets, fonts and images from other sites are blocked in the preview."],
  },
  "og-image-maker": {
    faq: [["What size should an Open Graph image be?", "1200 × 630 pixels. WhatsApp, LinkedIn, X, Facebook and Slack all show it well."]],
    limits: ["Apps cache preview images; after changing one, use each app's debugger or wait for the cache to clear."],
  },
  "code-to-image": {
    faq: [["Is my code uploaded?", "No. The image is made in your browser, so private code stays on your device."]],
    limits: ["Images of code can't be searched or copied; also share the code as text when people need it."],
  },
  "color-tools": { limits: ["Colours look different on different screens; check important brand colours on the devices people use."] },
  "contrast-checker": { limits: ["WCAG ratios don't account for font weight beyond the large-text rule; thin fonts can still be hard to read."] },
  "wcag-contrast-matrix": {
    faq: [["How do I check a whole colour palette for accessibility?", "Add up to 16 colours: every text and background pair is shown with its contrast ratio and WCAG grade."]],
    limits: ["Up to 16 colours at a time."],
  },
  "tailwind-color-shades": { limits: ["Very light or very dark brand colours leave less room for shades on one side of the scale."] },
  "palette-generator": {
    faq: [["Which colour harmony should I use?", "Analogous for calm designs, complementary for strong contrast, and triadic for lively, balanced palettes."]],
    limits: ["Harmonies come from the colour wheel; check text contrast before using them for text."],
  },
  "css-shadow": {
    faq: [["Why use several shadow layers?", "Real shadows are soft and spread out. Stacking a few shadows with growing blur looks far more natural than one big blur."]],
    limits: ["Many large shadows can slow scrolling on low-end phones."],
  },
  "text-shadow-generator": {
    faq: [["How do I make a neon text effect?", "Choose the neon style, pick a bright colour on a dark background, and copy the CSS."]],
    limits: ["Heavy shadows reduce readability; keep them for large headings."],
  },
  "border-radius": {
    faq: [["How do I round just one corner?", "Unlink the corners and set only the one you want; the shortest CSS is written for you."]],
    limits: [BROWSERS],
  },
  "glassmorphism-generator": { faq: [["Does the glass effect work in Safari?", "Yes. The CSS includes the -webkit-backdrop-filter prefix Safari needs."]] },
  "neumorphism-generator": { faq: [["What colour background does neumorphism need?", "A soft mid-tone, not pure white or black, so both the light and the dark shadow are visible."]] },
  "neo-brutalism-generator": {
    faq: [["What is neo-brutalism in web design?", "A bold style with thick black outlines, flat bright colours and hard shadows with no blur."]],
    limits: [BROWSERS],
  },
  "css-button-generator": {
    faq: [["Why include a focus style?", "Keyboard users need to see which button is selected. The CSS adds a visible focus ring without showing it on every mouse click."]],
    limits: ["Buttons are styled with CSS only; behaviour such as loading states needs your own code."],
  },
  "css-blob-generator": {
    faq: [["How do I make a blob shape in CSS?", "With one border-radius rule using eight values. Adjust the shape here and copy it; no SVG is needed."]],
    limits: ["Blob shapes are limited to what border-radius can draw; for complex shapes use SVG."],
  },
  "css-noise-generator": {
    faq: [["How does CSS noise work without an image?", "An SVG noise filter is written into the CSS as a data URL, so the grain is drawn by the browser."]],
    limits: ["Very large areas of noise can be slow to draw on low-end phones."],
  },
  "css-grid-builder": {
    faq: [["auto-fit or auto-fill?", "auto-fit stretches the columns to fill the row when there are few items; auto-fill keeps empty column slots."]],
    limits: [BROWSERS],
  },
  "clamp-generator": {
    faq: [["What does clamp() do?", "clamp(min, preferred, max) lets a size grow with the screen but never below the minimum or above the maximum."]],
    limits: [BROWSERS],
  },
  "responsive-font-calculator": {
    faq: [["Why use rem in clamp()?", "So text still grows when someone zooms or sets a larger default font size; px-only fluid text can fail WCAG 1.4.4."]],
    limits: [BROWSERS],
  },
  "type-scale": {
    faq: [["Which type scale ratio should I choose?", "1.2 (minor third) or 1.25 (major third) for interfaces and long text; 1.333 or more for marketing pages with big headlines."]],
    limits: ["Large ratios make headings huge on phones; use the fluid option to scale them down."],
  },
  "viewport-calculator": {
    faq: [["Why does 100vh cut off on phones?", "Mobile browser bars change the viewport height. Use svh, dvh or lvh, explained on the page, to choose how it behaves."]],
    limits: ["Device sizes are common examples; real viewports vary with browser bars and zoom."],
  },
  "grid-calculator": {
    faq: [["What is an 8-point grid?", "Making every size and space a multiple of 8 px, so layouts stay consistent and scale cleanly on all screens."]],
    limits: ["Snapping changes sizes slightly; check text and icons still fit."],
  },
  "golden-ratio": {
    faq: [["How do I use the golden ratio in a layout?", "Split the width into 61.8% and 38.2%, for example a main column and a sidebar, or size headings by multiplying by 1.618."]],
    limits: ["A guide, not a rule; many good layouts use simpler splits like 2:1 or thirds."],
  },
  "social-image-maker": { faq: [SOCIAL_FAQ], limits: [APPS_CHANGE] },
  "social-image-resizer": {
    faq: [["How do I fit a photo without cropping?", "Choose the blurred-fill option: the whole photo stays in frame on a blurred copy of itself, like stories do."]],
    limits: [APPS_CHANGE],
  },
  "instagram-post-image": {
    faq: [["What size is an Instagram post?", "1080 × 1350 (4:5 portrait) shows largest in the feed; 1080 × 1080 is square. The profile grid crops to 3:4, which is marked."]],
    limits: [APPS_CHANGE],
  },
  "instagram-story-image": {
    faq: [["What size is an Instagram story?", "1080 × 1920 pixels (9:16). Keep text out of the top 250 and bottom 340 pixels, which the app covers."]],
    limits: [APPS_CHANGE],
  },
  "x-post-image": {
    faq: [["What image size works best on X?", "A 16:9 image such as 1600 × 900 shows in full in the feed. With two images, each is cropped; the crop is marked."]],
    limits: [APPS_CHANGE],
  },
  "x-header-image": {
    faq: [["What size is an X header?", "1500 × 500 pixels. The profile photo covers part of the lower left, which is marked."]],
    limits: [APPS_CHANGE],
  },
  "linkedin-post-image": { faq: [SOCIAL_FAQ], limits: [APPS_CHANGE] },
  "linkedin-banner-image": {
    faq: [["What size is a LinkedIn banner?", "1584 × 396 pixels for a personal profile. The profile photo covers part of the left side on most screens."]],
    limits: [APPS_CHANGE],
  },
  "youtube-thumbnail-image": { limits: [APPS_CHANGE] },
  "youtube-banner-image": {
    faq: [["What size is a YouTube banner?", "2560 × 1440 pixels, with text and logos inside the central 1546 × 423 area that every device shows."]],
    limits: [APPS_CHANGE],
  },
  "profile-picture-maker": {
    faq: [["What size should a profile picture be?", "Square, at least 400 × 400 pixels. Apps crop it to a circle themselves; the transparent PNG fits either way."]],
    limits: ["Some apps don't keep transparency and show a white or black background instead."],
  },
  "social-character-counter": {
    faq: [["How many characters can a post have?", "X allows 280 for standard accounts, Threads and Mastodon 500, Bluesky 300 and LinkedIn 3,000. All are counted as you type."]],
    limits: [APPS_CHANGE],
  },
  "caption-formatter": {
    faq: [["Why does Instagram remove my line breaks?", "It strips empty lines. The formatter fills them with an invisible blank character, so the spacing stays."]],
    limits: ["The invisible blank shows as a space in some screen readers and search results."],
  },
  "line-break-formatter": {
    faq: [["How do I add line breaks in an Instagram bio or caption?", "Write with blank lines here and copy the result: each empty line holds an invisible character that the app keeps."]],
    limits: ["The invisible blank shows as a space in some screen readers and search results."],
  },
  "hashtag-formatter": {
    faq: [["Why write hashtags in CamelCase?", "#SmallBusinessIndia is easier to read than #smallbusinessindia, and screen readers say each word."]],
    limits: ["Hashtags are formatted, not researched; it doesn't know which tags are popular."],
  },
  "thread-splitter": {
    faq: [["How do I turn a long post into a thread?", "Paste the text and choose the platform; it's split at paragraphs and sentences, with numbers like 1/5 added to each post."]],
    limits: [APPS_CHANGE],
  },
  "svg-tools": {
    faq: [["How do I convert SVG to PNG?", "Open the SVG, choose the background and size, and export a PNG."]],
    limits: ["Fonts the SVG loads from the internet aren't used in the preview or PNG."],
  },
  "svg-inspector": {
    faq: [["Can an SVG file be dangerous?", "Yes. SVGs can contain scripts and links. The inspector reads the file as text, so nothing runs, and flags anything unsafe."]],
    limits: ["Flags known risks; for untrusted SVGs on your site, also sanitise them on the server."],
  },
  "svg-optimizer": {
    faq: [["How much smaller do SVGs get?", "Files from design apps often shrink by 30 to 70%, since editor data and extra precision are removed."]],
    limits: ["Check the result side by side: heavy rounding can shift fine details."],
  },
  "font-inspector": { faq: [["Can I see a font's licence?", "Yes. The licence and copyright text stored in the font file are shown, along with its version."]] },
  "font-pairing": { faq: [["How do I choose two fonts that go together?", "Pair a distinctive heading font with a plain, readable body font, and keep to two families. The curated pairs are a good start."]] },
  "resume-bullet-scorer": { limits: ["Checks style, not truth or relevance; tailor each bullet to the job yourself."] },
  "cover-letter-word-audit": { faq: [["How do I make my cover letter less generic?", "Cut stock phrases, talk more about the employer (\"you\") than yourself, and give one specific example with a result."]] },
};
