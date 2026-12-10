"use client";

/**
 * Text for social posts (lib/tools/engines/social.ts): per-platform character
 * counts, captions that keep their line breaks, hashtags and thread splitting.
 */
import { BLANK, PLATFORMS, countFor, formatCaption, formatHashtags, formatLineBreaks, smsSegments, splitThread, type Numbering, type TagCase } from "@/lib/tools/engines/social";
import { cn } from "@/lib/cn";
import { Segmented, Select } from "../controls";
import { CopyButton } from "../shells/parts";
import { Check, n, plural, preset, textWidget } from "./kit";

const POST = `Big news: our app now works offline! 🎉

Everything you open stays on your phone, even on a flight.

- No sign-up
- No uploads
- Free forever



Try it today and tell us what you think. #productlaunch #Offline #privacy #offline`;

// ── Character counter ───────────────────────────────────────────────────────

function Bar({ used, limit }: { used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-sunken ring-1 ring-inset ring-line">
      <span className={cn("block h-full rounded-full", used > limit ? "bg-red-400" : pct > 90 ? "bg-amber-400" : "bg-emerald-400")} style={{ width: `${pct}%` }} />
    </span>
  );
}

const counter = preset<{ focus: string }>({
  defaults: { focus: "all" },
  sample: POST,
  mono: false,
  report: true,
  inputLabel: "Your post",
  outputLabel: "Limits",
  placeholder: "Type or paste a post, caption, title or description.",
  outputFilename: () => "character-count.txt",
  Options: ({ options: o, set }) => <Select label="Platform" value={o.focus} onChange={(focus) => set({ focus })} options={[{ value: "all", label: "All platforms" }, ...PLATFORMS.map((p) => ({ value: p.id, label: p.label }))]} />,
  transform: (input, o) => {
    const list = o.focus === "all" ? PLATFORMS : PLATFORMS.filter((p) => p.id === o.focus);
    const rows = list.map((p) => ({ p, used: countFor(input, p.mode) }));
    const sms = smsSegments(input);
    const output = rows.map(({ p, used }) => `${p.label}: ${used} / ${p.limit}${used > p.limit ? ` (${used - p.limit} over)` : ""}`).join("\n");
    const words = input.trim() ? input.trim().split(/\s+/).length : 0;
    return {
      output,
      stats: [plural(Array.from(input).length, "character"), plural(words, "word"), plural(input ? input.split("\n").length : 0, "line"), `SMS: ${plural(sms.segments, "part")} (${sms.encoding})`],
      view: (
        <ul className="divide-y divide-line">
          {rows.map(({ p, used }) => {
            const over = used - p.limit;
            const cut = p.preview && Array.from(input).length > p.preview ? Array.from(input).slice(0, p.preview).join("") : null;
            return (
              <li key={p.id} className="space-y-1.5 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-medium text-fg">{p.label}</span>
                  <span className={cn("text-[13.5px] tabular-nums", over > 0 ? "font-semibold text-red-300" : "text-fg-muted")}>
                    {n(used)} / {n(p.limit)} {over > 0 ? `· ${n(over)} over` : `· ${n(-over)} left`}
                  </span>
                </div>
                <Bar used={used} limit={p.limit} />
                {p.note && <p className="text-[12px] leading-snug text-fg-subtle">{p.note}</p>}
                {cut && (
                  <p className="rounded-md bg-sunken px-2.5 py-1.5 text-[12.5px] leading-snug text-fg-muted ring-1 ring-line">
                    Shown before “more”: <span className="text-fg">{cut.replace(/\n/g, " ↵ ")}</span>…
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ),
    };
  },
});

// ── Line breaks ─────────────────────────────────────────────────────────────

interface LbOpts {
  keepBlank: boolean;
  collapse: boolean;
  trimLines: boolean;
}

const lineBreaks = preset<LbOpts>({
  defaults: { keepBlank: true, collapse: true, trimLines: true },
  sample: POST,
  mono: false,
  inputLabel: "Your post",
  outputLabel: "Ready to paste",
  placeholder: "Paste a post with blank lines between paragraphs.",
  outputFilename: () => "post.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Keep blank lines (invisible character)" checked={o.keepBlank} onChange={(keepBlank) => set({ keepBlank })} />
      <Check label="Only one blank line in a row" checked={o.collapse} onChange={(collapse) => set({ collapse })} />
      <Check label="Remove spaces at line ends" checked={o.trimLines} onChange={(trimLines) => set({ trimLines })} />
    </>
  ),
  transform: (input, o) => {
    const out = formatLineBreaks(input, o);
    const kept = out.split("\n").filter((l) => l === BLANK).length;
    return { output: out, stats: [o.keepBlank ? `${plural(kept, "blank line")} kept with an invisible character` : "Blank lines left as they are", plural(out ? out.split("\n").length : 0, "line")] };
  },
});

// ── Captions ────────────────────────────────────────────────────────────────

interface CapOpts extends LbOpts {
  hashtagsToEnd: boolean;
  separator: number;
  dedupe: boolean;
  maxTags: number;
  bullets: boolean;
}

const caption = preset<CapOpts>({
  defaults: { keepBlank: true, collapse: true, trimLines: true, hashtagsToEnd: true, separator: 0, dedupe: true, maxTags: 30, bullets: true },
  sample: POST,
  mono: false,
  inputLabel: "Caption",
  outputLabel: "Formatted caption",
  placeholder: "Paste a caption. Hashtags can be anywhere in it.",
  outputFilename: () => "caption.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Move hashtags to the end" checked={o.hashtagsToEnd} onChange={(hashtagsToEnd) => set({ hashtagsToEnd })} />
      <Check label="Remove repeated hashtags" checked={o.dedupe} onChange={(dedupe) => set({ dedupe })} />
      <Check label="Turn - and * lists into •" checked={o.bullets} onChange={(bullets) => set({ bullets })} />
      <Check label="Keep blank lines" checked={o.keepBlank} onChange={(keepBlank) => set({ keepBlank })} />
      <Segmented label="Dots before hashtags" value={o.separator} onChange={(separator) => set({ separator })} options={[{ value: 0, label: "None" }, { value: 3, label: "3 lines" }, { value: 5, label: "5 lines" }]} />
      <Segmented label="Hashtag limit" value={o.maxTags} onChange={(maxTags) => set({ maxTags })} options={[{ value: 30, label: "30 (Instagram)" }, { value: 5, label: "5" }, { value: 3, label: "3" }, { value: 0, label: "No limit" }]} />
    </>
  ),
  transform: (input, o) => {
    const r = formatCaption(input, o);
    const len = Array.from(r.output).length;
    return { output: r.output, stats: [plural(r.tags.length, "hashtag"), ...(r.dropped ? [`${r.dropped} over the limit removed`] : []), `${n(len)} / 2,200 characters`] };
  },
});

// ── Hashtags ────────────────────────────────────────────────────────────────

const hashtags = preset<{ style: TagCase; sep: "space" | "line" }>({
  defaults: { style: "camel", sep: "space" },
  sample: "summer sale, beach life\nfree shipping; Summer Sale\nmade in india, 2026",
  mono: false,
  inputLabel: "Words or phrases",
  outputLabel: "Hashtags",
  placeholder: "One phrase per line, or separated by commas.",
  outputFilename: () => "hashtags.txt",
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Case"
        value={o.style}
        onChange={(style) => set({ style })}
        options={[
          { value: "camel", label: "#CamelCase", hint: "Easier to read, better for screen readers" },
          { value: "lower", label: "#lowercase" },
          { value: "keep", label: "As typed" },
        ]}
      />
      <Segmented label="Separate with" value={o.sep} onChange={(sep) => set({ sep })} options={[{ value: "space", label: "Spaces" }, { value: "line", label: "New lines" }]} />
    </>
  ),
  transform: (input, o) => {
    const r = formatHashtags(input, o.style);
    return {
      output: r.tags.join(o.sep === "line" ? "\n" : " "),
      stats: [plural(r.tags.length, "hashtag"), ...(r.duplicates ? [`${plural(r.duplicates, "duplicate")} removed`] : []), ...(r.skipped.length ? [`Skipped (numbers only): ${r.skipped.join(", ")}`] : []), r.tags.length > 30 ? "Instagram allows 30" : r.tags.length > 5 ? "LinkedIn and X work best with 3–5" : "A good number for most platforms"],
    };
  },
});

// ── Threads ─────────────────────────────────────────────────────────────────

const THREAD_SAMPLE = `I spent a year building tools that run entirely in the browser. Here is what I learned about privacy, speed and trust.

First, people care more than you think. When we added "nothing is uploaded" to the page, the share of visitors who tried a tool went up noticeably. Saying it plainly matters.

Second, the browser is faster than a server for most file jobs. Sending a 40 MB PDF up and back takes longer than processing it on the laptop in front of you.

Third, you have to be careful with memory. Phones have far less of it, so big files need streaming and workers.

Finally, open the network tab and prove it. Anyone can check that no file leaves the device, and that is the best marketing there is.`;

const PLATFORM_LIMITS: { value: string; label: string; limit: number; mode: "x" | "chars" | "graphemes" | "mastodon" }[] = [
  { value: "x", label: "X (280)", limit: 280, mode: "x" },
  { value: "threads", label: "Threads (500)", limit: 500, mode: "chars" },
  { value: "bluesky", label: "Bluesky (300)", limit: 300, mode: "graphemes" },
  { value: "mastodon", label: "Mastodon (500)", limit: 500, mode: "mastodon" },
  { value: "linkedin", label: "LinkedIn comment (1,250)", limit: 1250, mode: "chars" },
];

const thread = preset<{ platform: string; numbering: Numbering }>({
  defaults: { platform: "x", numbering: "slash-end" },
  sample: THREAD_SAMPLE,
  mono: false,
  inputLabel: "Long text",
  outputLabel: "Posts",
  placeholder: "Paste a long post, article or notes to split into a thread.",
  outputFilename: () => "thread.txt",
  Options: ({ options: o, set }) => (
    <>
      <Select label="Platform" value={o.platform} onChange={(platform) => set({ platform })} options={PLATFORM_LIMITS.map((p) => ({ value: p.value, label: p.label }))} />
      <Select
        label="Numbering"
        value={o.numbering}
        onChange={(numbering) => set({ numbering })}
        options={[
          { value: "slash-end", label: "At the end: … 1/5" },
          { value: "slash-start", label: "At the start: 1/5 …" },
          { value: "thread-emoji", label: "🧵 on the first, then 2/5" },
          { value: "none", label: "No numbers" },
        ]}
      />
    </>
  ),
  transform: (input, o) => {
    const p = PLATFORM_LIMITS.find((x) => x.value === o.platform) ?? PLATFORM_LIMITS[0];
    const posts = splitThread(input, p.limit, p.mode, o.numbering);
    return {
      output: posts.join("\n\n---\n\n"),
      stats: [plural(posts.length, "post"), `Limit ${n(p.limit)} each, numbering included`],
      view: (
        <ol className="space-y-2.5">
          {posts.map((post, i) => (
            <li key={i} className="rounded-lg bg-sunken p-3 ring-1 ring-line">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-fg-muted">
                  Post {i + 1} · {countFor(post, p.mode)} / {p.limit}
                </span>
                <CopyButton text={post} />
              </div>
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-fg">{post}</p>
            </li>
          ))}
        </ol>
      ),
    };
  },
});

export default textWidget({
  "social-character-counter": counter,
  "line-break-formatter": lineBreaks,
  "caption-formatter": caption,
  "hashtag-formatter": hashtags,
  "thread-splitter": thread,
});
