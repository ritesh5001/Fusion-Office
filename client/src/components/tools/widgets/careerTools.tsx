"use client";

/** Résumé bullet scorer and cover-letter audit. Text is checked on the device. */
import { Check as CheckIcon, X } from "lucide-react";
import { auditCoverLetter, readingEase, scoreBullets, type Check } from "@/lib/tools/engines/career";
import { preset, StatGrid, textWidget } from "./kit";
import { cn } from "@/lib/cn";

const n = (v: number) => v.toLocaleString("en-IN");
const tone = (score: number) => (score >= 85 ? "text-emerald-300" : score >= 65 ? "text-sky-300" : score >= 45 ? "text-amber-300" : "text-rose-300");

function Checks({ checks }: { checks: Check[] }) {
  return (
    <ul className="space-y-1.5">
      {checks.map((c) => (
        <li key={c.label} className="flex gap-2 text-[13px] leading-snug">
          {c.ok ? <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-label="Passed" /> : <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-label="Missed" />}
          <span>
            <span className={c.ok ? "text-fg-muted" : "text-fg"}>{c.label}</span>
            {!c.ok && c.tip && <span className="block text-fg-muted">{c.tip}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const BULLETS = `• Responsible for managing the company's social media accounts
• Led a team of 6 engineers to rebuild the checkout, cutting page load time by 48% and lifting conversion 12%
• I helped with various projects as needed
• Grew monthly active users from 40k to 210k in 14 months by launching referrals and onboarding emails
• Was tasked with improving customer support processes`;

const LETTER = `Dear Hiring Manager,

I am writing to apply for the Product Designer role at Brightpath. I believe I would be a perfect fit for your team because I am passionate about design.

At Northwind, I redesigned the onboarding flow used by 80,000 new customers a month. Sign-up completion rose from 54% to 71% and support tickets about setup fell by a third. I worked closely with engineers and the research team to test every change with real users before launch.

Your recent move into small-business banking caught my attention. Many of your new customers will be setting up finances for the first time, and I'd love to help make that first week feel simple and calm.

Thank you for your time and consideration. I look forward to hearing from you.

Priya Sharma`;

const bulletScorer = preset<Record<string, never>>({
  defaults: {},
  sample: BULLETS,
  inputLabel: "Résumé bullets, one per line",
  placeholder: "Paste the bullet points from one job, one per line…",
  outputFilename: () => "bullet-scores.txt",
  report: true,
  transform: (input) => {
    const r = scoreBullets(input);
    if (!r.bullets.length) return { output: "", stats: [] };
    const output = r.bullets.map((b) => `${b.score}/100 ${b.grade}: ${b.text}${b.checks.filter((c) => !c.ok).map((c) => `\n  - ${c.tip ?? c.label}`).join("")}`).join("\n\n");
    return {
      output: `Average ${r.average}/100 (${r.grade})\n\n${output}`,
      stats: [`${n(r.bullets.length)} bullets`, `average ${r.average}`, `${n(r.quantified)} with numbers`],
      view: (
        <div className="space-y-4">
          <StatGrid
            items={[
              { label: "Average score", value: <span className={tone(r.average)}>{r.average}/100</span>, hint: r.grade, strong: true },
              { label: "Bullets", value: n(r.bullets.length) },
              { label: "With a number", value: `${n(r.quantified)} of ${n(r.bullets.length)}` },
              { label: "Strong", value: n(r.bullets.filter((b) => b.score >= 85).length) },
            ]}
          />
          {r.repeated.length > 0 && (
            <p className="rounded-lg bg-amber-400/[0.07] px-3 py-2 text-[13px] text-fg ring-1 ring-amber-400/30">
              Repeated opening verb{r.repeated.length === 1 ? "" : "s"}: {r.repeated.map(([v, c]) => `“${v}” ×${c}`).join(", ")}. Vary them so each bullet reads fresh.
            </p>
          )}
          <ol className="space-y-3">
            {r.bullets.map((b, i) => (
              <li key={i} className="rounded-xl bg-sunken p-3 ring-1 ring-line">
                <div className="mb-2 flex items-start gap-3">
                  <span className={cn("shrink-0 text-[18px] font-semibold tabular-nums", tone(b.score))}>{b.score}</span>
                  <p className="text-[14px] leading-relaxed text-fg">{b.text}</p>
                </div>
                <Checks checks={b.checks} />
              </li>
            ))}
          </ol>
        </div>
      ),
    };
  },
});

const letterAudit = preset<Record<string, never>>({
  defaults: {},
  sample: LETTER,
  inputLabel: "Cover letter",
  placeholder: "Paste your cover letter…",
  outputFilename: () => "cover-letter-audit.txt",
  report: true,
  transform: (input) => {
    if (!input.trim()) return { output: "" };
    const a = auditCoverLetter(input);
    const output = [
      `Score ${a.score}/100 (${a.grade})`,
      `${a.words} words, ${a.paragraphs} paragraphs, ${a.sentences} sentences, reading ease ${a.flesch} (${readingEase(a.flesch)})`,
      "",
      ...a.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.label}${!c.ok && c.tip ? `: ${c.tip}` : ""}`),
      ...(a.cliches.length > 1 ? ["", "Stock phrases:", ...a.cliches.map((c) => `- ${c}`)] : []),
    ].join("\n");
    return {
      output,
      stats: [`${n(a.words)} words`, `score ${a.score}`],
      view: (
        <div className="space-y-4">
          <StatGrid
            items={[
              { label: "Score", value: <span className={tone(a.score)}>{a.score}/100</span>, hint: a.grade, strong: true },
              { label: "Words", value: n(a.words), hint: `${a.readingMinutes} min read` },
              { label: "Reading ease", value: n(a.flesch), hint: readingEase(a.flesch) },
              { label: "Average sentence", value: `${a.avgSentence} words` },
            ]}
          />
          <Checks checks={a.checks} />
          {a.cliches.length > 1 && (
            <div>
              <h3 className="mb-1.5 text-[13px] font-semibold text-fg">Stock phrases found</h3>
              <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                {a.cliches.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          {a.repeated.length > 0 && (
            <p className="text-[13px] text-fg-muted">
              Words you use a lot: {a.repeated.map(([w, c]) => `${w} ×${c}`).join(", ")}.
            </p>
          )}
          {a.long.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-[13px] font-semibold text-fg">Long sentences to split</h3>
              <ul className="space-y-1.5 text-[13px] text-fg-muted">
                {a.long.slice(0, 5).map((s) => (
                  <li key={s} className="rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-[12.5px] text-fg-subtle">
            “I / me / my” {a.iWords}× · “you / your” {a.youWords}×{a.hedges.length ? ` · hedges: ${a.hedges.join(", ")}` : ""}
          </p>
        </div>
      ),
    };
  },
});

export default textWidget({
  "resume-bullet-scorer": bulletScorer,
  "cover-letter-word-audit": letterAudit,
});
