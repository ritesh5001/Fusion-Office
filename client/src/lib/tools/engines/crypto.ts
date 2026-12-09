/**
 * Hashes, HMAC, JWT (decode, verify, sign), TOTP and key pairs, on the
 * browser's Web Crypto. MD5 is plain JS (lib/tools/hash.ts). Keys are made
 * and used on the device; nothing leaves the page.
 */
import { md5 } from "@/lib/tools/hash";

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => {
  if (!globalThis.crypto?.subtle) throw new Error("This browser doesn't offer Web Crypto here. Open the page over https in a current browser.");
  return globalThis.crypto.subtle;
};
const buf = (b: Uint8Array) => b as unknown as BufferSource;

// ── Bytes ────────────────────────────────────────────────────────────────

export const toHex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (s: string) => {
  const clean = s.replace(/^0x/i, "").replace(/[\s:]/g, "");
  if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) throw new Error("That isn't valid hex.");
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
};

export function toBase64(b: ArrayBuffer | Uint8Array): string {
  const bytes = new Uint8Array(b);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  try {
    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("That isn't valid Base64.");
  }
}
export const toB64Url = (b: ArrayBuffer | Uint8Array) => toBase64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const b64UrlText = (s: string) => toB64Url(enc.encode(s));

// ── Hashes ───────────────────────────────────────────────────────────────

export type HashAlgo = "MD5" | "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";
export const HASH_ALGOS: HashAlgo[] = ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512"];

export async function digest(algo: HashAlgo, data: Uint8Array): Promise<Uint8Array> {
  if (algo === "MD5") return fromHex(md5(data));
  return new Uint8Array(await subtle().digest(algo, buf(data)));
}

const BLOCK: Record<HashAlgo, number> = { MD5: 64, "SHA-1": 64, "SHA-256": 64, "SHA-384": 128, "SHA-512": 128 };

export async function hmac(algo: HashAlgo, key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  if (algo !== "MD5") {
    const k = await subtle().importKey("raw", buf(key.length ? key : new Uint8Array(1)), { name: "HMAC", hash: algo }, false, ["sign"]);
    // An empty key is allowed by HMAC but not by importKey; a single zero byte pads to the same block.
    return new Uint8Array(await subtle().sign("HMAC", k, buf(data)));
  }
  // HMAC-MD5 (RFC 2104), since Web Crypto has no MD5.
  const size = BLOCK.MD5;
  let k = key.length > size ? await digest("MD5", key) : key;
  const padded = new Uint8Array(size);
  padded.set(k);
  k = padded;
  const ipad = k.map((b) => b ^ 0x36);
  const opad = k.map((b) => b ^ 0x5c);
  const inner = await digest("MD5", concat(ipad, data));
  return digest("MD5", concat(opad, inner));
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export type KeyEncoding = "utf8" | "hex" | "base64";
export const keyBytes = (key: string, e: KeyEncoding) => (e === "hex" ? fromHex(key) : e === "base64" ? fromBase64(key) : enc.encode(key));

// ── JWT ──────────────────────────────────────────────────────────────────

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: unknown;
  /** The payload when it isn't JSON (rare: JWS with a text body). */
  payloadText: string;
  signature: string;
  signingInput: string;
  parts: [string, string, string];
}

export function decodeJwt(token: string): DecodedJwt {
  const t = token.trim().replace(/^Bearer\s+/i, "");
  const parts = t.split(".");
  if (parts.length === 5) throw new Error("This is an encrypted JWT (JWE, five parts). Its contents can only be read with the recipient's key.");
  if (parts.length !== 3) throw new Error(`A JWT has three parts separated by dots; this has ${parts.length}.`);
  let header: Record<string, unknown>;
  try {
    header = JSON.parse(dec.decode(fromBase64(parts[0])));
  } catch {
    throw new Error("The first part (header) isn't Base64URL-encoded JSON.");
  }
  let payloadText = "";
  let payload: unknown;
  try {
    payloadText = dec.decode(fromBase64(parts[1]));
  } catch {
    throw new Error("The second part (payload) isn't valid Base64URL.");
  }
  try {
    payload = JSON.parse(payloadText);
  } catch {
    payload = undefined;
  }
  return { header, payload, payloadText, signature: parts[2], signingInput: `${parts[0]}.${parts[1]}`, parts: parts as [string, string, string] };
}

export const CLAIMS: Record<string, string> = {
  iss: "Issuer: who made the token",
  sub: "Subject: who the token is about (usually a user ID)",
  aud: "Audience: who the token is meant for",
  exp: "Expires at",
  nbf: "Not valid before",
  iat: "Issued at",
  jti: "Token ID (to stop replays)",
  azp: "Authorised party (the client that asked for it)",
  scope: "Permissions granted",
  scp: "Permissions granted",
  nonce: "Nonce (ties the token to a sign-in request)",
  auth_time: "When the user signed in",
  sid: "Session ID",
  name: "Full name",
  email: "Email address",
  email_verified: "Email is verified",
  roles: "Roles",
  tid: "Tenant ID (Microsoft)",
  oid: "Object ID (Microsoft)",
  client_id: "Client ID",
};

export const TIME_CLAIMS = ["exp", "nbf", "iat", "auth_time", "updated_at"];

export interface TimeCheck {
  state: "valid" | "expired" | "not-yet" | "no-exp";
  message: string;
}

export function checkTimes(payload: unknown, now: number, leewaySec = 0): TimeCheck {
  const p = (payload ?? {}) as Record<string, unknown>;
  const s = now / 1000;
  const exp = typeof p.exp === "number" ? p.exp : null;
  const nbf = typeof p.nbf === "number" ? p.nbf : null;
  if (nbf !== null && s + leewaySec < nbf) return { state: "not-yet", message: `Not valid until ${new Date(nbf * 1000).toLocaleString()} (${rel(nbf - s)} from now).` };
  if (exp !== null && s - leewaySec >= exp) return { state: "expired", message: `Expired ${rel(s - exp)} ago, on ${new Date(exp * 1000).toLocaleString()}.` };
  if (exp !== null) return { state: "valid", message: `Valid for another ${rel(exp - s)}, until ${new Date(exp * 1000).toLocaleString()}.` };
  return { state: "no-exp", message: "No exp claim: this token never expires on its own." };
}

export function rel(sec: number): string {
  const a = Math.abs(sec);
  if (a < 90) return `${Math.round(a)} seconds`;
  if (a < 5400) return `${Math.round(a / 60)} minutes`;
  if (a < 129600) return `${Math.round(a / 3600)} hours`;
  if (a < 86400 * 60) return `${Math.round(a / 86400)} days`;
  if (a < 86400 * 730) return `${Math.round(a / (86400 * 30.44))} months`;
  return `${Math.round(a / (86400 * 365.25))} years`;
}

export type JwtAlg = "HS256" | "HS384" | "HS512" | "RS256" | "RS384" | "RS512" | "PS256" | "PS384" | "PS512" | "ES256" | "ES384" | "ES512" | "EdDSA";
export const JWT_ALGS: JwtAlg[] = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"];
export const isHmac = (a: string) => a.startsWith("HS");

const HASH_OF = (a: string) => `SHA-${a.slice(2)}` as "SHA-256" | "SHA-384" | "SHA-512";
const CURVE_OF: Record<string, string> = { ES256: "P-256", ES384: "P-384", ES512: "P-521" };

function algParams(alg: string): { importAlg: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams; signAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams } {
  if (alg.startsWith("RS")) return { importAlg: { name: "RSASSA-PKCS1-v1_5", hash: HASH_OF(alg) }, signAlg: { name: "RSASSA-PKCS1-v1_5" } };
  if (alg.startsWith("PS")) return { importAlg: { name: "RSA-PSS", hash: HASH_OF(alg) }, signAlg: { name: "RSA-PSS", saltLength: Number(alg.slice(2)) / 8 } };
  if (alg.startsWith("ES")) return { importAlg: { name: "ECDSA", namedCurve: CURVE_OF[alg] }, signAlg: { name: "ECDSA", hash: HASH_OF(alg) } };
  if (alg === "EdDSA") return { importAlg: { name: "Ed25519" }, signAlg: { name: "Ed25519" } };
  throw new Error(`The ${alg} algorithm isn't supported here.`);
}

// ── PEM and DER ──────────────────────────────────────────────────────────

export function pemBody(pem: string): { label: string; der: Uint8Array } {
  const m = pem.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
  if (!m) throw new Error("Paste a PEM key that starts with -----BEGIN … KEY-----.");
  return { label: m[1], der: fromBase64(m[2].replace(/^[A-Za-z-]+:.*$/gm, "")) };
}

export const toPem = (label: string, der: ArrayBuffer | Uint8Array) => `-----BEGIN ${label}-----\n${toBase64(der).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;

const derLen = (n: number) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : n < 0x10000 ? [0x82, n >> 8, n & 0xff] : [0x83, n >> 16, (n >> 8) & 0xff, n & 0xff]);
const tlv = (tag: number, body: Uint8Array) => concat(new Uint8Array([tag, ...derLen(body.length)]), body);
const derInt = (b: Uint8Array) => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const v = b.subarray(i);
  return tlv(0x02, v[0] & 0x80 ? concat(new Uint8Array([0]), v) : v);
};
const RSA_ALG_ID = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);

/** PKCS#1 ("BEGIN RSA … KEY") → SPKI / PKCS#8, which Web Crypto imports. */
const pkcs1ToSpki = (der: Uint8Array) => tlv(0x30, concat(RSA_ALG_ID, tlv(0x03, concat(new Uint8Array([0]), der))));
const pkcs1ToPkcs8 = (der: Uint8Array) => tlv(0x30, concat(new Uint8Array([0x02, 0x01, 0x00]), RSA_ALG_ID, tlv(0x04, der)));

/** PKCS#1 RSA keys from a JWK. */
export function rsaPkcs1(jwk: JsonWebKey, priv: boolean): Uint8Array {
  const f = (k: keyof JsonWebKey) => derInt(fromBase64(String(jwk[k])));
  if (!priv) return tlv(0x30, concat(f("n"), f("e")));
  return tlv(0x30, concat(new Uint8Array([0x02, 0x01, 0x00]), f("n"), f("e"), f("d"), f("p"), f("q"), f("dp"), f("dq"), f("qi")));
}

/** Imports a verification or signing key: an HMAC secret, PEM (SPKI, PKCS#8, PKCS#1) or a JWK. */
export async function importJwtKey(alg: string, key: string, use: "verify" | "sign", secretEncoding: KeyEncoding = "utf8"): Promise<CryptoKey> {
  if (isHmac(alg)) {
    const raw = keyBytes(key, secretEncoding);
    if (!raw.length) throw new Error("Enter the secret.");
    return subtle().importKey("raw", buf(raw), { name: "HMAC", hash: HASH_OF(alg) }, false, [use]);
  }
  const { importAlg } = algParams(alg);
  const k = key.trim();
  if (k.startsWith("{")) {
    let jwk: JsonWebKey & { keys?: JsonWebKey[] };
    try {
      jwk = JSON.parse(k);
    } catch {
      throw new Error("The key looks like JSON but doesn't parse as a JWK.");
    }
    const one = jwk.keys ? jwk.keys[0] : jwk;
    if (!one) throw new Error("This key set has no keys.");
    const { alg: _a, key_ops: _o, use: _u, ...clean } = one as JsonWebKey & { use?: string };
    return subtle().importKey("jwk", clean, importAlg, false, [use]);
  }
  const { label, der } = pemBody(k);
  try {
    if (label === "PUBLIC KEY") return await subtle().importKey("spki", buf(der), importAlg, false, [use]);
    if (label === "PRIVATE KEY") return await subtle().importKey("pkcs8", buf(der), importAlg, false, [use]);
    if (label === "RSA PUBLIC KEY") return await subtle().importKey("spki", buf(pkcs1ToSpki(der)), importAlg, false, [use]);
    if (label === "RSA PRIVATE KEY") return await subtle().importKey("pkcs8", buf(pkcs1ToPkcs8(der)), importAlg, false, [use]);
  } catch (e) {
    throw new Error(`This ${label.toLowerCase()} doesn't fit ${alg}${e instanceof Error && e.message ? ` (${e.message})` : ""}. Check the algorithm matches the key type.`);
  }
  if (label === "CERTIFICATE") throw new Error("Paste the public key, not the certificate. Get it with: openssl x509 -pubkey -noout -in cert.pem");
  if (label === "EC PRIVATE KEY") throw new Error("Convert this SEC1 key to PKCS#8 first: openssl pkcs8 -topk8 -nocrypt -in key.pem");
  throw new Error(`Unsupported key type: ${label}.`);
}

export async function verifyJwt(token: string, key: string, secretEncoding: KeyEncoding = "utf8"): Promise<{ valid: boolean; alg: string }> {
  const d = decodeJwt(token);
  const alg = String(d.header.alg ?? "");
  if (alg === "none") throw new Error('This token says alg "none": it has no signature, so anyone could have written it. Never accept these.');
  if (!JWT_ALGS.includes(alg as JwtAlg)) throw new Error(`The ${alg || "missing"} algorithm isn't supported here.`);
  const k = await importJwtKey(alg, key, "verify", secretEncoding);
  const sig = fromBase64(d.signature);
  const data = enc.encode(d.signingInput);
  const valid = isHmac(alg) ? await subtle().verify("HMAC", k, buf(sig), buf(data)) : await subtle().verify(algParams(alg).signAlg, k, buf(sig), buf(data));
  return { valid, alg };
}

export async function signJwt(header: Record<string, unknown>, payload: unknown, key: string, secretEncoding: KeyEncoding = "utf8"): Promise<string> {
  const alg = String(header.alg ?? "");
  if (!JWT_ALGS.includes(alg as JwtAlg)) throw new Error(`Choose an algorithm (${alg || "none"} isn't supported).`);
  const input = `${b64UrlText(JSON.stringify(header))}.${b64UrlText(typeof payload === "string" ? payload : JSON.stringify(payload))}`;
  const k = await importJwtKey(alg, key, "sign", secretEncoding);
  const sig = isHmac(alg) ? await subtle().sign("HMAC", k, buf(enc.encode(input))) : await subtle().sign(algParams(alg).signAlg, k, buf(enc.encode(input)));
  return `${input}.${toB64Url(sig)}`;
}

// ── TOTP / HOTP (RFC 6238 / 4226) ────────────────────────────────────────

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(s: string): Uint8Array {
  const clean = s.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  if (!clean) throw new Error("Enter the secret key.");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const v = B32.indexOf(c);
    if (v < 0) throw new Error(`"${c}" isn't a Base32 character. Secrets use A–Z and 2–7.`);
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function base32Encode(b: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const x of b) {
    value = (value << 8) | x;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export type OtpHash = "SHA-1" | "SHA-256" | "SHA-512";

export async function hotp(secret: Uint8Array, counter: number, digits = 6, hash: OtpHash = "SHA-1"): Promise<string> {
  const msg = new Uint8Array(8);
  const view = new DataView(msg.buffer);
  view.setUint32(0, Math.floor(counter / 2 ** 32));
  view.setUint32(4, counter >>> 0);
  const mac = await hmac(hash, secret, msg);
  const off = mac[mac.length - 1] & 0x0f;
  const code = (((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3]) % 10 ** digits;
  return String(code).padStart(digits, "0");
}

export async function totp(secret: Uint8Array, now: number, o: { digits?: number; period?: number; hash?: OtpHash } = {}) {
  const period = o.period ?? 30;
  const counter = Math.floor(now / 1000 / period);
  return { code: await hotp(secret, counter, o.digits ?? 6, o.hash ?? "SHA-1"), counter, remaining: period - ((now / 1000) % period) };
}

export interface OtpAuth {
  secret: string;
  issuer: string;
  account: string;
  digits: number;
  period: number;
  hash: OtpHash;
}

export function parseOtpAuth(uri: string): OtpAuth {
  let u: URL;
  try {
    u = new URL(uri.trim());
  } catch {
    throw new Error("That isn't an otpauth:// link.");
  }
  if (u.protocol !== "otpauth:") throw new Error("That isn't an otpauth:// link.");
  if (u.hostname !== "totp" && !u.pathname.startsWith("//totp")) throw new Error("Only time-based (totp) links are supported, not counter-based (hotp).");
  const label = decodeURIComponent(u.pathname.replace(/^\/+(totp\/)?/, ""));
  const [issuerFromLabel, account] = label.includes(":") ? label.split(/:(.*)/s) : ["", label];
  const algo = (u.searchParams.get("algorithm") ?? "SHA1").toUpperCase().replace("SHA", "SHA-") as OtpHash;
  return {
    secret: u.searchParams.get("secret") ?? "",
    issuer: u.searchParams.get("issuer") ?? issuerFromLabel,
    account: account ?? "",
    digits: Number(u.searchParams.get("digits") ?? 6),
    period: Number(u.searchParams.get("period") ?? 30),
    hash: (["SHA-1", "SHA-256", "SHA-512"] as const).includes(algo) ? algo : "SHA-1",
  };
}

export function otpAuthUri(o: OtpAuth): string {
  const label = encodeURIComponent(o.issuer ? `${o.issuer}:${o.account}` : o.account).replace(/%3A/, ":");
  const p = new URLSearchParams({ secret: o.secret.replace(/\s/g, "").toUpperCase() });
  if (o.issuer) p.set("issuer", o.issuer);
  if (o.hash !== "SHA-1") p.set("algorithm", o.hash.replace("-", ""));
  if (o.digits !== 6) p.set("digits", String(o.digits));
  if (o.period !== 30) p.set("period", String(o.period));
  return `otpauth://totp/${label}?${p}`;
}

// ── Key pairs ────────────────────────────────────────────────────────────

export type KeyKind = "rsa-2048" | "rsa-3072" | "rsa-4096" | "ec-p256" | "ec-p384" | "ec-p521" | "ed25519";
export const KEY_KINDS: { value: KeyKind; label: string }[] = [
  { value: "ed25519", label: "Ed25519" },
  { value: "ec-p256", label: "ECDSA P-256" },
  { value: "ec-p384", label: "ECDSA P-384" },
  { value: "ec-p521", label: "ECDSA P-521" },
  { value: "rsa-2048", label: "RSA 2048" },
  { value: "rsa-3072", label: "RSA 3072" },
  { value: "rsa-4096", label: "RSA 4096" },
];

export type RsaUse = "sign" | "pss" | "encrypt";

export interface KeyPair {
  kind: KeyKind;
  publicPem: string;
  privatePem: string;
  /** PKCS#1 forms, for RSA only. */
  publicPkcs1?: string;
  privatePkcs1?: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  sshPublic: string;
  sshPrivate: string;
  fingerprint: string;
}

export const ed25519Supported = async () => {
  try {
    await subtle().generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
    return true;
  } catch {
    return false;
  }
};

export async function generateKeyPair(kind: KeyKind, comment = "", rsaUse: RsaUse = "sign"): Promise<KeyPair> {
  const s = subtle();
  let params: RsaHashedKeyGenParams | EcKeyGenParams | { name: "Ed25519" };
  let usages: KeyUsage[] = ["sign", "verify"];
  if (kind.startsWith("rsa")) {
    params = { name: rsaUse === "encrypt" ? "RSA-OAEP" : rsaUse === "pss" ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", modulusLength: Number(kind.slice(4)), publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
    if (rsaUse === "encrypt") usages = ["encrypt", "decrypt"];
  } else if (kind.startsWith("ec")) params = { name: "ECDSA", namedCurve: `P-${kind.slice(4)}` };
  else params = { name: "Ed25519" };
  let pair: CryptoKeyPair;
  try {
    pair = (await s.generateKey(params as AlgorithmIdentifier, true, usages)) as CryptoKeyPair;
  } catch {
    throw new Error(kind === "ed25519" ? "This browser can't make Ed25519 keys yet. Update it, or choose ECDSA P-256." : "This browser couldn't make that key.");
  }
  const [spki, pkcs8, publicJwk, privateJwk] = await Promise.all([s.exportKey("spki", pair.publicKey), s.exportKey("pkcs8", pair.privateKey), s.exportKey("jwk", pair.publicKey), s.exportKey("jwk", pair.privateKey)]);
  const out: KeyPair = {
    kind,
    publicPem: toPem("PUBLIC KEY", spki),
    privatePem: toPem("PRIVATE KEY", pkcs8),
    publicJwk,
    privateJwk,
    sshPublic: "",
    sshPrivate: "",
    fingerprint: "",
  };
  if (kind.startsWith("rsa")) {
    out.publicPkcs1 = toPem("RSA PUBLIC KEY", rsaPkcs1(publicJwk, false));
    out.privatePkcs1 = toPem("RSA PRIVATE KEY", rsaPkcs1(privateJwk, true));
  }
  const ssh = openSsh(kind, privateJwk, comment);
  out.sshPublic = ssh.publicLine;
  out.sshPrivate = ssh.privatePem;
  out.fingerprint = `SHA256:${toBase64(await digest("SHA-256", ssh.blob)).replace(/=+$/, "")}`;
  return out;
}

// OpenSSH wire format: uint32 length + bytes, mpint for big numbers.
const u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
const sshString = (b: Uint8Array | string) => {
  const bytes = typeof b === "string" ? enc.encode(b) : b;
  return concat(u32(bytes.length), bytes);
};
const mpint = (b: Uint8Array) => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const v = b.subarray(i);
  return sshString(v[0] & 0x80 ? concat(new Uint8Array([0]), v) : v);
};

const SSH_EC: Record<string, { name: string; curve: string }> = {
  "P-256": { name: "ecdsa-sha2-nistp256", curve: "nistp256" },
  "P-384": { name: "ecdsa-sha2-nistp384", curve: "nistp384" },
  "P-521": { name: "ecdsa-sha2-nistp521", curve: "nistp521" },
};

/** OpenSSH public key line and unencrypted "OPENSSH PRIVATE KEY" from a private JWK. */
export function openSsh(kind: KeyKind, jwk: JsonWebKey, comment: string): { publicLine: string; privatePem: string; blob: Uint8Array } {
  const b = (k: keyof JsonWebKey) => fromBase64(String(jwk[k]));
  let type: string;
  let pub: Uint8Array;
  let privFields: Uint8Array;
  if (kind.startsWith("rsa")) {
    type = "ssh-rsa";
    pub = concat(sshString(type), mpint(b("e")), mpint(b("n")));
    privFields = concat(sshString(type), mpint(b("n")), mpint(b("e")), mpint(b("d")), mpint(b("qi")), mpint(b("p")), mpint(b("q")));
  } else if (kind.startsWith("ec")) {
    const c = SSH_EC[String(jwk.crv)];
    type = c.name;
    const q = concat(new Uint8Array([4]), b("x"), b("y"));
    pub = concat(sshString(type), sshString(c.curve), sshString(q));
    privFields = concat(sshString(type), sshString(c.curve), sshString(q), mpint(b("d")));
  } else {
    type = "ssh-ed25519";
    const x = b("x");
    pub = concat(sshString(type), sshString(x));
    privFields = concat(sshString(type), sshString(x), sshString(concat(b("d"), x)));
  }
  const check = crypto.getRandomValues(new Uint8Array(4));
  let priv = concat(check, check, privFields, sshString(comment));
  // Pad to the cipher block size (8 for "none") with 1, 2, 3, …
  const pad = (8 - (priv.length % 8)) % 8;
  priv = concat(priv, Uint8Array.from({ length: pad }, (_, i) => i + 1));
  const body = concat(enc.encode("openssh-key-v1\0"), sshString("none"), sshString("none"), sshString(new Uint8Array(0)), u32(1), sshString(pub), sshString(priv));
  const privatePem = `-----BEGIN OPENSSH PRIVATE KEY-----\n${toBase64(body).match(/.{1,70}/g)!.join("\n")}\n-----END OPENSSH PRIVATE KEY-----\n`;
  return { publicLine: `${type} ${toBase64(pub)}${comment ? ` ${comment}` : ""}`, privatePem, blob: pub };
}
