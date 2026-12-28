import { createHash } from "node:crypto";

/**
 * SHA-256 of a 128-bit random admin path. It keeps the panel reachable when a server is
 * set up without ADMIN_PATH; the path itself can't be worked out from this (the repo is public).
 */
const ADMIN_PATH_SHA256 = "de415d14abd76bd4ba539c4563f9c253fefed288fb745d2faaf3d8013d83c904";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Whether this is the admin panel's secret path: ADMIN_PATH from the environment, or the hashed one above. */
export function isAdminPath(pathname: string) {
  const requested = sha256(pathname.replace(/\/$/, ""));
  const fromEnv = (process.env.ADMIN_PATH ?? "").trim().replace(/^\/+|\/+$/g, "");
  return requested === ADMIN_PATH_SHA256 || (!!fromEnv && requested === sha256(`/${fromEnv}`));
}
