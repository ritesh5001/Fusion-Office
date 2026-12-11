import express from "express";
import { authEnabled, authHandler, cloudEnabled, currentUser } from "./auth.js";
import { aiEnabled } from "./lib/ai.js";
import { documents } from "./routes/documents.js";
import { files } from "./routes/files.js";
import { convert } from "./routes/convert.js";
import { ai, speech } from "./routes/ai.js";
import { feedback } from "./routes/feedback.js";
import { crash } from "./routes/crash.js";
import { contact, stories } from "./routes/messages.js";
import { admin } from "./routes/admin.js";
import { testers } from "./routes/testers.js";
import { errorHandler, signedInWhenAvailable } from "./lib/http.js";
import { rateLimit } from "./lib/rateLimit.js";
import { corsPolicy, originGuard, securityHeaders } from "./lib/security.js";
import { turnstileEnabled, turnstileGuard, turnstileSiteKey } from "./lib/turnstile.js";

/**
 * @auth/express builds OAuth callback URLs from the raw Host header. Behind the
 * client's /api proxy that would be this server's own address, so present the
 * public address instead: AUTH_URL when set, else the proxy's X-Forwarded-Host.
 */
/**
 * AUTH_URL as a URL, or null when unset or malformed (for example pasted with
 * quotes around it). A bad value is reported once instead of failing every request.
 */
export function publicAuthUrl(raw = process.env.AUTH_URL): URL | null {
  const value = raw?.trim().replace(/^["']|["']$/g, "");
  if (!value) return null;
  try {
    return new URL(value);
  } catch {
    if (!warnedAuthUrl) console.error(`[config] AUTH_URL is not a valid URL (${JSON.stringify(raw)}); ignoring it. Use e.g. https://your-site/api/auth`);
    warnedAuthUrl = true;
    return null;
  }
}
let warnedAuthUrl = false;

const usePublicHost: express.RequestHandler = (req, _res, next) => {
  const publicUrl = publicAuthUrl();
  const host = publicUrl?.host ?? req.get("x-forwarded-host")?.split(",")[0].trim();
  if (host) req.headers.host = host;
  if (publicUrl) req.headers["x-forwarded-proto"] = publicUrl.protocol.replace(":", "");
  next();
};

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Requests arrive through the client's /api proxy (or a load balancer).
  app.set("trust proxy", true);
  // Before everything: sign-in and session lookup must agree on host/protocol
  // (cookie names differ between http and https).
  app.use(usePublicHost);

  app.use(securityHeaders);
  // CORS for browsers calling the API directly (NEXT_PUBLIC_API_URL). Through
  // the client's /api proxy requests are same-origin and CORS never applies.
  app.use(corsPolicy());

  // Auth.js parses its own request bodies. Mount on the plain prefix: it derives
  // its base path from Express's mount path, so a wildcard route would break it.
  app.use("/api/auth", authHandler);

  // Editor state can include embedded images (data URLs), hence the limit.
  app.use(express.json({ limit: process.env.JSON_LIMIT ?? "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  /** What the client needs to decide which cloud features to show. */
  app.get("/api/config", async (req, res, next) => {
    try {
      const user = cloudEnabled || authEnabled ? await currentUser(req) : null;
      res.json({
        authEnabled,
        cloudEnabled,
        aiEnabled,
        // Cloudflare Turnstile site key when server work requires a human check.
        turnstileSiteKey: turnstileEnabled ? turnstileSiteKey : null,
        user: user ? { name: user.name ?? null, email: user.email ?? null, image: user.image ?? null } : null,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/documents", originGuard(), documents);
  app.use("/api/files", files);
  // Heavy work (LibreOffice, headless Chrome): origin-checked, rate limited per IP,
  // and (when configured) a Cloudflare Turnstile check so bots can't drive it.
  // The AI, voice, feedback and admin-login routes below get the same check.
  app.use(
    "/api/convert",
    originGuard(),
    rateLimit({ name: "convert", windowMs: 10 * 60_000, max: Number(process.env.CONVERT_RATE_LIMIT) || 40 }),
    turnstileGuard(),
    convert,
  );
  // Natural voice for PDF to Audio: one request per sentence, so its own, larger allowance.
  app.use(
    "/api/ai/speak",
    originGuard(),
    rateLimit({ name: "speak", windowMs: 60 * 60_000, max: Number(process.env.SPEAK_RATE_LIMIT) || 600 }),
    turnstileGuard(),
    signedInWhenAvailable,
    speech,
  );
  app.use(
    "/api/ai",
    originGuard(),
    rateLimit({ name: "ai", windowMs: 60 * 60_000, max: Number(process.env.AI_RATE_LIMIT) || 20 }),
    turnstileGuard(),
    signedInWhenAvailable,
    ai,
  );

  // Feedback form: origin-checked, at most 6 submissions an hour per IP.
  app.use("/api/feedback", originGuard(), rateLimit({ name: "feedback", windowMs: 60 * 60_000, max: Number(process.env.FEEDBACK_RATE_LIMIT) || 6 }), turnstileGuard(), feedback);
  // Contact form and pay-it-forward stories: same protections, a thank-you email when an address is given.
  app.use("/api/contact", originGuard(), rateLimit({ name: "contact", windowMs: 60 * 60_000, max: Number(process.env.CONTACT_RATE_LIMIT) || 6 }), turnstileGuard(), contact);
  app.use("/api/stories", originGuard(), rateLimit({ name: "stories", windowMs: 60 * 60_000, max: Number(process.env.STORY_RATE_LIMIT) || 6 }), turnstileGuard(), stories);
  // Crash reports from the mobile app (no Origin header): logged, at most 30 an hour per IP.
  app.use("/api/crash", originGuard(), rateLimit({ name: "crash", windowMs: 60 * 60_000, max: Number(process.env.CRASH_RATE_LIMIT) || 30 }), crash);
  // Early testers: public list and photos for the app; invite-only sign-up (protected inside the router).
  app.use("/api/testers", testers);
  // Password guessing on the admin login needs a solved human check too.
  app.use("/api/admin/login", turnstileGuard());
  // Admin panel (feedback inbox). Responses are private and never cached.
  app.use(
    "/api/admin",
    originGuard(),
    (_req, res, next) => {
      res.set("Cache-Control", "no-store");
      next();
    },
    admin,
  );

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);
  return app;
}
