/**
 * Rule-based checks for résumé bullets and cover letters. No AI: each rule
 * is a pattern a recruiter would spot, and every point lost says why.
 */

const STRONG_VERBS = new Set(
  `accelerated achieved acquired adapted administered advised analysed analyzed architected arranged assembled assessed audited authored automated
  balanced boosted briefed budgeted built calculated campaigned captured catalogued chaired championed clarified closed coached collaborated
  compiled completed composed computed conceived conducted configured consolidated constructed consulted converted coordinated corrected
  created cultivated cut debugged decreased defined delivered demonstrated deployed designed detected developed devised diagnosed directed
  discovered doubled drafted drove earned edited educated eliminated enabled engineered enhanced established evaluated exceeded executed
  expanded expedited facilitated finalised finalized forecast forecasted formed formulated founded generated grew guided halved handled
  headed hired identified implemented improved increased influenced initiated innovated inspected installed instituted instructed integrated
  interviewed introduced invented investigated launched led lowered maintained managed mapped marketed maximised maximized measured mentored
  merged migrated minimised minimized modelled modeled modernised modernized monitored motivated negotiated onboarded opened operated
  optimised optimized orchestrated organised organized originated outperformed overhauled oversaw partnered personalised piloted pioneered
  planned prepared presented prioritised prioritized produced programmed promoted proposed prototyped published purchased raised ran
  rebuilt recruited redesigned reduced refactored refined reorganised reorganized repaired replaced reported researched resolved
  restructured revamped reviewed revised saved scaled scheduled secured selected served shipped simplified sold solved spearheaded
  standardised standardized started streamlined strengthened structured supervised surpassed taught tested tracked trained transformed
  translated tripled troubleshot unified upgraded validated won wrote`.split(/\s+/),
);

const WEAK_OPENERS: [RegExp, string][] = [
  [/^(was |were )?responsible for\b/i, "“Responsible for” describes a duty, not a result. Start with what you did."],
  [/^(helped|assisted)( with| in| to)?\b/i, "“Helped” hides your part. Say what you did yourself."],
  [/^worked (on|with|in)\b/i, "“Worked on” is vague. Name the action: built, led, fixed, shipped…"],
  [/^(duties|tasks) (included|include)\b/i, "Lists of duties read like a job description. Show outcomes instead."],
  [/^(involved in|participated in|part of)\b/i, "“Involved in” doesn't say what you did. Pick a specific verb."],
  [/^(handled|dealt with|took care of)\b/i, "“Handled” is weak. Say how and what changed."],
];

const FILLER = /\b(very|really|various|several|many|a lot of|lots of|successfully|effectively|efficiently|basically|actually|just|etc\.?)\b/gi;
const BUZZ = /\b(synergy|synergies|go-getter|team player|hard[- ]working|results[- ]driven|detail[- ]oriented|self[- ]starter|think outside the box|dynamic|passionate|rockstar|ninja|guru|leverage[ds]?|utili[sz]e[ds]?)\b/gi;
const PRONOUN = /\b(I|me|my|mine|we|our|us)\b/g;
const PASSIVE = /\b(was|were|been|being|is|are)\s+(\w+ed|built|made|done|given|led|run|written|taken|shown|sent)\b/i;
const METRIC = /(\d[\d,.]*\s?(%|percent|x|×|k|m|bn|cr|crore|lakh|lakhs|hours?|hrs?|days?|weeks?|months?|years?|users?|customers?|clients?|people|members?)|[$₹€£]\s?\d|\d+\s?(%|x))/i;
const NUMBER = /\d/;

export interface Check {
  ok: boolean;
  label: string;
  tip?: string;
  /** Points this check is worth. */
  weight: number;
}

export interface BulletScore {
  text: string;
  words: number;
  score: number;
  grade: "Strong" | "Good" | "Needs work" | "Weak";
  checks: Check[];
  verb: string;
}

export const gradeOf = (score: number): BulletScore["grade"] => (score >= 85 ? "Strong" : score >= 65 ? "Good" : score >= 45 ? "Needs work" : "Weak");

const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’.%-]*/gu) ?? [];

/** Strip list markers ("•", "-", "1.") from the start of a line. */
export const cleanBullet = (line: string) => line.replace(/^\s*([-*•●▪◦‣–—]|\d+[.)])\s*/, "").trim();

export function scoreBullet(raw: string): BulletScore {
  const text = cleanBullet(raw);
  const w = words(text);
  const first = (w[0] ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const weak = WEAK_OPENERS.find(([re]) => re.test(text));
  const filler = text.match(FILLER) ?? [];
  const buzz = text.match(BUZZ) ?? [];
  const pronouns = text.match(PRONOUN) ?? [];
  const startsStrong = STRONG_VERBS.has(first) || (/ed$/.test(first) && first.length > 4 && !weak);
  const checks: Check[] = [
    { weight: 25, ok: startsStrong && !weak, label: "Starts with an action verb", tip: weak ? weak[1] : `Start with a past-tense action verb such as Led, Built, Cut or Grew${first ? ` instead of “${w[0]}”` : ""}.` },
    { weight: 25, ok: METRIC.test(text), label: "Shows a measurable result", tip: NUMBER.test(text) ? "There's a number, but not a clear result. Add what changed: %, money, time, users." : "Add a number: how much, how many, how fast, how big." },
    { weight: 15, ok: w.length >= 8 && w.length <= 30, label: "8 to 30 words long", tip: w.length < 8 ? "Too short to show impact. Add the result or the scale." : "Too long to skim. Cut it to one idea and one result." },
    { weight: 10, ok: !PASSIVE.test(text), label: "Active voice", tip: "Passive voice (“was built”) hides who did it. Say “Built…”." },
    { weight: 10, ok: !pronouns.length, label: "No “I”, “my” or “we”", tip: "Résumé bullets drop the pronoun: “Led a team” not “I led a team”." },
    { weight: 10, ok: !filler.length && !buzz.length, label: "No filler or buzzwords", tip: `Cut ${[...new Set([...filler, ...buzz].map((s) => `“${s.toLowerCase()}”`))].slice(0, 4).join(", ")}: they add words, not meaning.` },
    { weight: 5, ok: !/[!?]$/.test(text) && text === text.trimEnd() && !/\s{2,}/.test(text), label: "Clean punctuation", tip: "Avoid exclamation marks, question marks and double spaces." },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  return { text, words: w.length, score, grade: gradeOf(score), checks, verb: w[0] ?? "" };
}

export function scoreBullets(input: string) {
  const bullets = input
    .split(/\r?\n/)
    .map(cleanBullet)
    .filter((l) => words(l).length >= 2);
  const scored = bullets.map(scoreBullet);
  const avg = scored.length ? Math.round(scored.reduce((s, b) => s + b.score, 0) / scored.length) : 0;
  // The same opening verb over and over reads as monotonous.
  const verbs = new Map<string, number>();
  for (const b of scored) verbs.set(b.verb.toLowerCase(), (verbs.get(b.verb.toLowerCase()) ?? 0) + 1);
  const repeated = [...verbs.entries()].filter(([v, c]) => v && c > 1).sort((a, b) => b[1] - a[1]);
  const quantified = scored.filter((b) => b.checks[1].ok).length;
  return { bullets: scored, average: avg, grade: gradeOf(avg), repeated, quantified };
}

// ── Cover letters ───────────────────────────────────────────────────────

const CLICHES: [RegExp, string][] = [
  [/to whom it may concern/i, "“To whom it may concern”: find the hiring manager's name, or use “Dear hiring team”."],
  [/i am writing to (apply|express)/i, "“I am writing to apply” wastes the first line. Open with why you fit."],
  [/i (believe|feel|think) (that )?i (am|would be)/i, "“I believe I would be” sounds unsure. State it."],
  [/perfect (fit|candidate)/i, "“Perfect fit”: show the fit with an example instead."],
  [/(dream job|dream company)/i, "“Dream job” is about you; say what you'll bring them."],
  [/(think outside the box|go-getter|team player|hard[- ]working|self[- ]starter|results[- ]driven|detail[- ]oriented)/i, "A cliché that every letter uses. Prove it with a story."],
  [/(passionate about)/i, "“Passionate about” is overused. Show the passion through something you did."],
  [/(thank you for (your )?(time and )?consideration)/i, "A stock sign-off. A short, specific closing line works better."],
  [/(look(ing)? forward to hearing from you)/i, "A stock ending. Suggest a next step instead."],
  [/(enclosed|attached) (please find|is) my (resume|résumé|cv)/i, "Old-fashioned. They can see the attachment."],
];
const HEDGES = /\b(maybe|perhaps|might|hopefully|i think|i feel|i believe|somewhat|fairly|quite|kind of|sort of|try to|trying to)\b/gi;

const syllables = (word: string) => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
};

export function auditCoverLetter(text: string) {
  const clean = text.replace(/\r/g, "").trim();
  const paragraphs = clean.split(/\n\s*\n/).filter((p) => p.trim());
  const sentences = clean.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => words(s).length > 0);
  const w = words(clean);
  const wordCount = w.length;
  const syl = w.reduce((s, x) => s + syllables(x), 0);
  const flesch = wordCount && sentences.length ? Math.round(206.835 - 1.015 * (wordCount / sentences.length) - 84.6 * (syl / wordCount)) : 0;
  const iStarts = sentences.filter((s) => /^I\b/.test(s)).length;
  const youWords = (clean.match(/\b(you|your|yours)\b/gi) ?? []).length;
  const iWords = (clean.match(/\b(I|me|my|mine)\b/g) ?? []).length;
  const long = sentences.filter((s) => words(s).length > 30);
  const cliches = CLICHES.filter(([re]) => re.test(clean)).map(([, tip]) => tip);
  const hedges = [...new Set((clean.match(HEDGES) ?? []).map((h) => h.toLowerCase().replace(/^i\b/, "I")))];
  const numbers = (clean.match(/\d[\d,.]*\s?%?/g) ?? []).length;
  // Repeated content words (4+ letters, not common words).
  const STOP = new Set("that this with have from your will been were they their them what when which would there about into also than then more most some such only other could should these those very just like make made work team role company position".split(" "));
  const freq = new Map<string, number>();
  for (const x of w) {
    const k = x.toLowerCase();
    if (k.length >= 4 && !STOP.has(k)) freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const repeated = [...freq.entries()].filter(([, c]) => c >= 4).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const checks: Check[] = [
    { weight: 20, ok: wordCount >= 250 && wordCount <= 450, label: "250 to 450 words", tip: wordCount < 250 ? "Short letters can seem low effort. Add one specific example of your impact." : "Most hiring managers skim. Cut to the three strongest points." },
    { weight: 10, ok: paragraphs.length >= 3 && paragraphs.length <= 6, label: "3 to 6 paragraphs", tip: paragraphs.length < 3 ? "Break it up: opening, one or two proof paragraphs, closing." : "Too many paragraphs. Merge related points." },
    { weight: 15, ok: !cliches.length, label: "No stock phrases", tip: cliches[0] },
    { weight: 15, ok: sentences.length > 0 && iStarts / sentences.length <= 0.3, label: "Not too many sentences start with “I”", tip: `${iStarts} of ${sentences.length} sentences start with “I”. Lead with the employer or the result.` },
    { weight: 10, ok: youWords >= Math.max(2, iWords / 4), label: "Talks about them, not only you", tip: `“I/me/my” ${iWords}×, “you/your” ${youWords}×. Mention the company's goals and how you'd help.` },
    { weight: 10, ok: numbers > 0, label: "Includes a concrete number", tip: "One number (team size, % growth, money saved) makes a claim believable." },
    { weight: 10, ok: hedges.length === 0, label: "Confident wording", tip: `Drop hedges: ${hedges.slice(0, 5).map((h) => `“${h}”`).join(", ")}.` },
    { weight: 10, ok: long.length === 0, label: "No sentences over 30 words", tip: `${long.length} long sentence${long.length === 1 ? "" : "s"}. Split them so they're easy to read.` },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  return {
    score,
    grade: gradeOf(score),
    checks,
    words: wordCount,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    avgSentence: sentences.length ? Math.round((wordCount / sentences.length) * 10) / 10 : 0,
    flesch,
    readingMinutes: Math.max(1, Math.round(wordCount / 230)),
    iWords,
    youWords,
    hedges,
    cliches,
    repeated,
    long,
  };
}

export function readingEase(score: number): string {
  if (score >= 70) return "Easy";
  if (score >= 50) return "Fairly easy to standard";
  if (score >= 30) return "Hard";
  return "Very hard";
}
