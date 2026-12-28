import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { HttpError } from "./http.js";

/**
 * Admin sessions for the feedback panel. There is one admin password
 * (ADMIN_PASSWORD); signing in sets an httpOnly cookie holding a signed expiry,
 * so no session table is needed. Changing the password signs everyone out.
 */
export const ADMIN_COOKIE = "fo_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;

export const adminEnabled = () => !!process.env.ADMIN_PASSWORD;

const key = () => {
  const base = process.env.ADMIN_SECRET || process.env.AUTH_SECRET || "";
  // Tie sessions to the password, so changing it invalidates every session.
  return createHash("sha256").update(`${base}:${process.env.ADMIN_PASSWORD ?? ""}`).digest();
};

const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url");

const equal = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function checkPassword(given: unknown) {
  const real = process.env.ADMIN_PASSWORD ?? "";
  if (!real || typeof given !== "string") return false;
  // Compare digests so the comparison takes the same time whatever the length.
  return timingSafeEqual(createHash("sha256").update(given).digest(), createHash("sha256").update(real).digest());
}

export function createToken(now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ exp: now + SESSION_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string | undefined, now = Date.now()) {
  if (!token || !adminEnabled()) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !equal(sig, sign(payload))) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp: number };
    return typeof exp === "number" && exp > now;
  } catch {
    return false;
  }
}

const readCookie = (req: Request, name: string) =>
  (req.headers.cookie ?? "")
    .split(";")
    .map((c) => c.trim().split("="))
    .find(([k]) => k === name)?.[1];

const secure = (req: Request) => req.protocol === "https" || req.get("x-forwarded-proto")?.split(",")[0].trim() === "https";

export function setAdminCookie(req: Request, res: Response) {
  res.cookie(ADMIN_COOKIE, createToken(), { httpOnly: true, sameSite: "strict", secure: secure(req), path: "/api/admin", maxAge: SESSION_MS });
}

export function clearAdminCookie(req: Request, res: Response) {
  res.clearCookie(ADMIN_COOKIE, { httpOnly: true, sameSite: "strict", secure: secure(req), path: "/api/admin" });
}

/**
 * Guessing protection for sign-in. The panel's address is public, so wrong passwords are
 * counted per visitor and for the whole site: rotating or faking IP addresses doesn't help.
 * A browser that has signed in before has its own allowance, so an attacker using up the
 * site-wide one can't lock the owner out.
 */
const DEVICE_COOKIE = "fo_admin_device";
const DEVICE_MS = 180 * 24 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_VISITOR = 5;
const MAX_SITE_WIDE = 50;
const failures = new Map<string, { count: number; reset: number }>();

const readDevice = (req: Request) => {
  const [id, sig] = (readCookie(req, DEVICE_COOKIE) ?? "").split(".");
  // "device:" keeps this signature from ever being valid as a session.
  return id && sig && equal(sig, sign(`device:${id}`)) ? id : null;
};

/** Marks this browser as one the admin has signed in from. */
export function setDeviceCookie(req: Request, res: Response) {
  const id = readDevice(req) ?? randomBytes(16).toString("base64url");
  res.cookie(DEVICE_COOKIE, `${id}.${sign(`device:${id}`)}`, { httpOnly: true, sameSite: "strict", secure: secure(req), path: "/api/admin", maxAge: DEVICE_MS });
}

/** The allowances a sign-in attempt counts against: [key, most wrong passwords per window]. */
function allowances(req: Request): [string, number][] {
  const device = readDevice(req);
  if (device) return [[`device:${device}`, MAX_PER_VISITOR]];
  // Cloudflare sets cf-connecting-ip itself; X-Forwarded-For can be made up by the visitor.
  return [[`ip:${req.get("cf-connecting-ip") ?? req.ip ?? "unknown"}`, MAX_PER_VISITOR], ["site", MAX_SITE_WIDE]];
}

/** Seconds until this visitor may try a password again; 0 when they may now. */
export function loginWait(req: Request, now = Date.now()) {
  let wait = 0;
  for (const [k, max] of allowances(req)) {
    const f = failures.get(k);
    if (f && f.reset > now && f.count >= max) wait = Math.max(wait, Math.ceil((f.reset - now) / 1000));
  }
  return wait;
}

export function recordFailedLogin(req: Request, now = Date.now()) {
  for (const [k, f] of failures) if (f.reset <= now) failures.delete(k);
  for (const [k] of allowances(req)) {
    const f = failures.get(k);
    if (f) f.count++;
    else failures.set(k, { count: 1, reset: now + WINDOW_MS });
  }
}

export const isAdmin = (req: Request) => verifyToken(readCookie(req, ADMIN_COOKIE));

/** Rejects requests without a valid admin session. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!adminEnabled()) return next(new HttpError(503, "The admin panel is not configured (set ADMIN_PASSWORD)."));
  if (!isAdmin(req)) return next(new HttpError(401, "Please sign in."));
  next();
};
