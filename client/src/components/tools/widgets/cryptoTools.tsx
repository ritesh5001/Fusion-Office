"use client";

/** JWT, hashes, TOTP and key pairs (lib/tools/engines/crypto.ts). Everything runs on WebCrypto, in this tab. */
import { useEffect, useMemo, useState } from "react";
import { KeyRound, Loader2, RefreshCw } from "lucide-react";
import * as K from "@/lib/tools/engines/crypto";
import type { ToolDef } from "@/lib/tools/registry";
import { NumberField, Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { BuilderShell, type BuilderOutput } from "../shells/BuilderShell";
import { CopyButton, DownloadButton, KeyValues, Panel } from "../shells/parts";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, ReportHeading, preset } from "./kit";
import { cn } from "@/lib/cn";

const enc = new TextEncoder();
const json = (v: unknown) => JSON.stringify(v, null, 2);

// ── JWT decoder / inspector ──────────────────────────────────────────────

const SAMPLE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

function claimValue(k: string, v: unknown): string {
  if (K.TIME_CLAIMS.includes(k) && typeof v === "number") return `${v} (${new Date(v * 1000).toLocaleString()})`;
  return typeof v === "string" ? v : JSON.stringify(v);
}

const STATE_STYLE: Record<K.TimeCheck["state"], string> = {
  valid: "border-emerald-400/30 bg-emerald-400/[0.07]",
  expired: "border-rose-400/30 bg-rose-400/[0.07]",
  "not-yet": "border-amber-400/30 bg-amber-400/[0.07]",
  "no-exp": "border-amber-400/30 bg-amber-400/[0.07]",
};

function ClaimsView({ d, time, verified, extra }: { d: K.DecodedJwt; time: K.TimeCheck; verified?: string; extra?: string[] }) {
  const payload = (d.payload ?? {}) as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <div className={cn("rounded-xl border px-4 py-3 text-[14px] text-fg", STATE_STYLE[time.state])}>{time.message}</div>
      {verified && <p className="text-[14px] text-fg">{verified}</p>}
      {extra?.map((x) => (
        <p key={x} className="text-[13.5px] text-amber-300">
          {x}
        </p>
      ))}
      <div>
        <ReportHeading>Header</ReportHeading>
        <pre className="overflow-x-auto rounded-lg bg-sunken p-3 font-mono text-[12.5px] text-fg">{json(d.header)}</pre>
      </div>
      <div>
        <ReportHeading>Claims</ReportHeading>
        {d.payload === undefined ? (
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-sunken p-3 font-mono text-[12.5px] text-fg">{d.payloadText}</pre>
        ) : (
          <ItemTable empty="No claims." rows={Object.entries(payload).map(([k, v]) => ({ key: k, cells: [k, claimValue(k, v), K.CLAIMS[k] ?? ""] }))} />
        )}
      </div>
      <p className="text-[12.5px] text-fg-subtle">Signature: {d.signature ? `${d.signature.slice(0, 24)}…` : "none (alg: none, unsigned)"}</p>
    </div>
  );
}

const decoderSpec: TextToolSpec<{ key: string; keyEncoding: K.KeyEncoding }> = {
  defaults: { key: "", keyEncoding: "utf8" },
  sample: SAMPLE_JWT,
  inputLabel: "JWT",
  outputLabel: "Decoded",
  report: true,
  mono: true,
  placeholder: "Paste a token (eyJ…). A leading “Bearer ” is fine.",
  outputFilename: () => "jwt.json",
  outputType: "application/json",
  Options: ({ options: o, set }) => (
    <>
      <div className="min-w-[260px] flex-[2]">
        <TextArea label="Secret or public key to check the signature (optional)" value={o.key} onChange={(key) => set({ key })} rows={2} placeholder="HMAC secret, PEM public key or JWK" />
      </div>
      <Select<K.KeyEncoding>
        label="Secret is"
        value={o.keyEncoding}
        onChange={(keyEncoding) => set({ keyEncoding })}
        options={[
          { value: "utf8", label: "Plain text" },
          { value: "base64", label: "Base64" },
          { value: "hex", label: "Hex" },
        ]}
      />
    </>
  ),
  transform: async (input, o) => {
    const d = K.decodeJwt(input);
    const time = K.checkTimes(d.payload, Date.now());
    let verified: string | undefined;
    if (o.key.trim()) {
      try {
        const r = await K.verifyJwt(input, o.key, o.keyEncoding);
        verified = r.valid ? `✓ Signature verified (${r.alg}).` : `✗ Signature doesn't match this key (${r.alg}). The token was changed or signed with a different key.`;
      } catch (e) {
        verified = `Couldn't check the signature: ${(e as Error).message}`;
      }
    }
    return {
      output: json({ header: d.header, payload: d.payload ?? d.payloadText }),
      stats: [String(d.header.alg ?? "no alg"), time.state === "valid" ? "Not expired" : time.state === "expired" ? "Expired" : time.state === "not-yet" ? "Not yet valid" : "No expiry"],
      view: <ClaimsView d={d} time={time} verified={verified} />,
    };
  },
};

const inspectSpec: TextToolSpec<{ iss: string; aud: string; leeway: number; maxAgeHours: number }> = {
  defaults: { iss: "", aud: "", leeway: 60, maxAgeHours: 0 },
  sample: SAMPLE_JWT,
  inputLabel: "Token",
  outputLabel: "Checks",
  report: true,
  mono: true,
  placeholder: "Paste a JWT or an Authorization: Bearer header.",
  outputFilename: () => "token-checks.txt",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Expected issuer (iss)" value={o.iss} onChange={(iss) => set({ iss })} placeholder="https://auth.example.com/" />
      <TextInput label="Expected audience (aud)" value={o.aud} onChange={(aud) => set({ aud })} placeholder="api.example.com" />
      <NumberField label="Clock leeway" suffix="s" value={o.leeway} min={0} max={600} onChange={(v) => set({ leeway: Math.max(0, Math.min(600, Math.round(v) || 0)) })} />
      <NumberField label="Max age (0 = any)" suffix="h" value={o.maxAgeHours} min={0} max={8760} onChange={(v) => set({ maxAgeHours: Math.max(0, Math.round(v) || 0) })} />
    </>
  ),
  transform: (input, o) => {
    const d = K.decodeJwt(input);
    const p = (d.payload ?? {}) as Record<string, unknown>;
    const now = Date.now();
    const time = K.checkTimes(d.payload, now, o.leeway);
    const problems: string[] = [];
    const alg = String(d.header.alg ?? "");
    if (!alg || alg.toLowerCase() === "none") problems.push("alg is none: the token isn't signed, so anyone could have written it. Reject it.");
    if (o.iss.trim() && p.iss !== o.iss.trim()) problems.push(`Issuer is ${p.iss === undefined ? "missing" : JSON.stringify(p.iss)}, expected ${JSON.stringify(o.iss.trim())}.`);
    if (o.aud.trim()) {
      const auds = Array.isArray(p.aud) ? p.aud : p.aud === undefined ? [] : [p.aud];
      if (!auds.includes(o.aud.trim())) problems.push(`Audience ${auds.length ? JSON.stringify(p.aud) : "is missing"}${auds.length ? " doesn't include" : ", expected"} ${JSON.stringify(o.aud.trim())}.`);
    }
    if (typeof p.iat === "number") {
      if (p.iat * 1000 > now + o.leeway * 1000) problems.push("iat is in the future: the issuer's clock is off, or the token was made up.");
      if (o.maxAgeHours && now - p.iat * 1000 > o.maxAgeHours * 3_600_000) problems.push(`Issued ${K.rel(now / 1000 - p.iat)} ago, older than the ${o.maxAgeHours} h limit.`);
    } else if (o.maxAgeHours) problems.push("No iat claim, so the token's age can't be checked.");
    if (typeof p.exp === "number" && typeof p.iat === "number" && p.exp - p.iat > 86400 * 30) problems.push(`Lifetime is ${K.rel(p.exp - p.iat)}: long-lived access tokens are risky if leaked.`);
    if (p.exp !== undefined && typeof p.exp !== "number") problems.push("exp should be a number of seconds since 1970, not a string.");
    const lines = [time.message, ...problems];
    return {
      output: lines.join("\n"),
      stats: [problems.length ? `${problems.length} problem${problems.length === 1 ? "" : "s"}` : "Checks passed", time.state === "valid" ? "Not expired" : time.state],
      view: <ClaimsView d={d} time={time} extra={problems} verified={problems.length ? undefined : "No other problems found. This doesn't check the signature: use the JWT decoder with the key for that."} />,
    };
  },
};

// ── Hashes ───────────────────────────────────────────────────────────────

const hashSpec: TextToolSpec<{ algo: K.HashAlgo | "all"; key: string; keyEncoding: K.KeyEncoding; format: "hex" | "HEX" | "base64"; perLine: boolean }> = {
  defaults: { algo: "all", key: "", keyEncoding: "utf8", format: "hex", perLine: false },
  sample: "The quick brown fox jumps over the lazy dog",
  inputLabel: "Text",
  outputLabel: "Hashes",
  report: true,
  mono: true,
  emptyOutput: "",
  runEmpty: () => true,
  placeholder: "Type or paste text. It's hashed as UTF-8, exactly as typed (including a trailing newline).",
  outputFilename: () => "hashes.txt",
  Options: ({ options: o, set }) => (
    <>
      <Select<K.HashAlgo | "all"> label="Algorithm" value={o.algo} onChange={(algo) => set({ algo })} options={[{ value: "all", label: "All of them" }, ...K.HASH_ALGOS.map((a) => ({ value: a, label: a }))]} />
      <Segmented<"hex" | "HEX" | "base64">
        label="Output"
        value={o.format}
        onChange={(format) => set({ format })}
        options={[
          { value: "hex", label: "hex" },
          { value: "HEX", label: "HEX" },
          { value: "base64", label: "Base64" },
        ]}
      />
      <TextInput label="HMAC key (optional)" value={o.key} onChange={(key) => set({ key })} placeholder="Leave empty for a plain hash" />
      {o.key && (
        <Select<K.KeyEncoding>
          label="Key is"
          value={o.keyEncoding}
          onChange={(keyEncoding) => set({ keyEncoding })}
          options={[
            { value: "utf8", label: "Plain text" },
            { value: "hex", label: "Hex" },
            { value: "base64", label: "Base64" },
          ]}
        />
      )}
      <Check label="Each line separately" checked={o.perLine} onChange={(perLine) => set({ perLine })} />
    </>
  ),
  transform: async (input, o) => {
    const algos = o.algo === "all" ? K.HASH_ALGOS : [o.algo];
    const key = o.key ? K.keyBytes(o.key, o.keyEncoding) : null;
    const fmt = (b: Uint8Array) => (o.format === "base64" ? K.toBase64(b) : o.format === "HEX" ? K.toHex(b).toUpperCase() : K.toHex(b));
    const run = (a: K.HashAlgo, s: string) => (key ? K.hmac(a, key, enc.encode(s)) : K.digest(a, enc.encode(s))).then(fmt);
    const label = (a: K.HashAlgo) => (key ? `HMAC-${a}` : a);
    if (o.perLine) {
      const lines = input.split("\n").filter((l) => l !== "");
      const a = algos[algos.length > 1 ? 2 : 0]; // SHA-256 when "all"
      const out = await Promise.all(lines.map((l) => run(a, l)));
      return {
        output: out.join("\n"),
        stats: [`${label(a)} of ${lines.length} lines`],
        view: <ItemTable empty="No lines." rows={lines.map((l, i) => ({ key: String(i), cells: [l.length > 40 ? `${l.slice(0, 39)}…` : l, out[i]] }))} />,
      };
    }
    const results = await Promise.all(algos.map(async (a) => [label(a), await run(a, input)] as [string, string]));
    return {
      output: results.map(([a, h]) => (algos.length > 1 ? `${a}: ${h}` : h)).join("\n"),
      stats: [`${enc.encode(input).length} bytes in`],
      view: (
        <div className="space-y-2">
          {results.map(([a, h]) => (
            <div key={a} className="rounded-lg border border-line px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-medium text-fg-muted">
                  {a}
                  {(a.endsWith("MD5") || a.endsWith("SHA-1")) && <span className="ml-2 text-amber-300">not safe for passwords or signatures</span>}
                </p>
                <CopyButton text={h} label="" />
              </div>
              <p className="mt-1 break-all font-mono text-[13px] text-fg">{h}</p>
            </div>
          ))}
        </div>
      ),
    };
  },
};

// ── JWT generator ────────────────────────────────────────────────────────

function JwtGenerator() {
  const [alg, setAlg] = useState<K.JwtAlg>("HS256");
  const [payload, setPayload] = useState(json({ sub: "user_8421", name: "Asha Verma", role: "admin" }));
  const [key, setKey] = useState("change-this-to-a-long-random-secret");
  const [keyEncoding, setKeyEncoding] = useState<K.KeyEncoding>("utf8");
  const [kid, setKid] = useState("");
  const [iat, setIat] = useState(true);
  const [expMin, setExpMin] = useState(60);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const body = JSON.parse(payload);
        if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("The payload must be a JSON object.");
        const now = Math.floor(Date.now() / 1000);
        const claims = { ...(iat ? { iat: now } : {}), ...(expMin > 0 ? { exp: now + expMin * 60 } : {}), ...body };
        const header: Record<string, unknown> = { alg, typ: "JWT", ...(kid ? { kid } : {}) };
        const tk = await K.signJwt(header, claims, key, keyEncoding);
        if (live) {
          setToken(tk);
          setError("");
        }
      } catch (e) {
        if (live) {
          setToken("");
          setError(e instanceof SyntaxError ? `The payload isn't valid JSON: ${e.message}` : (e as Error).message);
        }
      }
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [alg, payload, key, keyEncoding, kid, iat, expMin]);

  const makeKey = async () => {
    setBusy(true);
    try {
      if (K.isHmac(alg)) {
        setKey(K.toB64Url(crypto.getRandomValues(new Uint8Array(Number(alg.slice(2)) / 8))));
        setKeyEncoding("base64");
      } else {
        const kind: K.KeyKind = alg === "EdDSA" ? "ed25519" : alg.startsWith("ES") ? (`ec-p${alg === "ES512" ? 521 : alg.slice(2)}` as K.KeyKind) : "rsa-2048";
        const kp = await K.generateKeyPair(kind, "", alg.startsWith("PS") ? "pss" : "sign");
        setKey(kp.privatePem);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const weak = K.isHmac(alg) && keyEncoding === "utf8" && enc.encode(key).length < Number(alg.slice(2)) / 8;
  return (
    <BuilderShell
      title="Token"
      controls={
        <>
          <Select<K.JwtAlg> label="Algorithm" value={alg} onChange={setAlg} options={K.JWT_ALGS.map((a) => ({ value: a, label: a, group: a.startsWith("HS") ? "Shared secret (HMAC)" : a === "EdDSA" ? "EdDSA" : a.startsWith("ES") ? "ECDSA" : "RSA" }))} />
          <TextArea label="Payload (JSON)" value={payload} onChange={setPayload} rows={7} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Expires in (0 = never)" suffix="min" value={expMin} min={0} max={525600} onChange={(v) => setExpMin(Math.max(0, Math.round(v) || 0))} />
            <TextInput label="Key ID (kid)" value={kid} onChange={setKid} placeholder="optional" />
          </div>
          <Toggle label="Add iat (issued at)" checked={iat} onChange={setIat} />
          <TextArea label={K.isHmac(alg) ? "Secret" : "Private key (PEM or JWK)"} value={key} onChange={setKey} rows={K.isHmac(alg) ? 2 : 6} placeholder={K.isHmac(alg) ? "A long random secret" : "-----BEGIN PRIVATE KEY-----"} />
          <div className="flex flex-wrap items-end gap-3">
            {K.isHmac(alg) && (
              <Select<K.KeyEncoding>
                label="Secret is"
                value={keyEncoding}
                onChange={setKeyEncoding}
                options={[
                  { value: "utf8", label: "Plain text" },
                  { value: "base64", label: "Base64" },
                  { value: "hex", label: "Hex" },
                ]}
              />
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={makeKey} disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />} New {K.isHmac(alg) ? "secret" : "key pair"}
            </button>
          </div>
        </>
      }
      outputs={[
        { label: "JWT", code: token || "", filename: "token.jwt" },
        { label: "Authorization header", code: token ? `Authorization: Bearer ${token}` : "", filename: "header.txt" },
      ]}
      warnings={[...(error ? [error] : []), ...(weak ? [`The secret is shorter than ${Number(alg.slice(2)) / 8} bytes, the minimum RFC 7518 sets for ${alg}.`] : [])]}
      ok="Signed in this tab. Paste the token into the JWT decoder with the same key to check it."
    />
  );
}

// ── TOTP ─────────────────────────────────────────────────────────────────

function Totp() {
  const [input, setInput] = useState("JBSWY3DPEHPK3PXP");
  const [digits, setDigits] = useState(6);
  const [period, setPeriod] = useState(30);
  const [hash, setHash] = useState<K.OtpHash>("SHA-1");
  const [issuer, setIssuer] = useState("Fusion Office");
  const [account, setAccount] = useState("asha@example.com");
  const [now, setNow] = useState<number | null>(null);
  const [codes, setCodes] = useState<{ code: string; next: string; remaining: number } | null>(null);
  const [error, setError] = useState("");

  // An otpauth:// link fills in everything at once.
  const cfg = useMemo(() => {
    if (input.trim().startsWith("otpauth:")) {
      try {
        return { ...K.parseOtpAuth(input), fromUri: true };
      } catch (e) {
        return { error: (e as Error).message };
      }
    }
    return { secret: input, issuer, account, digits, period, hash, fromUri: false };
  }, [input, issuer, account, digits, period, hash]);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const step = now === null || "error" in cfg ? null : Math.floor(now / 1000 / cfg.period!);
  useEffect(() => {
    if (now === null) return;
    if ("error" in cfg) {
      setError(cfg.error!);
      setCodes(null);
      return;
    }
    let live = true;
    (async () => {
      try {
        const secret = K.base32Decode(cfg.secret!);
        if (secret.length < 10) throw new Error("The secret is shorter than 80 bits. Most services use 160 bits (32 Base32 characters).");
        const a = await K.totp(secret, now, cfg);
        const b = await K.totp(secret, now + cfg.period! * 1000, cfg);
        if (live) {
          setCodes({ code: a.code, next: b.code, remaining: a.remaining });
          setError("");
        }
      } catch (e) {
        if (live) {
          setCodes(null);
          setError((e as Error).message);
        }
      }
    })();
    return () => {
      live = false;
    };
    // Recompute when the 30-second step changes, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cfg]);

  const remaining = now === null || "error" in cfg ? 0 : cfg.period! - ((now / 1000) % cfg.period!);
  const uri = "error" in cfg || !cfg.secret ? "" : K.otpAuthUri(cfg as K.OtpAuth);
  const group = (c: string) => (c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <Panel title="Secret">
        <div className="space-y-3">
          <TextArea label="Base32 secret or otpauth:// link" value={input} onChange={setInput} rows={2} placeholder="JBSWY3DPEHPK3PXP" />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInput(K.base32Encode(crypto.getRandomValues(new Uint8Array(20))))}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> New random secret
          </button>
          {!("error" in cfg) && !cfg.fromUri && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <TextInput label="Issuer" value={issuer} onChange={setIssuer} />
                <TextInput label="Account" value={account} onChange={setAccount} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Select<string> label="Digits" value={String(digits)} onChange={(v) => setDigits(Number(v))} options={["6", "7", "8"].map((v) => ({ value: v, label: v }))} />
                <Select<string> label="Period" value={String(period)} onChange={(v) => setPeriod(Number(v))} options={["30", "60"].map((v) => ({ value: v, label: `${v} s` }))} />
                <Select<K.OtpHash> label="Hash" value={hash} onChange={setHash} options={(["SHA-1", "SHA-256", "SHA-512"] as const).map((v) => ({ value: v, label: v }))} />
              </div>
            </>
          )}
          <p className="text-[12.5px] leading-relaxed text-fg-subtle">The secret stays in this tab. Don't paste the secret of an account you care about into any website, this one included, unless you're on your own device.</p>
        </div>
      </Panel>
      <Panel title="Code">
        {error ? (
          <p className="text-[14px] text-fg-muted">{error}</p>
        ) : codes ? (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <p className="font-mono text-[44px] font-bold tabular-nums tracking-[0.08em] text-fg" aria-live="polite">
                {group(codes.code)}
              </p>
              <CopyButton text={codes.code} label="Copy" />
            </div>
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                <div className={cn("h-full rounded-full transition-[width] duration-200", remaining < 6 ? "bg-rose-400" : "bg-brand-500")} style={{ width: `${(remaining / (cfg as K.OtpAuth).period) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-[13px] text-fg-muted">
                Changes in {Math.ceil(remaining)} s · next code <span className="font-mono text-fg">{group(codes.next)}</span>
              </p>
            </div>
            {uri && (
              <KeyValues
                mono
                rows={[
                  ["otpauth link", uri],
                  ["Issuer", (cfg as K.OtpAuth).issuer || "none"],
                  ["Account", (cfg as K.OtpAuth).account || "none"],
                  ["Settings", `${(cfg as K.OtpAuth).digits} digits, ${(cfg as K.OtpAuth).period} s, ${(cfg as K.OtpAuth).hash}`],
                ]}
              />
            )}
            <p className="text-[12.5px] text-fg-subtle">If the code is rejected, check your device clock: TOTP needs it within about 30 seconds of the right time.</p>
          </div>
        ) : (
          <p className="text-[14px] text-fg-muted">Working…</p>
        )}
      </Panel>
    </div>
  );
}

// ── Key pairs ────────────────────────────────────────────────────────────

interface KeyGenPreset {
  kinds: K.KeyKind[];
  initial: K.KeyKind;
  /** Output tabs, in order. */
  outputs: ("ssh" | "pem" | "pkcs1" | "jwk")[];
  comment: boolean;
}

const KEYGEN: Record<string, KeyGenPreset> = {
  "key-pair-generator": { kinds: ["ed25519", "ec-p256", "ec-p384", "ec-p521", "rsa-2048", "rsa-3072", "rsa-4096"], initial: "ed25519", outputs: ["pem", "ssh", "jwk", "pkcs1"], comment: true },
  "ssh-key-generator": { kinds: ["ed25519", "ec-p256", "ec-p384", "ec-p521", "rsa-3072", "rsa-4096"], initial: "ed25519", outputs: ["ssh"], comment: true },
  "rsa-key-generator": { kinds: ["rsa-2048", "rsa-3072", "rsa-4096"], initial: "rsa-2048", outputs: ["pem", "pkcs1", "jwk"], comment: false },
};

function KeyGen({ p }: { p: KeyGenPreset }) {
  const [kind, setKind] = useState<K.KeyKind>(p.initial);
  const [comment, setComment] = useState("you@laptop");
  const [rsaUse, setRsaUse] = useState<K.RsaUse>("sign");
  const [kp, setKp] = useState<K.KeyPair | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [edOk, setEdOk] = useState(true);

  useEffect(() => {
    K.ed25519Supported().then((ok) => {
      setEdOk(ok);
      if (!ok && kind === "ed25519") setKind(p.kinds.find((k) => k !== "ed25519")!);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generate = async () => {
    setBusy(true);
    setError("");
    try {
      setKp(await K.generateKeyPair(kind, p.comment ? comment : "", rsaUse));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const file = kind === "ed25519" ? "id_ed25519" : kind.startsWith("ec") ? "id_ecdsa" : "id_rsa";
  const outputs: BuilderOutput[] = !kp
    ? [{ label: "Keys", code: "", filename: "key.txt" }]
    : p.outputs.flatMap((o): BuilderOutput[] => {
        if (o === "ssh") return [
          { label: `${file}.pub`, code: kp.sshPublic, filename: `${file}.pub` },
          { label: file, code: kp.sshPrivate, filename: file },
        ];
        if (o === "pem") return [
          { label: "Public (PEM)", code: kp.publicPem, filename: "public.pem", type: "application/x-pem-file" },
          { label: "Private (PKCS#8)", code: kp.privatePem, filename: "private.pem", type: "application/x-pem-file" },
        ];
        if (o === "pkcs1") return kp.publicPkcs1 ? [
          { label: "Public (PKCS#1)", code: kp.publicPkcs1, filename: "public-rsa.pem", type: "application/x-pem-file" },
          { label: "Private (PKCS#1)", code: kp.privatePkcs1!, filename: "private-rsa.pem", type: "application/x-pem-file" },
        ] : [];
        return [
          { label: "Public JWK", code: json(kp.publicJwk), filename: "public.jwk.json", type: "application/json" },
          { label: "Private JWK", code: json(kp.privateJwk), filename: "private.jwk.json", type: "application/json" },
        ];
      });

  const sshOnly = p.outputs.length === 1 && p.outputs[0] === "ssh";
  return (
    <BuilderShell
      title="Key"
      controls={
        <>
          <Select<K.KeyKind> label="Type" value={kind} onChange={setKind} options={K.KEY_KINDS.filter((k) => p.kinds.includes(k.value) && (k.value !== "ed25519" || edOk)).map((k) => ({ ...k, label: k.value === "ed25519" ? `${k.label} (recommended)` : k.label }))} />
          {p.comment && <TextInput label="Comment" value={comment} onChange={setComment} hint="Shown after the public key, usually you@machine" />}
          {kind.startsWith("rsa") && !sshOnly && (
            <Segmented<K.RsaUse>
              label="For"
              value={rsaUse}
              onChange={setRsaUse}
              options={[
                { value: "sign", label: "Signing (RS256)" },
                { value: "pss", label: "Signing (PS256)" },
                { value: "encrypt", label: "Encryption (OAEP)" },
              ]}
            />
          )}
          <button type="button" className="btn btn-primary" onClick={generate} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />} {kp ? "Generate another" : "Generate key pair"}
          </button>
          {kp && <KeyValues mono rows={[["SHA256 fingerprint", kp.fingerprint]]} />}
          {kp && (
            <div className="flex flex-wrap gap-2">
              {outputs.map((o) => (
                <DownloadButton key={o.label} data={o.code} type={o.type} filename={o.filename} label={o.filename} />
              ))}
            </div>
          )}
          {sshOnly && kp && (
            <div className="space-y-1 text-[13px] leading-relaxed text-fg-muted">
              <p>Save both files in ~/.ssh, then restrict the private key:</p>
              <pre className="overflow-x-auto rounded-lg bg-sunken p-2.5 font-mono text-[12.5px] text-fg">{`chmod 600 ~/.ssh/${file}\nssh-add ~/.ssh/${file}`}</pre>
              <p>Add the .pub contents to GitHub under Settings → SSH and GPG keys, or append it to ~/.ssh/authorized_keys on a server.</p>
            </div>
          )}
        </>
      }
      outputs={outputs}
      warnings={error ? [error] : !kp ? ["Press Generate. Keys are made by your browser's WebCrypto and never leave this tab."] : undefined}
      ok={sshOnly ? "The private key has no passphrase. Add one with: ssh-keygen -p -f ~/.ssh/" + file : "Made in this tab. Keep the private key secret; share only the public one."}
    />
  );
}

const TEXT: Record<string, TextToolSpec<never>> = {
  "jwt-decoder": preset(decoderSpec),
  "jwt-inspect": preset(inspectSpec),
  "hash-generator": preset(hashSpec),
};

export default function CryptoTools({ tool }: { tool: ToolDef }) {
  const spec = TEXT[tool.slug];
  if (spec) return <TextShell spec={spec} />;
  if (tool.slug === "jwt-generator") return <JwtGenerator />;
  if (tool.slug === "totp-generator") return <Totp />;
  const kg = KEYGEN[tool.slug];
  return kg ? <KeyGen p={kg} /> : null;
}
