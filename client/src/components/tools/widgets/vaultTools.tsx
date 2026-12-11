"use client";

/**
 * Encrypt and decrypt text and files with a password (AES-256-GCM, key from
 * PBKDF2-SHA-256), in the browser. The format is documented in engines/vault.ts.
 */
import { useMemo, useState } from "react";
import { FileLock2, FileKey2, Lock, Unlock } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { DEFAULT_ITERATIONS, FILE_EXT, decryptFile, decryptText, encryptFile, encryptText, inspect, passwordStrength } from "@/lib/tools/engines/vault";
import { downloadFile, formatBytes, zipFiles, type ToolFile } from "@/lib/tools/files";
import { Segmented, TextArea, TextInput, Toggle } from "../controls";
import { CopyButton, DownloadButton, Panel } from "../shells/parts";
import { ErrorNote, MediaDrop, Note, Working } from "./mediaKit";
import { cn } from "@/lib/cn";

const STRENGTH_COLOUR = ["bg-red-500", "bg-orange-500", "bg-amber-400", "bg-emerald-500", "bg-emerald-400"];

function Strength({ password }: { password: string }) {
  const s = passwordStrength(password);
  if (!password) return null;
  return (
    <div className="space-y-1" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < Math.max(1, s.score) ? STRENGTH_COLOUR[s.score] : "bg-line")} />
        ))}
      </div>
      <p className="text-[12px] text-fg-muted">
        {s.label} · about {s.bits} bits{s.score < 2 ? ". Use a longer password or a few random words." : ""}
      </p>
    </div>
  );
}

type Rounds = "standard" | "strong";
const ROUNDS: Record<Rounds, number> = { standard: DEFAULT_ITERATIONS, strong: 2_000_000 };

function PasswordFields({ password, setPassword, confirm, setConfirm, rounds, setRounds, show, setShow }: { password: string; setPassword: (v: string) => void; confirm: string; setConfirm: (v: string) => void; rounds: Rounds; setRounds: (r: Rounds) => void; show: boolean; setShow: (v: boolean) => void }) {
  return (
    <div className="space-y-4">
      <TextInput label="Password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={setPassword} />
      <Strength password={password} />
      <TextInput label="Repeat the password" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={setConfirm} />
      <Toggle label="Show password" checked={show} onChange={setShow} />
      <Segmented
        label="Key stretching"
        value={rounds}
        onChange={setRounds}
        options={[
          { value: "standard", label: "Standard", hint: "600,000 rounds" },
          { value: "strong", label: "Stronger", hint: "2 million, slower" },
        ]}
      />
      <Note>There is no way to recover a forgotten password: not by us, not by anyone. Keep it somewhere safe.</Note>
    </div>
  );
}

const pwProblem = (password: string, confirm: string) => (!password ? "Type a password." : password !== confirm ? "The two passwords don't match." : null);

// ── Text ────────────────────────────────────────────────────────────────

function EncryptText() {
  const [text, setText] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [rounds, setRounds] = useState<Rounds>("standard");
  const [show, setShow] = useState(false);
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    const p = !text ? "Type the text to encrypt." : pwProblem(password, confirm);
    if (p) return setError(p);
    setError("");
    setBusy(true);
    try {
      setOut(await encryptText(text, password, ROUNDS[rounds]));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Text" bodyClassName="space-y-4">
        <TextArea label="Text to encrypt" value={text} onChange={(v) => (setText(v), setOut(""))} rows={8} placeholder="A message, notes, a recovery code…" />
        {busy && <Working label="Encrypting…" />}
        {error && <ErrorNote>{error}</ErrorNote>}
        {out && (
          <div className="space-y-2">
            <TextArea label="Encrypted text" value={out} onChange={() => undefined} rows={5} />
            <div className="flex flex-wrap gap-2">
              <CopyButton text={out} />
              <DownloadButton data={out} filename="encrypted.txt" />
            </div>
            <Note>Send this and share the password another way (a call, in person). Anyone with both can read it, with Decrypt text here or any copy of this page.</Note>
          </div>
        )}
      </Panel>
      <Panel title="Password" bodyClassName="space-y-4">
        <PasswordFields {...{ password, setPassword, confirm, setConfirm, rounds, setRounds, show, setShow }} />
        <button type="button" className="btn btn-primary w-full" onClick={run} disabled={busy}>
          <Lock className="h-4 w-4" aria-hidden="true" /> Encrypt text
        </button>
      </Panel>
    </div>
  );
}

function DecryptText() {
  const [cipher, setCipher] = useState("");
  const [password, setPassword] = useState("");
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    if (!cipher.trim()) return setError("Paste the encrypted text first.");
    setError("");
    setBusy(true);
    setOut(null);
    try {
      setOut(await decryptText(cipher, password));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Encrypted text" bodyClassName="space-y-4">
        <TextArea label="Paste the text that starts with fov1:" value={cipher} onChange={(v) => (setCipher(v), setOut(null))} rows={6} placeholder="fov1:…" />
        {busy && <Working label="Decrypting…" />}
        {error && <ErrorNote>{error}</ErrorNote>}
        {out !== null && (
          <div className="space-y-2">
            <TextArea label="Decrypted text" value={out} onChange={() => undefined} rows={8} />
            <div className="flex flex-wrap gap-2">
              <CopyButton text={out} />
              <DownloadButton data={out} filename="decrypted.txt" />
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Password" bodyClassName="space-y-4">
        <TextInput label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
        <button type="button" className="btn btn-primary w-full" onClick={run} disabled={busy}>
          <Unlock className="h-4 w-4" aria-hidden="true" /> Decrypt text
        </button>
        <Note>Decryption happens in your browser; the password and the text aren&apos;t sent anywhere.</Note>
      </Panel>
    </div>
  );
}

// ── Files ───────────────────────────────────────────────────────────────

const MAX = 512 * 1024 * 1024;

function EncryptFile() {
  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [rounds, setRounds] = useState<Rounds>("standard");
  const [show, setShow] = useState(false);
  const [out, setOut] = useState<ToolFile[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const total = useMemo(() => files.reduce((s, f) => s + f.size, 0), [files]);

  const run = async () => {
    const p = !files.length ? "Add a file first." : pwProblem(password, confirm);
    if (p) return setError(p);
    if (files.some((f) => f.size > MAX)) return setError("Files over 512 MB are too big to encrypt in a browser tab.");
    setError("");
    setOut([]);
    const done: ToolFile[] = [];
    try {
      for (const [i, f] of files.entries()) {
        setBusy(`Encrypting ${files.length > 1 ? `${i + 1} of ${files.length}` : f.name}…`);
        done.push({ name: `${f.name}${FILE_EXT}`, bytes: await encryptFile(f.name, new Uint8Array(await f.arrayBuffer()), password, ROUNDS[rounds]), type: "application/octet-stream" });
      }
      setOut(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Files" bodyClassName="space-y-4">
        <MediaDrop accept="*/*" multiple onFiles={(f) => (setFiles((cur) => [...cur, ...f]), setOut([]))} label="Choose files" hint="Any kind of file. Each one is encrypted on its own, and its name is hidden inside." icon={<FileLock2 className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} compact={files.length > 0} />
        {files.length > 0 && (
          <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate text-fg">{f.name}</span>
                <span className="text-fg-muted">{formatBytes(f.size)}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setFiles((cur) => cur.filter((_, k) => k !== i)), setOut([]))} aria-label={`Remove ${f.name}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {busy && <Working label={busy} />}
        {error && <ErrorNote>{error}</ErrorNote>}
        {out.length > 0 && (
          <div className="space-y-2 rounded-xl bg-emerald-500/[0.07] p-3 ring-1 ring-emerald-400/30">
            <p className="text-[13px] text-fg">
              {out.length === 1 ? `${out[0].name} is ready (${formatBytes(out[0].bytes.length)}).` : `${out.length} encrypted files, ${formatBytes(out.reduce((s, f) => s + f.bytes.length, 0))}.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {out.length === 1 ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadFile(out[0])}>
                  Download {out[0].name}
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadFile(zipFiles(out, "encrypted-files.zip"))}>
                  Download all as ZIP
                </button>
              )}
            </div>
          </div>
        )}
        {files.length > 0 && <p className="text-[12px] text-fg-subtle">{files.length} file{files.length === 1 ? "" : "s"}, {formatBytes(total)}</p>}
      </Panel>
      <Panel title="Password" bodyClassName="space-y-4">
        <PasswordFields {...{ password, setPassword, confirm, setConfirm, rounds, setRounds, show, setShow }} />
        <button type="button" className="btn btn-primary w-full" onClick={run} disabled={!!busy}>
          <Lock className="h-4 w-4" aria-hidden="true" /> Encrypt {files.length > 1 ? `${files.length} files` : "file"}
        </button>
      </Panel>
    </div>
  );
}

function DecryptFile() {
  const [files, setFiles] = useState<File[]>([]);
  const [password, setPassword] = useState("");
  const [out, setOut] = useState<ToolFile[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async () => {
    if (!files.length) return setError("Add an encrypted .fov file first.");
    setError("");
    setOut([]);
    const done: ToolFile[] = [];
    try {
      for (const [i, f] of files.entries()) {
        setBusy(`Decrypting ${files.length > 1 ? `${i + 1} of ${files.length}` : f.name}…`);
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (!inspect(bytes)) throw new Error(`${f.name} wasn't encrypted with this tool.`);
        const r = await decryptFile(bytes, password);
        done.push({ name: r.name, bytes: r.data, type: "application/octet-stream" });
      }
      setOut(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel title="Encrypted files" bodyClassName="space-y-4">
        <MediaDrop accept=".fov,application/octet-stream" multiple onFiles={(f) => (setFiles((cur) => [...cur, ...f]), setOut([]))} label="Choose .fov files" hint="Files made with Encrypt file. The original name comes back when you decrypt." icon={<FileKey2 className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} compact={files.length > 0} />
        {files.length > 0 && (
          <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate text-fg">{f.name}</span>
                <span className="text-fg-muted">{formatBytes(f.size)}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setFiles((cur) => cur.filter((_, k) => k !== i)), setOut([]))} aria-label={`Remove ${f.name}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {busy && <Working label={busy} />}
        {error && <ErrorNote>{error}</ErrorNote>}
        {out.length > 0 && (
          <div className="space-y-2 rounded-xl bg-emerald-500/[0.07] p-3 ring-1 ring-emerald-400/30">
            <ul className="space-y-1 text-[13px]">
              {out.map((f) => (
                <li key={f.name} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-fg">{f.name}</span>
                  <span className="text-fg-muted">{formatBytes(f.bytes.length)}</span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadFile(f)}>
                    Download
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
      <Panel title="Password" bodyClassName="space-y-4">
        <TextInput label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
        <button type="button" className="btn btn-primary w-full" onClick={run} disabled={!!busy}>
          <Unlock className="h-4 w-4" aria-hidden="true" /> Decrypt
        </button>
        <Note>A wrong password and a damaged file look the same: AES-GCM refuses both rather than giving garbled output.</Note>
      </Panel>
    </div>
  );
}

export default function VaultTools({ tool }: { tool: ToolDef }) {
  switch (tool.slug) {
    case "encrypt-text":
      return <EncryptText />;
    case "decrypt-text":
      return <DecryptText />;
    case "encrypt-file":
      return <EncryptFile />;
    case "decrypt-file":
      return <DecryptFile />;
    default:
      return null;
  }
}
