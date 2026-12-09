/**
 * Developer file and string generators: .gitignore, conventional commits,
 * branch names, semver, chmod, .env checks, robots.txt and JSON-LD.
 */

// ── .gitignore ───────────────────────────────────────────────────────────

export interface IgnoreTemplate {
  id: string;
  label: string;
  group: "Language" | "Framework" | "Tool" | "OS" | "Editor";
  lines: string[];
}

export const GITIGNORE: IgnoreTemplate[] = [
  { id: "node", label: "Node.js", group: "Language", lines: ["node_modules/", "npm-debug.log*", "yarn-debug.log*", "yarn-error.log*", "pnpm-debug.log*", ".pnpm-store/", ".npm/", ".yarn/cache", ".yarn/install-state.gz", "*.tsbuildinfo", "coverage/", ".nyc_output/", "dist/", "build/", ".eslintcache", ".env", ".env.*", "!.env.example"] },
  { id: "python", label: "Python", group: "Language", lines: ["__pycache__/", "*.py[cod]", "*$py.class", "*.so", ".Python", "build/", "dist/", "*.egg-info/", ".eggs/", "pip-wheel-metadata/", ".venv/", "venv/", "env/", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", ".coverage", "htmlcov/", ".tox/", ".ipynb_checkpoints/", ".env"] },
  { id: "java", label: "Java", group: "Language", lines: ["*.class", "*.jar", "*.war", "*.ear", "*.log", "hs_err_pid*", "target/", ".mvn/wrapper/maven-wrapper.jar", ".gradle/", "build/", "out/", "!gradle/wrapper/gradle-wrapper.jar"] },
  { id: "go", label: "Go", group: "Language", lines: ["*.exe", "*.exe~", "*.dll", "*.so", "*.dylib", "*.test", "*.out", "go.work", "go.work.sum", "vendor/", "bin/"] },
  { id: "rust", label: "Rust", group: "Language", lines: ["target/", "**/*.rs.bk", "*.pdb"] },
  { id: "php", label: "PHP", group: "Language", lines: ["vendor/", "composer.phar", ".phpunit.result.cache", ".php-cs-fixer.cache", ".env"] },
  { id: "ruby", label: "Ruby", group: "Language", lines: ["*.gem", ".bundle/", "vendor/bundle", "coverage/", "tmp/", "log/*.log", ".byebug_history", ".env"] },
  { id: "dotnet", label: ".NET / C#", group: "Language", lines: ["bin/", "obj/", "*.user", "*.suo", "*.userprefs", ".vs/", "[Dd]ebug/", "[Rr]elease/", "*.nupkg", "packages/", "TestResults/", "*.rsuser"] },
  { id: "cpp", label: "C / C++", group: "Language", lines: ["*.o", "*.obj", "*.a", "*.lib", "*.so", "*.dylib", "*.dll", "*.exe", "*.out", "build/", "cmake-build-*/", "CMakeFiles/", "CMakeCache.txt", "compile_commands.json"] },
  { id: "dart", label: "Dart / Flutter", group: "Language", lines: [".dart_tool/", ".packages", "build/", ".flutter-plugins", ".flutter-plugins-dependencies", "*.iml", "ios/Pods/", "ios/.symlinks/", "android/.gradle/", "android/local.properties"] },
  { id: "swift", label: "Swift / Xcode", group: "Language", lines: ["xcuserdata/", "*.xcuserstate", "DerivedData/", "build/", ".build/", "Pods/", "Carthage/Build/", "*.ipa", "*.dSYM.zip", "*.dSYM"] },
  { id: "kotlin", label: "Android / Kotlin", group: "Language", lines: ["*.apk", "*.aab", ".gradle/", "build/", "local.properties", "captures/", ".externalNativeBuild/", ".cxx/", "*.jks", "*.keystore", "google-services.json"] },
  { id: "next", label: "Next.js", group: "Framework", lines: [".next/", "out/", "next-env.d.ts", ".vercel/", "*.tsbuildinfo"] },
  { id: "nuxt", label: "Nuxt", group: "Framework", lines: [".nuxt/", ".output/", ".data/", ".nitro/", ".cache/"] },
  { id: "vite", label: "Vite", group: "Framework", lines: ["dist/", "dist-ssr/", "*.local", ".vite/"] },
  { id: "astro", label: "Astro", group: "Framework", lines: ["dist/", ".astro/"] },
  { id: "svelte", label: "SvelteKit", group: "Framework", lines: [".svelte-kit/", "build/", ".vercel/", ".netlify/"] },
  { id: "angular", label: "Angular", group: "Framework", lines: ["dist/", ".angular/cache/", "/tmp", "/out-tsc"] },
  { id: "django", label: "Django", group: "Framework", lines: ["*.log", "local_settings.py", "db.sqlite3", "db.sqlite3-journal", "media/", "staticfiles/"] },
  { id: "laravel", label: "Laravel", group: "Framework", lines: ["/vendor", "/node_modules", "/public/hot", "/public/storage", "/storage/*.key", ".env", ".env.backup", ".phpunit.result.cache", "Homestead.json"] },
  { id: "rails", label: "Rails", group: "Framework", lines: ["/log/*", "/tmp/*", "/storage/*", "/public/assets", "/config/master.key", "/node_modules", ".env"] },
  { id: "spring", label: "Spring Boot", group: "Framework", lines: ["target/", "build/", "!**/src/main/**/target/", "HELP.md", "*.log"] },
  { id: "expo", label: "Expo / React Native", group: "Framework", lines: [".expo/", "dist/", "web-build/", "*.jks", "*.p8", "*.p12", "*.key", "*.mobileprovision", "ios/Pods/", "android/app/build/"] },
  { id: "terraform", label: "Terraform", group: "Tool", lines: [".terraform/", "*.tfstate", "*.tfstate.*", "crash.log", "*.tfvars", "*.tfvars.json", "override.tf", "override.tf.json", ".terraformrc", "terraform.rc"] },
  { id: "docker", label: "Docker", group: "Tool", lines: ["*.env", ".docker/", "docker-compose.override.yml"] },
  { id: "jupyter", label: "Jupyter", group: "Tool", lines: [".ipynb_checkpoints/", "*/.ipynb_checkpoints/*", "profile_default/", "ipython_config.py"] },
  { id: "logs", label: "Logs and temp files", group: "Tool", lines: ["*.log", "logs/", "*.tmp", "*.temp", "*.bak", "*.swp", "*~"] },
  { id: "secrets", label: "Secrets and keys", group: "Tool", lines: [".env", ".env.*", "!.env.example", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa*", "id_ed25519*", "secrets.json", "credentials.json"] },
  { id: "macos", label: "macOS", group: "OS", lines: [".DS_Store", ".AppleDouble", ".LSOverride", "._*", ".Spotlight-V100", ".Trashes"] },
  { id: "windows", label: "Windows", group: "OS", lines: ["Thumbs.db", "Thumbs.db:encryptable", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/", "*.lnk"] },
  { id: "linux", label: "Linux", group: "OS", lines: ["*~", ".fuse_hidden*", ".directory", ".Trash-*", ".nfs*"] },
  { id: "vscode", label: "VS Code", group: "Editor", lines: [".vscode/*", "!.vscode/settings.json", "!.vscode/tasks.json", "!.vscode/launch.json", "!.vscode/extensions.json", "*.code-workspace", ".history/"] },
  { id: "jetbrains", label: "JetBrains (IntelliJ, PyCharm…)", group: "Editor", lines: [".idea/", "*.iml", "*.iws", "*.ipr", "out/"] },
  { id: "vim", label: "Vim / Emacs", group: "Editor", lines: ["[._]*.s[a-v][a-z]", "[._]*.sw[a-p]", "Session.vim", "tags", "*~", "\\#*\\#", ".\\#*"] },
];

export function buildGitignore(ids: string[], extra: string): string {
  const seen = new Set<string>();
  const out: string[] = ["# Generated with Fusion Office .gitignore generator"];
  for (const id of ids) {
    const t = GITIGNORE.find((g) => g.id === id);
    if (!t) continue;
    const lines = t.lines.filter((l) => !seen.has(l));
    if (!lines.length) continue;
    lines.forEach((l) => seen.add(l));
    out.push("", `# ${t.label}`, ...lines);
  }
  const custom = extra
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !seen.has(l));
  if (custom.length) out.push("", "# Project", ...custom);
  return `${out.join("\n")}\n`;
}

// ── Conventional commits ─────────────────────────────────────────────────

export const COMMIT_TYPES: { value: string; label: string; hint: string }[] = [
  { value: "feat", label: "feat", hint: "A new feature (minor version)" },
  { value: "fix", label: "fix", hint: "A bug fix (patch version)" },
  { value: "docs", label: "docs", hint: "Documentation only" },
  { value: "style", label: "style", hint: "Formatting, no code change" },
  { value: "refactor", label: "refactor", hint: "Neither fixes a bug nor adds a feature" },
  { value: "perf", label: "perf", hint: "Performance improvement" },
  { value: "test", label: "test", hint: "Adding or fixing tests" },
  { value: "build", label: "build", hint: "Build system or dependencies" },
  { value: "ci", label: "ci", hint: "CI configuration" },
  { value: "chore", label: "chore", hint: "Other changes that don't touch src or tests" },
  { value: "revert", label: "revert", hint: "Reverts an earlier commit" },
];

export interface CommitFields {
  type: string;
  scope: string;
  subject: string;
  body: string;
  breaking: boolean;
  breakingNote: string;
  issues: string;
  coAuthors: string;
  emoji: boolean;
}

const EMOJI: Record<string, string> = { feat: "✨", fix: "🐛", docs: "📝", style: "💄", refactor: "♻️", perf: "⚡️", test: "✅", build: "📦️", ci: "👷", chore: "🔧", revert: "⏪️" };

/** Wraps text at 72 columns, keeping lists and blank lines. */
export function wrap(text: string, width = 72): string {
  return text
    .split("\n")
    .map((line) => {
      if (line.length <= width) return line;
      const indent = line.match(/^\s*([-*]|\d+\.)\s+/)?.[0].replace(/\S/g, " ") ?? "";
      const out: string[] = [];
      let cur = "";
      for (const w of line.split(/\s+/).filter(Boolean)) {
        if (cur && (cur + " " + w).length > width) {
          out.push(cur);
          cur = indent + w;
        } else cur = cur ? `${cur} ${w}` : w;
      }
      if (cur) out.push(cur);
      return out.join("\n");
    })
    .join("\n");
}

export function commitMessage(f: CommitFields): { message: string; problems: string[] } {
  const problems: string[] = [];
  let subject = f.subject.trim().replace(/\.$/, "");
  if (/^[A-Z][a-z]/.test(subject)) subject = subject[0].toLowerCase() + subject.slice(1);
  const scope = f.scope.trim().replace(/[()]/g, "");
  const head = `${f.emoji && EMOJI[f.type] ? `${EMOJI[f.type]} ` : ""}${f.type}${scope ? `(${scope})` : ""}${f.breaking ? "!" : ""}: ${subject}`;
  if (!subject) problems.push("Write a short summary of the change.");
  if (head.length > 72) problems.push(`The first line is ${head.length} characters; keep it under 72 (50 is ideal).`);
  if (/^(added|fixed|changed|updated|removed)\b/i.test(subject)) problems.push('Use the imperative mood: "add", not "added".');
  const parts = [head];
  if (f.body.trim()) parts.push(wrap(f.body.trim()));
  const footers: string[] = [];
  if (f.breaking) footers.push(`BREAKING CHANGE: ${f.breakingNote.trim() || subject}`);
  const refs = f.issues
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((r) => (/^\d+$/.test(r) ? `#${r}` : r));
  if (refs.length) footers.push(`Closes ${refs.join(", ")}`);
  for (const a of f.coAuthors.split("\n").map((s) => s.trim()).filter(Boolean)) footers.push(`Co-authored-by: ${a}`);
  if (footers.length) parts.push(footers.join("\n"));
  return { message: parts.join("\n\n"), problems };
}

// ── Branch names ─────────────────────────────────────────────────────────

export interface BranchOptions {
  prefix: string;
  ticket: string;
  separator: "-" | "_";
  maxLength: number;
  lowercase: boolean;
  /** Drop small words like "the", "a", "and". */
  dropStopwords: boolean;
}

const STOP = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "at", "by", "is", "be", "it", "this", "that", "when", "from"]);

/** A safe git branch name from an issue title (git check-ref-format rules). */
export function branchName(title: string, o: BranchOptions): string {
  const ascii = title.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  let words = ascii
    .replace(/['’]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (o.dropStopwords && words.length > 3) words = words.filter((w) => !STOP.has(w.toLowerCase()));
  if (o.lowercase) words = words.map((w) => w.toLowerCase());
  const ticket = o.ticket.trim().replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const prefix = o.prefix.trim().replace(/[^A-Za-z0-9/_-]+/g, "").replace(/\/+$/, "");
  const head = [prefix ? `${prefix}/` : "", ticket ? `${o.lowercase ? ticket.toLowerCase() : ticket}${words.length ? o.separator : ""}` : ""].join("");
  let slug = "";
  for (const w of words) {
    const next = slug ? `${slug}${o.separator}${w}` : w;
    if (o.maxLength > 0 && (head + next).length > o.maxLength && slug) break;
    slug = next;
  }
  let name = (head + slug).replace(/\.{2,}/g, ".").replace(/\.lock$/, "").replace(/[/.]+$/, "");
  if (o.maxLength > 0 && name.length > o.maxLength) name = name.slice(0, o.maxLength).replace(/[-_/.]+$/, "");
  return name;
}

export const BRANCH_PREFIXES = ["feature", "fix", "bugfix", "hotfix", "chore", "docs", "refactor", "release", "test", ""];

// ── Semver ───────────────────────────────────────────────────────────────

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  pre: (string | number)[];
  build: string[];
}

const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSemver(s: string): SemVer {
  const m = s.trim().match(SEMVER_RE);
  if (!m) {
    const t = s.trim();
    if (/^v?\d+(\.\d+)?$/.test(t)) throw new Error(`"${t}" is missing parts: a version needs MAJOR.MINOR.PATCH, like ${t.replace(/^v/, "")}${t.split(".").length === 1 ? ".0.0" : ".0"}.`);
    if (/^v?\d+\.\d+\.\d+\.\d+/.test(t)) throw new Error(`"${t}" has four numbers; semantic versions have three.`);
    if (/(^|\.)0\d/.test(t)) throw new Error(`"${t}" has a leading zero, which semver doesn't allow.`);
    throw new Error(`"${t}" isn't a semantic version (MAJOR.MINOR.PATCH, like 1.4.2 or 2.0.0-beta.1).`);
  }
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [], build: m[5] ? m[5].split(".") : [] };
}

export const formatSemver = (v: SemVer, build = true) => `${v.major}.${v.minor}.${v.patch}${v.pre.length ? `-${v.pre.join(".")}` : ""}${build && v.build.length ? `+${v.build.join(".")}` : ""}`;

export function compareSemver(a: SemVer, b: SemVer): number {
  for (const k of ["major", "minor", "patch"] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x < y ? -1 : 1;
    if (typeof x === "number") return -1;
    if (typeof y === "number") return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export type Bump = "major" | "minor" | "patch" | "premajor" | "preminor" | "prepatch" | "prerelease" | "release";

export function bump(v: SemVer, kind: Bump, preid = "beta"): SemVer {
  const base = { ...v, build: [] as string[] };
  const pre0 = preid ? [preid, 0] : [0];
  switch (kind) {
    case "major":
      return v.pre.length && v.minor === 0 && v.patch === 0 ? { ...base, pre: [] } : { ...base, major: v.major + 1, minor: 0, patch: 0, pre: [] };
    case "minor":
      return v.pre.length && v.patch === 0 ? { ...base, pre: [] } : { ...base, minor: v.minor + 1, patch: 0, pre: [] };
    case "patch":
      return v.pre.length ? { ...base, pre: [] } : { ...base, patch: v.patch + 1, pre: [] };
    case "premajor":
      return { ...base, major: v.major + 1, minor: 0, patch: 0, pre: pre0 };
    case "preminor":
      return { ...base, minor: v.minor + 1, patch: 0, pre: pre0 };
    case "prepatch":
      return { ...base, patch: v.patch + 1, pre: pre0 };
    case "prerelease": {
      if (!v.pre.length) return { ...base, patch: v.patch + 1, pre: pre0 };
      const pre = [...v.pre];
      if (preid && pre[0] !== preid) return { ...base, pre: pre0 };
      const last = pre.length - 1;
      if (typeof pre[last] === "number") pre[last] = (pre[last] as number) + 1;
      else pre.push(0);
      return { ...base, pre };
    }
    case "release":
      return { ...base, pre: [] };
  }
}

interface Comparator {
  op: "<" | "<=" | ">" | ">=" | "=";
  v: SemVer;
}

/** Parses npm-style ranges: ^1.2.3, ~1.2, 1.x, >=1.0.0 <2.0.0, 1.2.3 - 2.3.4, a || b. */
export function parseRange(range: string): Comparator[][] {
  const r = range.trim() || "*";
  return r.split("||").map((set) => {
    const s = set.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1");
    const hy = s.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hy) return [...expand(`>=${hy[1]}`), ...expand(`<=${hy[2]}`)];
    return s.split(/\s+/).filter(Boolean).flatMap((p) => expand(p));
  });
}

function partial(s: string): { major?: number; minor?: number; patch?: number; pre: (string | number)[] } {
  const t = s.replace(/^v/, "");
  if (t === "*" || t === "" || /^x$/i.test(t)) return { pre: [] };
  const [core, pre] = t.split(/-(.*)/s);
  const parts = core.split(".");
  const num = (x?: string) => (x === undefined || /^[x*]$/i.test(x) ? undefined : Number(x));
  if (parts.some((p) => !/^(\d+|[x*])$/i.test(p)) || parts.length > 3) throw new Error(`"${s}" isn't a version or range.`);
  return { major: num(parts[0]), minor: num(parts[1]), patch: num(parts[2]), pre: pre ? pre.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [] };
}

const V = (major: number, minor = 0, patch = 0, pre: (string | number)[] = []): SemVer => ({ major, minor, patch, pre, build: [] });

function expand(p: string): Comparator[] {
  const m = p.match(/^(\^|~|>=|<=|>|<|=)?(.*)$/)!;
  const op = m[1] ?? "";
  const x = partial(m[2]);
  if (x.major === undefined) return op === "<" ? [{ op: "<", v: V(0, 0, 0, [0]) }] : [];
  const { major: M, minor: mi, patch: pa, pre } = x;
  if (op === "^") {
    const lo = V(M, mi ?? 0, pa ?? 0, pre);
    const hi = M > 0 || mi === undefined ? V(M + 1) : (mi ?? 0) > 0 || pa === undefined ? V(0, (mi ?? 0) + 1) : V(0, 0, (pa ?? 0) + 1);
    return [{ op: ">=", v: lo }, { op: "<", v: { ...hi, pre: [0] } }];
  }
  if (op === "~") {
    const lo = V(M, mi ?? 0, pa ?? 0, pre);
    const hi = mi === undefined ? V(M + 1) : V(M, mi + 1);
    return [{ op: ">=", v: lo }, { op: "<", v: { ...hi, pre: [0] } }];
  }
  const complete = mi !== undefined && pa !== undefined;
  if (complete) return [{ op: (op || "=") as Comparator["op"], v: V(M, mi, pa, pre) }];
  // Partial versions: 1.2 means >=1.2.0 <1.3.0-0.
  const lo = V(M, mi ?? 0, 0);
  const hi = mi === undefined ? V(M + 1) : V(M, mi + 1);
  const hi0 = { ...hi, pre: [0] };
  switch (op) {
    case "":
    case "=":
      return [{ op: ">=", v: lo }, { op: "<", v: hi0 }];
    case ">":
      return [{ op: ">=", v: hi }];
    case ">=":
      return [{ op: ">=", v: lo }];
    case "<":
      return [{ op: "<", v: { ...lo, pre: [0] } }];
    case "<=":
      return [{ op: "<", v: hi0 }];
  }
  return [];
}

export function satisfies(version: SemVer, range: string, includePrerelease = false): boolean {
  return parseRange(range).some((set) => {
    const ok = set.every((c) => {
      const d = compareSemver(version, c.v);
      return c.op === "=" ? d === 0 : c.op === "<" ? d < 0 : c.op === "<=" ? d <= 0 : c.op === ">" ? d > 0 : d >= 0;
    });
    if (!ok) return false;
    // Pre-releases only match ranges that name a pre-release of the same major.minor.patch.
    const synthetic = (c: Comparator) => c.v.pre.length === 1 && c.v.pre[0] === 0;
    if (version.pre.length && !includePrerelease) return set.some((c) => c.v.pre.length && !synthetic(c) && c.v.major === version.major && c.v.minor === version.minor && c.v.patch === version.patch);
    return true;
  });
}

/** A range in words: ^1.2.3 → "1.2.3 or later, below 2.0.0". */
export function describeRange(range: string): string {
  const sets = parseRange(range);
  return sets
    .map((set) => {
      if (!set.length) return "any version";
      const lo = set.find((c) => c.op === ">=" || c.op === ">");
      const hi = set.find((c) => c.op === "<" || c.op === "<=");
      const eq = set.find((c) => c.op === "=");
      if (eq) return `exactly ${formatSemver(eq.v)}`;
      const f = (v: SemVer) => formatSemver({ ...v, pre: v.pre.length === 1 && v.pre[0] === 0 ? [] : v.pre });
      const a = lo ? `${f(lo.v)} or later${lo.op === ">" ? " (not including it)" : ""}` : "";
      const b = hi ? `${hi.op === "<" ? "below" : "up to and including"} ${f(hi.v)}` : "";
      return [a, b].filter(Boolean).join(", ") || "any version";
    })
    .join(", or ");
}

// ── chmod ────────────────────────────────────────────────────────────────

export interface Perms {
  /** [owner, group, others] × [read, write, execute] */
  bits: [boolean, boolean, boolean][];
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
}

export function permsFromOctal(s: string): Perms {
  let t = s.trim().replace(/^0o/i, "");
  if (/^0[0-7]{4}$/.test(t)) t = t.slice(1);
  if (!/^[0-7]{3,4}$/.test(t)) throw new Error("Enter three or four octal digits (0–7), like 755 or 4755.");
  const digits = t.padStart(4, "0").split("").map(Number);
  const tri = (d: number): [boolean, boolean, boolean] => [!!(d & 4), !!(d & 2), !!(d & 1)];
  return { bits: [tri(digits[1]), tri(digits[2]), tri(digits[3])], setuid: !!(digits[0] & 4), setgid: !!(digits[0] & 2), sticky: !!(digits[0] & 1) };
}

export function permsFromSymbolic(s: string): Perms {
  const t = s.trim().replace(/^[-dlcbps]/, (c) => (s.trim().length === 10 ? "" : c));
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(t)) throw new Error("Enter nine characters like rwxr-xr-x (or ten, with the file type first).");
  const c = t.split("");
  const x = (ch: string) => ch === "x" || ch === "s" || ch === "t";
  return {
    bits: [
      [c[0] === "r", c[1] === "w", x(c[2])],
      [c[3] === "r", c[4] === "w", x(c[5])],
      [c[6] === "r", c[7] === "w", x(c[8])],
    ],
    setuid: c[2] === "s" || c[2] === "S",
    setgid: c[5] === "s" || c[5] === "S",
    sticky: c[8] === "t" || c[8] === "T",
  };
}

export function octalOf(p: Perms): string {
  const d = (t: [boolean, boolean, boolean]) => (t[0] ? 4 : 0) + (t[1] ? 2 : 0) + (t[2] ? 1 : 0);
  const special = (p.setuid ? 4 : 0) + (p.setgid ? 2 : 0) + (p.sticky ? 1 : 0);
  return `${special ? special : ""}${p.bits.map(d).join("")}`;
}

export function symbolicOf(p: Perms): string {
  const [u, g, o] = p.bits;
  const ex = (on: boolean, special: boolean, lower: string, upper: string) => (special ? (on ? lower : upper) : on ? "x" : "-");
  return `${u[0] ? "r" : "-"}${u[1] ? "w" : "-"}${ex(u[2], p.setuid, "s", "S")}${g[0] ? "r" : "-"}${g[1] ? "w" : "-"}${ex(g[2], p.setgid, "s", "S")}${o[0] ? "r" : "-"}${o[1] ? "w" : "-"}${ex(o[2], p.sticky, "t", "T")}`;
}

/** chmod u=rwx,g=rx,o=rx form. */
export function symbolicCommand(p: Perms): string {
  const who = ["u", "g", "o"];
  const parts = p.bits.map((t, i) => `${who[i]}=${t[0] ? "r" : ""}${t[1] ? "w" : ""}${t[2] ? "x" : ""}`);
  if (p.setuid) parts[0] += "s";
  if (p.setgid) parts[1] += "s";
  if (p.sticky) parts[2] += "t";
  return parts.join(",");
}

export function describePerms(p: Perms): string[] {
  const who = ["Owner", "Group", "Everyone else"];
  const lines = p.bits.map((t, i) => {
    const can = [t[0] && "read", t[1] && "write", t[2] && "execute"].filter(Boolean) as string[];
    return `${who[i]}: ${can.length ? `can ${can.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "no access"}`;
  });
  if (p.setuid) lines.push("Setuid: the program runs with the owner's rights.");
  if (p.setgid) lines.push("Setgid: runs with the group's rights; on a folder, new files take the folder's group.");
  if (p.sticky) lines.push("Sticky: in a shared folder, only a file's owner can delete or rename it (like /tmp).");
  if (p.bits[2][1]) lines.push("Warning: anyone on the system can change this file.");
  return lines;
}

export const CHMOD_PRESETS: { octal: string; label: string }[] = [
  { octal: "644", label: "644 · files" },
  { octal: "755", label: "755 · scripts, folders" },
  { octal: "600", label: "600 · private keys" },
  { octal: "700", label: "700 · private folder" },
  { octal: "640", label: "640 · config" },
  { octal: "775", label: "775 · shared folder" },
  { octal: "1777", label: "1777 · /tmp" },
  { octal: "400", label: "400 · read-only" },
];

// ── .env validator ───────────────────────────────────────────────────────

export interface EnvEntry {
  line: number;
  key: string;
  value: string;
  quoted: boolean;
}

export interface EnvIssue {
  line: number;
  level: "error" | "warn";
  message: string;
}

export function parseEnv(text: string): { entries: EnvEntry[]; issues: EnvIssue[] } {
  const entries: EnvEntry[] = [];
  const issues: EnvIssue[] = [];
  const seen = new Map<string, number>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const raw = lines[i];
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = raw.match(/^\s*(export\s+)?([^=\s]+)?\s*(=)?\s*(.*)$/);
    if (!m || !m[3]) {
      issues.push({ line: n, level: "error", message: `No "=" sign: write KEY=value.` });
      continue;
    }
    const key = m[2] ?? "";
    if (!key) {
      issues.push({ line: n, level: "error", message: "Missing a name before the = sign." });
      continue;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) issues.push({ line: n, level: "error", message: `"${key}" isn't a valid name: use letters, digits and underscores, not starting with a digit.` });
    else if (/[.-]/.test(key)) issues.push({ line: n, level: "warn", message: `"${key}" has a dot or dash; many shells and tools only accept letters, digits and _.` });
    else if (key !== key.toUpperCase()) issues.push({ line: n, level: "warn", message: `"${key}" isn't upper case. That's allowed, but the convention is UPPER_SNAKE_CASE.` });
    if (/^\s*(export\s+)?[^=]*\s=/.test(raw) || /^[^=]*=[ \t]+\S/.test(raw)) issues.push({ line: n, level: "warn", message: "Spaces around = break Docker Compose and shell `source`. Write KEY=value." });
    let value = m[4];
    let quoted = false;
    const q = value[0];
    if (q === '"' || q === "'" || q === "`") {
      quoted = true;
      let end = -1;
      let j = 1;
      let acc = value.slice(1);
      let k = i;
      // Multi-line quoted values.
      for (;;) {
        end = -1;
        for (j = 0; j < acc.length; j++) {
          if (acc[j] === "\\" && q === '"') {
            j++;
            continue;
          }
          if (acc[j] === q) {
            end = j;
            break;
          }
        }
        if (end >= 0 || k + 1 >= lines.length) break;
        k++;
        acc += `\n${lines[k]}`;
      }
      if (end < 0) {
        issues.push({ line: n, level: "error", message: `The ${q} quote is never closed.` });
        value = acc;
      } else {
        const rest = acc.slice(end + 1).trim();
        if (rest && !rest.startsWith("#")) issues.push({ line: n, level: "warn", message: `Text after the closing quote is ignored: ${rest.slice(0, 30)}` });
        value = acc.slice(0, end);
        if (q === '"') value = value.replace(/\\n/g, "\n").replace(/\\"/g, '"');
        i = k;
      }
    } else {
      const hash = value.search(/\s#/);
      if (hash >= 0) value = value.slice(0, hash);
      value = value.trim();
      if (/\s/.test(value)) issues.push({ line: n, level: "warn", message: "The value has spaces but no quotes. Wrap it in double quotes so every tool reads it the same way." });
      if (/^\$\(|`/.test(value)) issues.push({ line: n, level: "warn", message: "Command substitution isn't run by dotenv libraries." });
    }
    if (seen.has(key)) issues.push({ line: n, level: "warn", message: `${key} is already set on line ${seen.get(key)}; most loaders use the last value, some the first.` });
    else seen.set(key, n);
    if (!value && !quoted) issues.push({ line: n, level: "warn", message: `${key} is empty.` });
    if (/(SECRET|PASSWORD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY)/i.test(key) && value && /^(changeme|password|secret|test|1234|admin|xxx+|todo|your[-_].*)$/i.test(value)) issues.push({ line: n, level: "warn", message: `${key} looks like a placeholder. Set a real secret before deploying.` });
    entries.push({ line: n, key, value, quoted });
  }
  return { entries, issues };
}

/** Keys missing from either side, when a .env.example is given to compare against. */
export function compareEnv(env: EnvEntry[], example: EnvEntry[]) {
  const a = new Set(env.map((e) => e.key));
  const b = new Set(example.map((e) => e.key));
  return { missing: [...b].filter((k) => !a.has(k)), extra: [...a].filter((k) => !b.has(k)) };
}

/** The same keys with values blanked, to commit as .env.example. */
export const envExample = (entries: EnvEntry[]) => entries.map((e) => `${e.key}=`).join("\n") + "\n";

// ── robots.txt ───────────────────────────────────────────────────────────

export interface RobotsGroup {
  agents: string;
  allow: string;
  disallow: string;
  crawlDelay: number;
}

export const AI_CRAWLERS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai", "Google-Extended", "PerplexityBot", "Perplexity-User", "CCBot", "Applebot-Extended", "Bytespider", "Meta-ExternalAgent", "Amazonbot", "cohere-ai", "Diffbot"];

export function buildRobots(groups: RobotsGroup[], o: { sitemaps: string; blockAi: boolean; host: string }): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  const out: string[] = [];
  const lines = (s: string) => s.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  for (const g of groups) {
    const agents = lines(g.agents);
    if (!agents.length) continue;
    for (const a of agents) out.push(`User-agent: ${a}`);
    const allow = lines(g.allow);
    const dis = lines(g.disallow);
    for (const p of allow) out.push(`Allow: ${p}`);
    for (const p of dis) out.push(`Disallow: ${p}`);
    if (!allow.length && !dis.length) out.push("Disallow:");
    if (g.crawlDelay > 0) out.push(`Crawl-delay: ${g.crawlDelay}`);
    for (const p of [...allow, ...dis]) if (!p.startsWith("/") && !p.startsWith("*")) warnings.push(`"${p}" should start with / (paths are matched from the site root).`);
    if (dis.includes("/") && agents.includes("*")) warnings.push("Disallow: / for every crawler hides the whole site from search engines.");
    if (g.crawlDelay > 0) warnings.push("Google ignores Crawl-delay; Bing and Yandex follow it.");
    out.push("");
  }
  if (o.blockAi) {
    for (const a of AI_CRAWLERS) out.push(`User-agent: ${a}`);
    out.push("Disallow: /", "");
  }
  for (const s of lines(o.sitemaps)) {
    if (!/^https?:\/\//.test(s)) warnings.push(`Sitemap "${s}" must be a full URL starting with https://.`);
    out.push(`Sitemap: ${s}`);
  }
  if (o.host.trim()) out.push(`Host: ${o.host.trim()}`);
  return { text: `${out.join("\n").trim()}\n`, warnings: [...new Set(warnings)] };
}

// ── JSON-LD ──────────────────────────────────────────────────────────────

export type SchemaType = "Organization" | "LocalBusiness" | "Article" | "Product" | "FAQPage" | "BreadcrumbList" | "Event" | "Person" | "WebSite" | "HowTo" | "JobPosting" | "Recipe";

export interface SchemaField {
  k: string;
  label: string;
  type?: "text" | "textarea" | "url" | "date" | "number" | "list";
  placeholder?: string;
  hint?: string;
}

export const SCHEMA_FIELDS: Record<SchemaType, SchemaField[]> = {
  Organization: [
    { k: "name", label: "Name", placeholder: "Fusion Traders Pvt Ltd" },
    { k: "url", label: "Website", type: "url", placeholder: "https://example.com" },
    { k: "logo", label: "Logo URL", type: "url" },
    { k: "description", label: "Description", type: "textarea" },
    { k: "email", label: "Email" },
    { k: "telephone", label: "Phone", placeholder: "+91 98765 43210" },
    { k: "sameAs", label: "Social profiles", type: "list", hint: "One URL per line: LinkedIn, X, Instagram, Wikipedia…" },
  ],
  LocalBusiness: [
    { k: "name", label: "Business name" },
    { k: "subtype", label: "Type", placeholder: "Restaurant, Dentist, Store…", hint: "A schema.org LocalBusiness type" },
    { k: "url", label: "Website", type: "url" },
    { k: "image", label: "Photo URL", type: "url" },
    { k: "telephone", label: "Phone" },
    { k: "streetAddress", label: "Street address" },
    { k: "addressLocality", label: "City", placeholder: "Pune" },
    { k: "addressRegion", label: "State", placeholder: "Maharashtra" },
    { k: "postalCode", label: "PIN code", placeholder: "411001" },
    { k: "addressCountry", label: "Country code", placeholder: "IN" },
    { k: "latitude", label: "Latitude", type: "number" },
    { k: "longitude", label: "Longitude", type: "number" },
    { k: "openingHours", label: "Opening hours", type: "list", hint: "One per line, like Mo-Fr 09:00-18:00" },
    { k: "priceRange", label: "Price range", placeholder: "₹₹" },
  ],
  Article: [
    { k: "headline", label: "Headline" },
    { k: "description", label: "Summary", type: "textarea" },
    { k: "image", label: "Image URL", type: "url" },
    { k: "author", label: "Author name" },
    { k: "authorUrl", label: "Author page", type: "url" },
    { k: "publisher", label: "Publisher" },
    { k: "publisherLogo", label: "Publisher logo URL", type: "url" },
    { k: "datePublished", label: "Published", type: "date" },
    { k: "dateModified", label: "Updated", type: "date" },
    { k: "url", label: "Page URL", type: "url" },
  ],
  Product: [
    { k: "name", label: "Product name" },
    { k: "description", label: "Description", type: "textarea" },
    { k: "image", label: "Image URL", type: "url" },
    { k: "brand", label: "Brand" },
    { k: "sku", label: "SKU" },
    { k: "gtin", label: "GTIN / barcode" },
    { k: "price", label: "Price", type: "number" },
    { k: "priceCurrency", label: "Currency", placeholder: "INR" },
    { k: "availability", label: "Availability", placeholder: "InStock", hint: "InStock, OutOfStock, PreOrder" },
    { k: "url", label: "Product page", type: "url" },
    { k: "ratingValue", label: "Average rating", type: "number" },
    { k: "reviewCount", label: "Number of reviews", type: "number" },
  ],
  FAQPage: [{ k: "faq", label: "Questions and answers", type: "textarea", hint: "Q: on one line, A: on the next. A blank line between pairs." }],
  BreadcrumbList: [{ k: "crumbs", label: "Breadcrumbs", type: "textarea", hint: "One per line: Name | https://example.com/path" }],
  Event: [
    { k: "name", label: "Event name" },
    { k: "startDate", label: "Starts", type: "date" },
    { k: "endDate", label: "Ends", type: "date" },
    { k: "mode", label: "Attendance", placeholder: "Offline, Online or Mixed" },
    { k: "location", label: "Venue name" },
    { k: "address", label: "Venue address" },
    { k: "onlineUrl", label: "Online link", type: "url" },
    { k: "description", label: "Description", type: "textarea" },
    { k: "image", label: "Image URL", type: "url" },
    { k: "organizer", label: "Organiser" },
    { k: "price", label: "Ticket price", type: "number" },
    { k: "priceCurrency", label: "Currency", placeholder: "INR" },
    { k: "ticketUrl", label: "Tickets URL", type: "url" },
  ],
  Person: [
    { k: "name", label: "Name" },
    { k: "jobTitle", label: "Job title" },
    { k: "worksFor", label: "Works for" },
    { k: "url", label: "Website", type: "url" },
    { k: "image", label: "Photo URL", type: "url" },
    { k: "sameAs", label: "Profiles", type: "list", hint: "One URL per line" },
  ],
  WebSite: [
    { k: "name", label: "Site name" },
    { k: "url", label: "Home page", type: "url" },
    { k: "searchUrl", label: "Search URL", type: "url", placeholder: "https://example.com/search?q={search_term_string}", hint: "Include {search_term_string} where the query goes" },
  ],
  HowTo: [
    { k: "name", label: "Title" },
    { k: "description", label: "Summary", type: "textarea" },
    { k: "totalTime", label: "Total time (minutes)", type: "number" },
    { k: "steps", label: "Steps", type: "textarea", hint: "One step per line" },
  ],
  JobPosting: [
    { k: "title", label: "Job title" },
    { k: "description", label: "Description", type: "textarea" },
    { k: "hiringOrganization", label: "Company" },
    { k: "companyUrl", label: "Company website", type: "url" },
    { k: "datePosted", label: "Posted", type: "date" },
    { k: "validThrough", label: "Apply by", type: "date" },
    { k: "employmentType", label: "Employment type", placeholder: "FULL_TIME" },
    { k: "addressLocality", label: "City" },
    { k: "addressRegion", label: "State" },
    { k: "addressCountry", label: "Country code", placeholder: "IN" },
    { k: "remote", label: "Remote? (yes/no)" },
    { k: "salaryMin", label: "Salary from", type: "number" },
    { k: "salaryMax", label: "Salary to", type: "number" },
    { k: "salaryCurrency", label: "Salary currency", placeholder: "INR" },
    { k: "salaryUnit", label: "Salary per", placeholder: "YEAR, MONTH or HOUR" },
  ],
  Recipe: [
    { k: "name", label: "Recipe name" },
    { k: "description", label: "Description", type: "textarea" },
    { k: "image", label: "Photo URL", type: "url" },
    { k: "author", label: "Author" },
    { k: "prepTime", label: "Prep (minutes)", type: "number" },
    { k: "cookTime", label: "Cook (minutes)", type: "number" },
    { k: "recipeYield", label: "Serves", placeholder: "4" },
    { k: "recipeCuisine", label: "Cuisine", placeholder: "Indian" },
    { k: "ingredients", label: "Ingredients", type: "textarea", hint: "One per line" },
    { k: "steps", label: "Method", type: "textarea", hint: "One step per line" },
    { k: "calories", label: "Calories per serving", type: "number" },
  ],
};

const minutes = (m: string) => (m && Number(m) > 0 ? `PT${Number(m) >= 60 ? `${Math.floor(Number(m) / 60)}H` : ""}${Number(m) % 60 ? `${Number(m) % 60}M` : ""}` : undefined);
const list = (s: string | undefined) => (s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

/** Removes empty strings, empty arrays and objects that only hold a @type. */
function prune(v: unknown): unknown {
  if (Array.isArray(v)) {
    const a = v.map(prune).filter((x) => x !== undefined);
    return a.length ? a : undefined;
  }
  if (v && typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => [k, prune(x)] as const)
      .filter(([, x]) => x !== undefined);
    if (!entries.length || entries.every(([k]) => k.startsWith("@"))) return undefined;
    return Object.fromEntries(entries);
  }
  if (v === "" || v === null || v === undefined || (typeof v === "number" && Number.isNaN(v))) return undefined;
  return v;
}

const num = (s: string | undefined) => (s && s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : undefined);

export function buildJsonLd(type: SchemaType, f: Record<string, string>): { json: string; missing: string[] } {
  let data: Record<string, unknown>;
  const required: string[] = [];
  switch (type) {
    case "Organization":
      data = { "@type": "Organization", name: f.name, url: f.url, logo: f.logo, description: f.description, email: f.email, telephone: f.telephone, sameAs: list(f.sameAs) };
      required.push("name", "url");
      break;
    case "LocalBusiness":
      data = {
        "@type": f.subtype?.trim() || "LocalBusiness",
        name: f.name,
        url: f.url,
        image: f.image,
        telephone: f.telephone,
        priceRange: f.priceRange,
        address: { "@type": "PostalAddress", streetAddress: f.streetAddress, addressLocality: f.addressLocality, addressRegion: f.addressRegion, postalCode: f.postalCode, addressCountry: f.addressCountry },
        geo: num(f.latitude) !== undefined ? { "@type": "GeoCoordinates", latitude: num(f.latitude), longitude: num(f.longitude) } : undefined,
        openingHours: list(f.openingHours),
      };
      required.push("name", "streetAddress", "addressLocality");
      break;
    case "Article":
      data = {
        "@type": "Article",
        headline: f.headline,
        description: f.description,
        image: f.image,
        author: f.author ? { "@type": "Person", name: f.author, url: f.authorUrl } : undefined,
        publisher: f.publisher ? { "@type": "Organization", name: f.publisher, logo: f.publisherLogo ? { "@type": "ImageObject", url: f.publisherLogo } : undefined } : undefined,
        datePublished: f.datePublished,
        dateModified: f.dateModified,
        mainEntityOfPage: f.url,
      };
      required.push("headline", "image", "datePublished", "author");
      break;
    case "Product":
      data = {
        "@type": "Product",
        name: f.name,
        description: f.description,
        image: f.image,
        brand: f.brand ? { "@type": "Brand", name: f.brand } : undefined,
        sku: f.sku,
        gtin: f.gtin,
        offers: num(f.price) !== undefined ? { "@type": "Offer", price: num(f.price), priceCurrency: f.priceCurrency || "INR", availability: f.availability ? `https://schema.org/${f.availability.replace(/\s+/g, "")}` : undefined, url: f.url } : undefined,
        aggregateRating: num(f.ratingValue) !== undefined ? { "@type": "AggregateRating", ratingValue: num(f.ratingValue), reviewCount: num(f.reviewCount) } : undefined,
      };
      required.push("name", "image", "price");
      break;
    case "FAQPage": {
      const pairs = (f.faq ?? "")
        .split(/\n\s*\n/)
        .map((block) => {
          const q = block.match(/^\s*Q[:.]\s*(.+)$/im)?.[1];
          const a = block.match(/^\s*A[:.]\s*([\s\S]+)$/im)?.[1];
          return q && a ? { "@type": "Question", name: q.trim(), acceptedAnswer: { "@type": "Answer", text: a.trim() } } : null;
        })
        .filter(Boolean);
      data = { "@type": "FAQPage", mainEntity: pairs };
      if (!pairs.length) required.push("faq");
      break;
    }
    case "BreadcrumbList":
      data = {
        "@type": "BreadcrumbList",
        itemListElement: list(f.crumbs).map((line, i) => {
          const [name, item] = line.split("|").map((s) => s.trim());
          return { "@type": "ListItem", position: i + 1, name, item };
        }),
      };
      if (!list(f.crumbs).length) required.push("crumbs");
      break;
    case "Event": {
      const mode = (f.mode ?? "").toLowerCase();
      const attendance = mode.startsWith("on") ? "OnlineEventAttendanceMode" : mode.startsWith("mix") ? "MixedEventAttendanceMode" : "OfflineEventAttendanceMode";
      const place = f.location || f.address ? { "@type": "Place", name: f.location, address: f.address } : undefined;
      const virtual = f.onlineUrl ? { "@type": "VirtualLocation", url: f.onlineUrl } : undefined;
      data = {
        "@type": "Event",
        name: f.name,
        startDate: f.startDate,
        endDate: f.endDate,
        eventAttendanceMode: `https://schema.org/${attendance}`,
        eventStatus: "https://schema.org/EventScheduled",
        location: place && virtual ? [place, virtual] : (place ?? virtual),
        description: f.description,
        image: f.image,
        organizer: f.organizer ? { "@type": "Organization", name: f.organizer } : undefined,
        offers: num(f.price) !== undefined ? { "@type": "Offer", price: num(f.price), priceCurrency: f.priceCurrency || "INR", url: f.ticketUrl, availability: "https://schema.org/InStock" } : undefined,
      };
      required.push("name", "startDate");
      break;
    }
    case "Person":
      data = { "@type": "Person", name: f.name, jobTitle: f.jobTitle, worksFor: f.worksFor ? { "@type": "Organization", name: f.worksFor } : undefined, url: f.url, image: f.image, sameAs: list(f.sameAs) };
      required.push("name");
      break;
    case "WebSite":
      data = { "@type": "WebSite", name: f.name, url: f.url, potentialAction: f.searchUrl ? { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: f.searchUrl }, "query-input": "required name=search_term_string" } : undefined };
      required.push("name", "url");
      break;
    case "HowTo":
      data = { "@type": "HowTo", name: f.name, description: f.description, totalTime: minutes(f.totalTime), step: list(f.steps).map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })) };
      required.push("name", "steps");
      break;
    case "JobPosting":
      data = {
        "@type": "JobPosting",
        title: f.title,
        description: f.description,
        datePosted: f.datePosted,
        validThrough: f.validThrough,
        employmentType: f.employmentType,
        hiringOrganization: f.hiringOrganization ? { "@type": "Organization", name: f.hiringOrganization, sameAs: f.companyUrl } : undefined,
        jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: f.addressLocality, addressRegion: f.addressRegion, addressCountry: f.addressCountry } },
        jobLocationType: /^y/i.test(f.remote ?? "") ? "TELECOMMUTE" : undefined,
        baseSalary: num(f.salaryMin) !== undefined ? { "@type": "MonetaryAmount", currency: f.salaryCurrency || "INR", value: { "@type": "QuantitativeValue", minValue: num(f.salaryMin), maxValue: num(f.salaryMax), unitText: (f.salaryUnit || "YEAR").toUpperCase() } } : undefined,
      };
      required.push("title", "description", "datePosted", "hiringOrganization");
      break;
    case "Recipe":
      data = {
        "@type": "Recipe",
        name: f.name,
        description: f.description,
        image: f.image,
        author: f.author ? { "@type": "Person", name: f.author } : undefined,
        prepTime: minutes(f.prepTime),
        cookTime: minutes(f.cookTime),
        totalTime: minutes(String((Number(f.prepTime) || 0) + (Number(f.cookTime) || 0))),
        recipeYield: f.recipeYield,
        recipeCuisine: f.recipeCuisine,
        recipeIngredient: list(f.ingredients),
        recipeInstructions: list(f.steps).map((s) => ({ "@type": "HowToStep", text: s })),
        nutrition: num(f.calories) !== undefined ? { "@type": "NutritionInformation", calories: `${num(f.calories)} calories` } : undefined,
      };
      required.push("name", "image");
      break;
  }
  const out = { "@context": "https://schema.org", ...(prune(data) as Record<string, unknown>) };
  const missing = required.filter((k) => !(f[k] ?? "").trim()).map((k) => SCHEMA_FIELDS[type].find((x) => x.k === k)?.label ?? k);
  return { json: `<script type="application/ld+json">\n${JSON.stringify(out, null, 2)}\n</script>`, missing };
}
