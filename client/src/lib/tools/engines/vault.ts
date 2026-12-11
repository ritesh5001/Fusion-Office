/**
 * Password encryption for text and files, with the browser's WebCrypto:
 * AES-256-GCM, key from the password by PBKDF2-SHA-256.
 *
 * File format ("Fusion vault", version 1), all integers big-endian:
 *
 *   offset  size  field
 *   0       4     magic "FOV1"
 *   4       1     kind: 1 = text, 2 = file
 *   5       4     PBKDF2 iterations
 *   9       16    salt
 *   25      12    AES-GCM nonce (IV)
 *   37      …     ciphertext, ending in the 16-byte GCM tag
 *
 * The 37-byte header is authenticated as GCM additional data, so changing any
 * of it makes decryption fail. For files, the plaintext is
 * [2-byte name length][UTF-8 name][file bytes], so the original name comes back.
 * Text is sent as "fov1:" + the container in URL-safe Base64.
 *
 * The cryptography comes from a backend: the browser's WebCrypto by default;
 * the mobile app plugs in its own (setVaultCrypto) so files open in both.
 */

const MAGIC = [0x46, 0x4f, 0x56, 0x31]; // "FOV1"
const HEADER = 37;
export const TEXT_PREFIX = "fov1:";
/** OWASP's 2023 figure for PBKDF2-HMAC-SHA256. */
export const DEFAULT_ITERATIONS = 600_000;
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 10_000_000;

export type VaultKind = "text" | "file";

export class VaultError extends Error {
  constructor(
    message: string,
    readonly reason: "password" | "format" | "kind",
  ) {
    super(message);
  }
}

/** What the vault needs: random bytes, and AES-256-GCM keyed by PBKDF2-SHA-256 of the password. */
export interface VaultCrypto {
  random(length: number): Uint8Array;
  /** Returns the ciphertext with the 16-byte GCM tag at the end. */
  encrypt(password: string, salt: Uint8Array, iterations: number, iv: Uint8Array, aad: Uint8Array, data: Uint8Array): Promise<Uint8Array>;
  /** Throws when the password is wrong or the data was changed. */
  decrypt(password: string, salt: Uint8Array, iterations: number, iv: Uint8Array, aad: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array>;
}

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("This browser can't encrypt: it needs a secure (https) page.");
  return s;
};

async function deriveKey(password: string, salt: Uint8Array, iterations: number, usage: KeyUsage) {
  const base = await subtle().importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, { name: "AES-GCM", length: 256 }, false, [usage]);
}

const buf = (b: Uint8Array) => b.slice() as Uint8Array<ArrayBuffer>;
export const webCrypto: VaultCrypto = {
  random: (n) => crypto.getRandomValues(new Uint8Array(n)),
  encrypt: async (pw, salt, it, iv, aad, data) =>
    new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: buf(iv), additionalData: buf(aad) }, await deriveKey(pw, salt, it, "encrypt"), buf(data))),
  decrypt: async (pw, salt, it, iv, aad, ct) =>
    new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: buf(iv), additionalData: buf(aad) }, await deriveKey(pw, salt, it, "decrypt"), buf(ct))),
};

let backend: VaultCrypto = webCrypto;
/** Swaps the cryptography (the mobile app uses native AES-GCM). */
export function setVaultCrypto(b: VaultCrypto) {
  backend = b;
}

/** Encrypt bytes into a vault container. */
export async function seal(data: Uint8Array, password: string, kind: VaultKind, iterations = DEFAULT_ITERATIONS): Promise<Uint8Array> {
  if (!password) throw new VaultError("Type a password.", "password");
  const salt = backend.random(16);
  const iv = backend.random(12);
  const header = new Uint8Array(HEADER);
  header.set(MAGIC, 0);
  header[4] = kind === "text" ? 1 : 2;
  new DataView(header.buffer).setUint32(5, iterations);
  header.set(salt, 9);
  header.set(iv, 25);
  const ct = await backend.encrypt(password, salt, iterations, iv, header, data);
  const out = new Uint8Array(HEADER + ct.length);
  out.set(header, 0);
  out.set(ct, HEADER);
  return out;
}

/** Read a container's header without the password. */
export function inspect(container: Uint8Array): { kind: VaultKind; iterations: number } | null {
  if (container.length < HEADER + 16 || !MAGIC.every((b, i) => container[i] === b)) return null;
  const k = container[4];
  if (k !== 1 && k !== 2) return null;
  const iterations = new DataView(container.buffer, container.byteOffset).getUint32(5);
  return { kind: k === 1 ? "text" : "file", iterations };
}

/** Decrypt a vault container. */
export async function open(container: Uint8Array, password: string): Promise<{ kind: VaultKind; data: Uint8Array }> {
  const info = inspect(container);
  if (!info) throw new VaultError("This isn't something encrypted with this tool (the start of the data doesn't match).", "format");
  if (info.iterations < MIN_ITERATIONS || info.iterations > MAX_ITERATIONS) throw new VaultError("The data's header is damaged.", "format");
  if (!password) throw new VaultError("Type the password.", "password");
  const header = container.subarray(0, HEADER);
  let data: Uint8Array;
  try {
    data = await backend.decrypt(password, container.slice(9, 25), info.iterations, container.slice(25, 37), header.slice(), container.subarray(HEADER));
  } catch {
    throw new VaultError("Wrong password, or the data was changed or cut short.", "password");
  }
  return { kind: info.kind, data };
}

// ── Text ────────────────────────────────────────────────────────────────

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array {
  const s = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encryptText(text: string, password: string, iterations = DEFAULT_ITERATIONS): Promise<string> {
  return TEXT_PREFIX + toBase64Url(await seal(new TextEncoder().encode(text), password, "text", iterations));
}

export async function decryptText(encoded: string, password: string): Promise<string> {
  const body = encoded.trim().replace(/^fov1:/i, "");
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(body);
  } catch {
    throw new VaultError("That isn't encrypted text from this tool: it should start with “fov1:”.", "format");
  }
  const { kind, data } = await open(bytes, password);
  if (kind !== "text") throw new VaultError("This is an encrypted file, not text. Use Decrypt file.", "kind");
  return new TextDecoder().decode(data);
}

// ── Files ───────────────────────────────────────────────────────────────

export const FILE_EXT = ".fov";

export async function encryptFile(name: string, data: Uint8Array, password: string, iterations = DEFAULT_ITERATIONS): Promise<Uint8Array> {
  const n = new TextEncoder().encode(name.slice(0, 255));
  const plain = new Uint8Array(2 + n.length + data.length);
  new DataView(plain.buffer).setUint16(0, n.length);
  plain.set(n, 2);
  plain.set(data, 2 + n.length);
  return seal(plain, password, "file", iterations);
}

export async function decryptFile(container: Uint8Array, password: string): Promise<{ name: string; data: Uint8Array }> {
  const { kind, data } = await open(container, password);
  if (kind !== "file") throw new VaultError("This holds encrypted text, not a file. Use Decrypt text.", "kind");
  const len = new DataView(data.buffer, data.byteOffset).getUint16(0);
  const name = new TextDecoder().decode(data.subarray(2, 2 + len)).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_") || "decrypted";
  return { name, data: data.slice(2 + len) };
}

/** Rough strength of a password, for a hint under the field (not a security guarantee). */
export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string; bits: number } {
  if (!pw) return { score: 0, label: "No password", bits: 0 };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  const unique = new Set(pw).size;
  // Repeats and short alphabets count for less than their length suggests.
  const bits = Math.round(Math.min(pw.length, unique * 1.5) * Math.log2(Math.max(pool, 2)));
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { score: score as 0 | 1 | 2 | 3 | 4, label: ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score], bits };
}
