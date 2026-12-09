"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Value = string | number | boolean;

/** Read `#a=1&b=x` into a copy of `defaults`, keeping each field's type. Unknown or invalid fields keep their default. */
export function parseHash<T extends Record<string, Value>>(hash: string, defaults: T): T {
  const out: Record<string, Value> = { ...defaults };
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  for (const [k, d] of Object.entries(defaults)) {
    const raw = params.get(k);
    if (raw === null) continue;
    if (typeof d === "number") {
      const n = Number(raw);
      if (Number.isFinite(n)) out[k] = n;
    } else if (typeof d === "boolean") out[k] = raw === "1" || raw === "true";
    else out[k] = raw;
  }
  return out as T;
}

/** Only the fields that differ from the defaults, so a fresh page has a clean address. */
export function formatHash<T extends Record<string, Value>>(state: T, defaults: T): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v !== defaults[k]) params.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  const s = params.toString();
  return s ? `#${s}` : "";
}

/**
 * State mirrored into the address bar's #fragment, so a calculation can be
 * bookmarked or shared as a link. The fragment never reaches the server.
 * The first render uses the defaults (it matches the static HTML); the link's
 * values are applied right after.
 */
export function useHashState<T extends Record<string, Value>>(defaults: T) {
  const [state, setState] = useState<T>(defaults);
  const base = useRef(defaults);
  const loaded = useRef(false);

  useEffect(() => {
    setState(parseHash(window.location.hash, base.current));
    loaded.current = true;
    const onHash = () => setState(parseHash(window.location.hash, base.current));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const next = formatHash(state, base.current);
    if (next !== window.location.hash && !(next === "" && window.location.hash === "")) {
      history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}${next}`);
    }
  }, [state]);

  const set = useCallback((patch: Partial<T>) => setState((s) => ({ ...s, ...patch })), []);
  const reset = useCallback(() => setState(base.current), []);
  return [state, set, reset] as const;
}
