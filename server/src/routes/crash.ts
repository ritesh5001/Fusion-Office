import { Router } from "express";
import { HttpError } from "../lib/http.js";

/**
 * Crash reports from the mobile app: what broke, where, and on which app
 * version and phone. No files, file contents or personal details; it's written
 * to the server log as one line ("[app-crash] {…}"), searchable in Render's logs.
 * Rate limited in app.ts.
 */
export const crash = Router();

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, max) : null);

/** Validates a report and keeps only the expected fields, trimmed. */
export function parseCrash(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const message = str(b.message, 500)?.trim();
  if (!message) throw new HttpError(400, "A crash report needs a message.");
  const kind = b.kind === "render" || b.kind === "fatal" || b.kind === "error" ? b.kind : "error";
  return {
    kind,
    message,
    name: str(b.name, 80),
    stack: str(b.stack, 4000),
    // Where it happened: an app route like /tool/merge-pdf, never a file path.
    route: typeof b.route === "string" && b.route.startsWith("/") ? b.route.slice(0, 120) : null,
    app: str(b.app, 20),
    build: str(b.build, 20),
    update: str(b.update, 60),
    platform: b.platform === "android" || b.platform === "ios" ? b.platform : null,
    os: str(b.os, 30),
    device: str(b.device, 60),
  };
}

crash.post("/", (req, res, next) => {
  try {
    const report = parseCrash(req.body);
    console.error(`[app-crash] ${JSON.stringify({ at: new Date().toISOString(), ...report })}`);
    res.status(202).json({ ok: true });
  } catch (err) {
    next(err);
  }
});
