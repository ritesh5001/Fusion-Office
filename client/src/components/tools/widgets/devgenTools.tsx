"use client";

/** Developer generators (lib/tools/engines/devgen.ts): .gitignore, commits, branch names, semver, chmod, .env, robots.txt, JSON-LD. */
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import * as G from "@/lib/tools/engines/devgen";
import type { ToolDef } from "@/lib/tools/registry";
import { Label, NumberField, Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { BuilderShell } from "../shells/BuilderShell";
import { CalcShell, PresetChips } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, KeyValues, Panel, ResultCard } from "../shells/parts";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, ReportHeading, plural } from "./kit";
import { cn } from "@/lib/cn";

// ── .gitignore ───────────────────────────────────────────────────────────

function Gitignore() {
  const [ids, setIds] = useState<string[]>(["node", "next", "macos", "windows", "vscode", "secrets"]);
  const [extra, setExtra] = useState("");
  const [q, setQ] = useState("");
  const groups = [...new Set(G.GITIGNORE.map((t) => t.group))];
  const shown = G.GITIGNORE.filter((t) => !q.trim() || t.label.toLowerCase().includes(q.trim().toLowerCase()));
  const text = G.buildGitignore(ids, extra);
  return (
    <BuilderShell
      title="Templates"
      controls={
        <>
          <TextInput label="Find a template" value={q} onChange={setQ} placeholder="python, django, unity…" />
          {groups.map((g) => {
            const items = shown.filter((t) => t.group === g);
            if (!items.length) return null;
            return (
              <div key={g} className="space-y-1.5">
                <Label>{g === "OS" ? "Operating systems" : `${g}s`}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((t) => {
                    const on = ids.includes(t.id);
                    return (
                      <button key={t.id} type="button" aria-pressed={on} onClick={() => setIds(on ? ids.filter((x) => x !== t.id) : [...ids, t.id])} className={cn("rounded-full px-3 py-1 text-[12.5px] ring-1 ring-inset", on ? "bg-fg text-app ring-fg" : "text-fg-muted ring-line-strong hover:bg-raised hover:text-fg")}>
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <TextArea label="Your own rules" value={extra} onChange={setExtra} rows={4} placeholder={"/uploads\n*.local.json"} hint="One pattern per line" />
        </>
      }
      outputs={[{ label: ".gitignore", code: text, filename: ".gitignore" }]}
      warnings={!ids.length && !extra.trim() ? ["Pick at least one template."] : undefined}
      ok={`${plural(text.split("\n").filter((l) => l && !l.startsWith("#")).length, "rule")} from ${plural(ids.length, "template")}. Files already committed stay tracked: run git rm --cached on them.`}
    />
  );
}

// ── Conventional commits ─────────────────────────────────────────────────

function ConventionalCommit() {
  const [f, setF] = useState<G.CommitFields>({ type: "feat", scope: "", subject: "", body: "", breaking: false, breakingNote: "", issues: "", coAuthors: "", emoji: false });
  const set = (p: Partial<G.CommitFields>) => setF((x) => ({ ...x, ...p }));
  const { message, problems } = G.commitMessage(f);
  const firstLine = message.split("\n")[0];
  const cmd = `git commit ${message
    .split("\n\n")
    .map((p) => `-m ${JSON.stringify(p)}`)
    .join(" ")}`;
  return (
    <BuilderShell
      title="Commit"
      controls={
        <>
          <Select label="Type" value={f.type} onChange={(type) => set({ type })} options={G.COMMIT_TYPES.map((t) => ({ value: t.value, label: `${t.label}: ${t.hint}` }))} />
          <TextInput label="Scope (optional)" value={f.scope} onChange={(scope) => set({ scope })} placeholder="billing, api, ui" />
          <TextInput label="Summary" value={f.subject} onChange={(subject) => set({ subject })} placeholder="add GST invoice export" hint={`${firstLine.length}/72`} />
          <TextArea label="Details (optional)" value={f.body} onChange={(body) => set({ body })} rows={4} placeholder="Why the change was needed and what it does. Wrapped at 72 columns." />
          <Toggle label="Breaking change" checked={f.breaking} onChange={(breaking) => set({ breaking })} />
          {f.breaking && <TextInput label="What breaks" value={f.breakingNote} onChange={(breakingNote) => set({ breakingNote })} placeholder="The /v1/invoices endpoint is removed" />}
          <TextInput label="Closes issues" value={f.issues} onChange={(issues) => set({ issues })} placeholder="42, PROJ-142" />
          <TextArea label="Co-authors" value={f.coAuthors} onChange={(coAuthors) => set({ coAuthors })} rows={2} placeholder="Name <name@example.com>" />
          <Toggle label="Gitmoji" checked={f.emoji} onChange={(emoji) => set({ emoji })} />
        </>
      }
      outputs={[
        { label: "Message", code: message, filename: "COMMIT_EDITMSG" },
        { label: "git command", code: cmd, filename: "commit.sh", type: "text/x-sh" },
      ]}
      warnings={problems}
      ok="Follows Conventional Commits 1.0: tools like semantic-release and changelog generators can read it."
    />
  );
}

// ── Branch names ─────────────────────────────────────────────────────────

const branchSpec: TextToolSpec<G.BranchOptions> = {
  defaults: { prefix: "feature", ticket: "", separator: "-", maxLength: 60, lowercase: true, dropStopwords: true },
  sample: "Add GST number to the invoice PDF\nFix: login button doesn't work on Safari 17\nPROJ-218 Update the pricing page copy for Diwali",
  inputLabel: "Issue titles",
  outputLabel: "Branch names",
  mono: false,
  placeholder: "Paste an issue or ticket title, one per line.",
  outputFilename: () => "branches.txt",
  Options: ({ options: o, set }) => (
    <>
      <Select label="Prefix" value={o.prefix} onChange={(prefix) => set({ prefix })} options={G.BRANCH_PREFIXES.map((p) => ({ value: p, label: p ? `${p}/` : "None" }))} />
      <TextInput label="Ticket (optional)" value={o.ticket} onChange={(ticket) => set({ ticket })} placeholder="PROJ-142" />
      <Segmented<"-" | "_">
        label="Separator"
        value={o.separator}
        onChange={(separator) => set({ separator })}
        options={[
          { value: "-", label: "kebab-case" },
          { value: "_", label: "snake_case" },
        ]}
      />
      <NumberField label="Max length" value={o.maxLength} min={20} max={120} step={5} onChange={(v) => set({ maxLength: Math.max(20, Math.min(120, Math.round(v) || 60)) })} />
      <Check label="Lower case" checked={o.lowercase} onChange={(lowercase) => set({ lowercase })} />
      <Check label="Drop small words" checked={o.dropStopwords} onChange={(dropStopwords) => set({ dropStopwords })} />
    </>
  ),
  transform: (input, o) => {
    const lines = input.split("\n").map((l) => l.trim()).filter(Boolean);
    const names = lines.map((l) => {
      // A ticket key at the start of the title is used as the ticket.
      const m = !o.ticket && l.match(/^([A-Z][A-Z0-9]+-\d+)[\s:]+(.*)$/);
      return m ? G.branchName(m[2], { ...o, ticket: m[1] }) : G.branchName(l, o);
    });
    return { output: names.join("\n"), stats: [plural(names.length, "branch name")] };
  },
};

// ── Semver ───────────────────────────────────────────────────────────────

const BUMPS: { kind: G.Bump; label: string; hint: string }[] = [
  { kind: "major", label: "Major", hint: "Breaking changes" },
  { kind: "minor", label: "Minor", hint: "New features" },
  { kind: "patch", label: "Patch", hint: "Bug fixes" },
  { kind: "premajor", label: "Pre-major", hint: "Next major, pre-release" },
  { kind: "preminor", label: "Pre-minor", hint: "Next minor, pre-release" },
  { kind: "prepatch", label: "Pre-patch", hint: "Next patch, pre-release" },
  { kind: "prerelease", label: "Pre-release", hint: "Next pre-release number" },
  { kind: "release", label: "Release", hint: "Drop the pre-release tag" },
];

function SemverCalculator() {
  const [s, set, reset] = useHashState({ v: "1.4.2", pre: "beta" });
  let v: G.SemVer | null = null;
  let error = "";
  try {
    v = G.parseSemver(s.v);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="Current version" value={s.v} onChange={(x) => set({ v: x })} placeholder="1.4.2" />
          <TextInput label="Pre-release label" value={s.pre} onChange={(x) => set({ pre: x.replace(/[^0-9A-Za-z-]/g, "") })} placeholder="beta, rc, alpha" />
          <PresetChips label="Try" items={["0.9.3", "1.4.2", "2.0.0-rc.1", "3.1.0-beta.4+exp.sha.5114f85"].map((x) => ({ label: x, value: x }))} onPick={(x) => set({ v: x })} />
        </>
      }
      results={
        error || !v ? (
          <p className="text-[14px] text-fg-muted">{error}</p>
        ) : (
          <div className="space-y-2">
            {BUMPS.map((b) => {
              const next = G.formatSemver(G.bump(v!, b.kind, s.pre));
              return (
                <div key={b.kind} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-fg">{b.label}</p>
                    <p className="text-[12px] text-fg-subtle">{b.hint}</p>
                  </div>
                  <code className="font-mono text-[15px] font-semibold text-fg">{next}</code>
                  <CopyButton text={next} label="" />
                </div>
              );
            })}
          </div>
        )
      }
    >
      {v && (
        <Panel title="Good to know">
          <div className="space-y-1.5 text-[13px] leading-relaxed text-fg-muted">
            <p>Same rules as npm version: bumping a pre-release (2.0.0-rc.1) to major gives 2.0.0, because the release it was leading up to is that version.</p>
            <p>Run the same bump with npm: <code className="font-mono text-fg">npm version {BUMPS[1].kind}</code> or <code className="font-mono text-fg">npm version prerelease --preid={s.pre || "beta"}</code>.</p>
          </div>
        </Panel>
      )}
    </CalcShell>
  );
}

function SemverParser() {
  const [s, set, reset] = useHashState({ v: "2.3.0-rc.2+build.417", range: "^2.0.0", other: "2.3.0" });
  let v: G.SemVer | null = null;
  let error = "";
  try {
    v = G.parseSemver(s.v);
  } catch (e) {
    error = (e as Error).message;
  }
  let rangeText = "";
  let sat: boolean | null = null;
  let rangeError = "";
  try {
    if (s.range.trim()) {
      rangeText = G.describeRange(s.range);
      if (v) sat = G.satisfies(v, s.range);
    }
  } catch (e) {
    rangeError = (e as Error).message;
  }
  let cmp = "";
  try {
    if (v && s.other.trim()) {
      const o = G.parseSemver(s.other);
      const d = G.compareSemver(v, o);
      cmp = d === 0 ? `${G.formatSemver(v, false)} and ${G.formatSemver(o, false)} have the same precedence (build metadata is ignored).` : `${G.formatSemver(v)} is ${d < 0 ? "older" : "newer"} than ${G.formatSemver(o)}.`;
    }
  } catch (e) {
    cmp = (e as Error).message;
  }
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="Version" value={s.v} onChange={(x) => set({ v: x })} placeholder="1.4.2-beta.1" />
          <TextInput label="Check against a range" value={s.range} onChange={(x) => set({ range: x })} placeholder="^1.2.0, ~1.4, >=1.0.0 <2.0.0" />
          <TextInput label="Compare with" value={s.other} onChange={(x) => set({ other: x })} placeholder="1.5.0" />
          <PresetChips label="Ranges" items={["^1.2.3", "~1.2.3", "1.x", ">=1.0.0 <2.0.0", "1.2.3 - 2.0.0", "^0.4.0"].map((x) => ({ label: x, value: x }))} onPick={(x) => set({ range: x })} />
        </>
      }
      results={
        error || !v ? (
          <p className="text-[14px] text-fg-muted">{error}</p>
        ) : (
          <div className="space-y-4">
            <ResultCard label="Valid semantic version" value={G.formatSemver(v)} emphasis />
            <KeyValues
              rows={[
                ["Major", String(v.major)],
                ["Minor", String(v.minor)],
                ["Patch", String(v.patch)],
                ["Pre-release", v.pre.length ? v.pre.join(".") : "None (a release)"],
                ["Build metadata", v.build.length ? v.build.join(".") : "None"],
                ["Stability", v.major === 0 ? "0.x: anything may change" : v.pre.length ? "Pre-release: not for production" : "Stable"],
              ]}
            />
            {s.range.trim() && (
              <div className={cn("rounded-xl border px-4 py-3 text-[14px]", rangeError ? "border-amber-400/30 bg-amber-400/[0.07]" : sat ? "border-emerald-400/30 bg-emerald-400/[0.07]" : "border-rose-400/30 bg-rose-400/[0.07]")}>
                {rangeError ? (
                  rangeError
                ) : (
                  <>
                    <p className="font-semibold text-fg">{sat ? `${s.v.trim()} matches ${s.range.trim()}` : `${s.v.trim()} doesn't match ${s.range.trim()}`}</p>
                    <p className="mt-0.5 text-fg-muted">The range means {rangeText}.{v.pre.length && !sat ? " Pre-releases only match ranges that name a pre-release of the same version." : ""}</p>
                  </>
                )}
              </div>
            )}
            {cmp && <p className="text-[14px] text-fg-muted">{cmp}</p>}
          </div>
        )
      }
    />
  );
}

// ── chmod ────────────────────────────────────────────────────────────────

function Chmod() {
  const [s, set, reset] = useHashState({ mode: "755" });
  let p: G.Perms;
  let error = "";
  try {
    p = /^[0-7]{3,4}$/.test(s.mode.trim().replace(/^0o/i, "")) || /^0[0-7]{4}$/.test(s.mode.trim()) ? G.permsFromOctal(s.mode) : G.permsFromSymbolic(s.mode);
  } catch (e) {
    error = (e as Error).message;
    p = G.permsFromOctal("000");
  }
  const update = (np: G.Perms) => set({ mode: G.octalOf(np) });
  const toggle = (who: number, bit: number) => {
    const bits = p.bits.map((t) => [...t]) as [boolean, boolean, boolean][];
    bits[who][bit] = !bits[who][bit];
    update({ ...p, bits });
  };
  const octal = G.octalOf(p);
  const symbolic = G.symbolicOf(p);
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <TextInput label="Permissions" value={s.mode} onChange={(mode) => set({ mode })} placeholder="755 or rwxr-xr-x" />
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-[13.5px]">
              <thead className="bg-sunken text-fg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Who
                  </th>
                  {["Read", "Write", "Execute"].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {["Owner", "Group", "Others"].map((who, wi) => (
                  <tr key={who}>
                    <th scope="row" className="px-3 py-2 text-left font-medium text-fg">
                      {who}
                    </th>
                    {[0, 1, 2].map((bi) => (
                      <td key={bi} className="px-3 py-2 text-center">
                        <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={p.bits[wi][bi]} onChange={() => toggle(wi, bi)} aria-label={`${who} ${["read", "write", "execute"][bi]}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Toggle label="Setuid" checked={p.setuid} onChange={(setuid) => update({ ...p, setuid })} />
            <Toggle label="Setgid" checked={p.setgid} onChange={(setgid) => update({ ...p, setgid })} />
            <Toggle label="Sticky" checked={p.sticky} onChange={(sticky) => update({ ...p, sticky })} />
          </div>
          <PresetChips label="Common" items={G.CHMOD_PRESETS.map((x) => ({ label: x.label, value: x.octal }))} onPick={(mode) => set({ mode })} />
        </>
      }
      results={
        error ? (
          <p className="text-[14px] text-fg-muted">{error}</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <ResultCard label="Octal" value={<span className="font-mono">{octal}</span>} emphasis />
              <ResultCard label="Symbolic" value={<span className="font-mono">{symbolic}</span>} emphasis />
            </div>
            <KeyValues
              mono
              rows={[
                ["Command", `chmod ${octal} file`],
                ["Symbolic command", `chmod ${G.symbolicCommand(p)} file`],
                ["ls -l shows", `-${symbolic}`],
              ]}
            />
            <ul className="space-y-1 text-[13.5px] text-fg-muted">
              {G.describePerms(p).map((l) => (
                <li key={l} className={cn(l.startsWith("Warning") && "text-amber-300")}>
                  {l}
                </li>
              ))}
            </ul>
          </div>
        )
      }
    />
  );
}

// ── .env validator ───────────────────────────────────────────────────────

const ENV_SAMPLE = `# App
NODE_ENV=production
PORT = 3000
DATABASE_URL="postgres://app:secret@db.internal:5432/app"
REDIS_URL=redis://cache:6379
API_KEY=changeme
JWT_SECRET=
APP_NAME=Fusion Billing
PORT=8080
smtp.host=mail.example.com
PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASC
-----END PRIVATE KEY-----"`;

const envSpec: TextToolSpec<{ example: string; show: "issues" | "keys" | "example" }> = {
  defaults: { example: "", show: "issues" },
  sample: ENV_SAMPLE,
  accept: ".env,.txt,.example,.local,.production,.development",
  inputLabel: ".env file",
  outputLabel: "Check",
  report: true,
  placeholder: "Paste a .env file. Values never leave your browser, but mask real secrets anyway if you're sharing your screen.",
  outputFilename: (o) => (o.show === "example" ? ".env.example" : "env-check.txt"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"issues" | "keys" | "example">
        label="Show"
        value={o.show}
        onChange={(show) => set({ show })}
        options={[
          { value: "issues", label: "Problems" },
          { value: "keys", label: "All keys" },
          { value: "example", label: ".env.example" },
        ]}
      />
      <div className="min-w-[260px] flex-[2]">
        <TextArea label="Compare with .env.example (optional)" value={o.example} onChange={(example) => set({ example })} rows={2} placeholder={"NODE_ENV=\nPORT=\nDATABASE_URL="} />
      </div>
    </>
  ),
  transform: (input, o) => {
    const { entries, issues } = G.parseEnv(input);
    const cmp = o.example.trim() ? G.compareEnv(entries, G.parseEnv(o.example).entries) : null;
    const errors = issues.filter((i) => i.level === "error").length;
    const stats = [plural(entries.length, "variable"), errors ? plural(errors, "error") : "No errors", plural(issues.length - errors, "warning")];
    if (o.show === "example") return { output: G.envExample(entries), stats };
    if (o.show === "keys") {
      const mask = (k: string, v: string) => (/(SECRET|PASSWORD|TOKEN|KEY|PRIVATE)/i.test(k) && v ? `${v.slice(0, 2)}${"•".repeat(Math.min(8, Math.max(0, v.length - 2)))}` : v.length > 60 ? `${v.slice(0, 57)}…` : v);
      return {
        output: entries.map((e) => `${e.key}=${e.value}`).join("\n"),
        stats,
        view: <ItemTable empty="No variables found." rows={entries.map((e, i) => ({ key: `${e.key}-${i}`, cells: [e.key, mask(e.key, e.value.replace(/\n/g, "⏎")) || "(empty)", `line ${e.line}`] }))} />,
      };
    }
    const lines = [...issues.map((i) => `Line ${i.line} ${i.level === "error" ? "error" : "warning"}: ${i.message}`), ...(cmp?.missing.length ? [`Missing from .env (in the example): ${cmp.missing.join(", ")}`] : []), ...(cmp?.extra.length ? [`Not in .env.example: ${cmp.extra.join(", ")}`] : [])];
    return {
      output: lines.join("\n") || "No problems found.",
      stats,
      view: (
        <div>
          {!issues.length && !cmp?.missing.length && !cmp?.extra.length ? (
            <p className="text-[14px] text-fg-muted">No problems found in {plural(entries.length, "variable")}.</p>
          ) : (
            <ul className="space-y-1.5 text-[13.5px]">
              {issues.map((i, k) => (
                <li key={k} className="flex gap-2">
                  <span className={cn("mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase", i.level === "error" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300")}>{i.level === "error" ? "Error" : "Warn"}</span>
                  <span className="tabular-nums text-fg-subtle">L{i.line}</span>
                  <span className="text-fg">{i.message}</span>
                </li>
              ))}
            </ul>
          )}
          {cmp && (cmp.missing.length > 0 || cmp.extra.length > 0) && (
            <>
              <ReportHeading>Compared with .env.example</ReportHeading>
              {cmp.missing.length > 0 && <p className="text-[13.5px] text-rose-300">Missing: {cmp.missing.join(", ")}</p>}
              {cmp.extra.length > 0 && <p className="text-[13.5px] text-fg-muted">Not in the example: {cmp.extra.join(", ")}</p>}
            </>
          )}
        </div>
      ),
    };
  },
};

// ── robots.txt ───────────────────────────────────────────────────────────

function Robots() {
  const [groups, setGroups] = useState<G.RobotsGroup[]>([{ agents: "*", allow: "", disallow: "/admin/\n/cart\n/checkout\n/search?", crawlDelay: 0 }]);
  const [sitemaps, setSitemaps] = useState("https://www.example.com/sitemap.xml");
  const [blockAi, setBlockAi] = useState(false);
  const r = G.buildRobots(groups, { sitemaps, blockAi, host: "" });
  const upd = (i: number, p: Partial<G.RobotsGroup>) => setGroups(groups.map((g, j) => (j === i ? { ...g, ...p } : g)));
  return (
    <BuilderShell
      wide
      title="Rules"
      controls={
        <>
          {groups.map((g, i) => (
            <div key={i} className="space-y-3 rounded-xl border border-line px-3 py-3">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-semibold text-fg">Group {i + 1}</p>
                {groups.length > 1 && (
                  <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove group" onClick={() => setGroups(groups.filter((_, j) => j !== i))}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <TextInput label="Crawlers" value={g.agents} onChange={(agents) => upd(i, { agents })} placeholder="* or Googlebot, Bingbot" hint="* means every crawler" />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextArea label="Block (Disallow)" value={g.disallow} onChange={(disallow) => upd(i, { disallow })} rows={4} placeholder="/admin/" />
                <TextArea label="Allow (exceptions)" value={g.allow} onChange={(allow) => upd(i, { allow })} rows={4} placeholder="/admin/public/" />
              </div>
              <NumberField label="Crawl delay (seconds)" value={g.crawlDelay} min={0} max={60} onChange={(v) => upd(i, { crawlDelay: Math.max(0, Math.min(60, Math.round(v) || 0)) })} />
            </div>
          ))}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGroups([...groups, { agents: "Googlebot", allow: "", disallow: "", crawlDelay: 0 }])}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add rules for another crawler
          </button>
          <TextArea label="Sitemaps" value={sitemaps} onChange={setSitemaps} rows={2} hint="Full URLs, one per line" />
          <Toggle label="Block AI training and answer crawlers" hint={`${G.AI_CRAWLERS.length} bots: GPTBot, ClaudeBot, Google-Extended, PerplexityBot, CCBot…`} checked={blockAi} onChange={setBlockAi} />
          <PresetChips
            label="Start from"
            items={[
              { label: "Allow everything", value: [{ agents: "*", allow: "", disallow: "", crawlDelay: 0 }] },
              { label: "Online shop", value: [{ agents: "*", allow: "", disallow: "/cart\n/checkout\n/account/\n/*?sort=\n/*?filter=", crawlDelay: 0 }] },
              { label: "WordPress", value: [{ agents: "*", allow: "/wp-admin/admin-ajax.php", disallow: "/wp-admin/", crawlDelay: 0 }] },
              { label: "Staging (block all)", value: [{ agents: "*", allow: "", disallow: "/", crawlDelay: 0 }] },
            ]}
            onPick={(v) => setGroups(v)}
          />
        </>
      }
      outputs={[{ label: "robots.txt", code: r.text, filename: "robots.txt" }]}
      warnings={r.warnings}
      ok="Upload it to the root of your site, so it's at /robots.txt. robots.txt asks crawlers to stay away; it doesn't hide pages. Use noindex or a password for that."
    />
  );
}

// ── JSON-LD ──────────────────────────────────────────────────────────────

const SCHEMA_TYPES: { value: G.SchemaType; label: string }[] = [
  { value: "Organization", label: "Organisation" },
  { value: "LocalBusiness", label: "Local business" },
  { value: "Article", label: "Article / blog post" },
  { value: "Product", label: "Product" },
  { value: "FAQPage", label: "FAQ page" },
  { value: "BreadcrumbList", label: "Breadcrumbs" },
  { value: "Event", label: "Event" },
  { value: "Person", label: "Person" },
  { value: "WebSite", label: "Website (sitelinks search)" },
  { value: "HowTo", label: "How-to" },
  { value: "JobPosting", label: "Job posting" },
  { value: "Recipe", label: "Recipe" },
];

const SCHEMA_SAMPLES: Partial<Record<G.SchemaType, Record<string, string>>> = {
  LocalBusiness: { name: "Shree Sweets", subtype: "Bakery", url: "https://www.example.com", telephone: "+91 20 2612 3456", streetAddress: "14, FC Road", addressLocality: "Pune", addressRegion: "Maharashtra", postalCode: "411004", addressCountry: "IN", openingHours: "Mo-Sa 09:00-21:00\nSu 10:00-14:00", priceRange: "₹₹" },
  FAQPage: { faq: "Q: Do you deliver across India?\nA: Yes, to every PIN code we can reach, in 3 to 7 days.\n\nQ: Can I pay by UPI?\nA: Yes. We accept UPI, cards and net banking." },
  Product: { name: "Steel water bottle, 1 L", brand: "Nova", price: "549", priceCurrency: "INR", availability: "InStock", sku: "NOVA-SB-1L", image: "https://www.example.com/bottle.jpg" },
};

function JsonLd() {
  const [type, setType] = useState<G.SchemaType>("Organization");
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const f = values[type] ?? {};
  const set = (k: string, v: string) => setValues({ ...values, [type]: { ...f, [k]: v } });
  const r = useMemo(() => G.buildJsonLd(type, f), [type, f]);
  return (
    <BuilderShell
      wide
      title="Details"
      controls={
        <>
          <Select<G.SchemaType> label="Schema type" value={type} onChange={setType} options={SCHEMA_TYPES} />
          {SCHEMA_SAMPLES[type] && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setValues({ ...values, [type]: SCHEMA_SAMPLES[type]! })}>
              Fill in an example
            </button>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {G.SCHEMA_FIELDS[type].map((fd) => (
              <div key={fd.k} className={cn((fd.type === "textarea" || fd.type === "list") && "sm:col-span-2")}>
                {fd.type === "textarea" || fd.type === "list" ? (
                  <TextArea label={fd.label} hint={fd.hint} value={f[fd.k] ?? ""} onChange={(v) => set(fd.k, v)} rows={fd.k === "faq" || fd.k === "steps" || fd.k === "ingredients" ? 7 : 3} placeholder={fd.placeholder} />
                ) : (
                  <TextInput label={fd.label} hint={fd.hint} value={f[fd.k] ?? ""} onChange={(v) => set(fd.k, v)} placeholder={fd.placeholder} type={fd.type === "date" ? "date" : fd.type === "number" ? "number" : fd.type === "url" ? "url" : "text"} />
                )}
              </div>
            ))}
          </div>
        </>
      }
      outputs={[
        { label: "Script tag", code: r.json, filename: "schema.html", type: "text/html" },
        { label: "JSON only", code: r.json.replace(/^<script[^>]*>\n|\n<\/script>$/g, ""), filename: "schema.jsonld", type: "application/ld+json" },
      ]}
      warnings={r.missing.length ? [`Google needs these for a rich result: ${r.missing.join(", ")}.`] : undefined}
      ok="Paste it into the page's <head> or <body>, then check it with Google's Rich Results Test."
    />
  );
}

const TEXT_SPECS: Record<string, TextToolSpec<never>> = {
  "git-branch-name": branchSpec as unknown as TextToolSpec<never>,
  "env-validator": envSpec as unknown as TextToolSpec<never>,
};

const VIEWS: Record<string, () => React.JSX.Element> = {
  "gitignore-generator": Gitignore,
  "conventional-commit": ConventionalCommit,
  "semver-calculator": SemverCalculator,
  "semver-parser": SemverParser,
  "chmod-calculator": Chmod,
  "robots-txt-generator": Robots,
  "schema-jsonld-generator": JsonLd,
};

export default function DevgenTools({ tool }: { tool: ToolDef }) {
  const spec = TEXT_SPECS[tool.slug];
  if (spec) return <TextShell spec={spec} />;
  const View = VIEWS[tool.slug];
  return View ? <View /> : null;
}
