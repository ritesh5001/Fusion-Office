import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./tools";

/**
 * Crash reports: when the app breaks, it sends what broke and where (the error,
 * its stack, the screen, app version and phone model) to our server's log.
 * Never files, file names typed in a tool, or anything personal. Can be turned
 * off in Settings.
 */
const KEY = "fo-crash-reports";
let enabled = true;
void AsyncStorage.getItem(KEY).then((v) => void (enabled = v !== "off")).catch(() => {});

export const crashReportsOn = async () => (await AsyncStorage.getItem(KEY).catch(() => null)) !== "off";
export async function setCrashReports(on: boolean) {
  enabled = on;
  await AsyncStorage.setItem(KEY, on ? "on" : "off").catch(() => {});
}

/** The current screen, set by the root layout (an app route like /tool/merge-pdf). */
let route: string | null = null;
export const setCrashRoute = (r: string) => void (route = r);

const sent = new Set<string>();

export function reportCrash(error: unknown, kind: "render" | "fatal" | "error") {
  if (!enabled || __DEV__) return;
  const e = error instanceof Error ? error : new Error(String(error));
  // One report per distinct error per session.
  const key = `${kind}:${e.message}`;
  if (sent.has(key) || sent.size > 20) return;
  sent.add(key);
  const consts = Platform.constants as { Model?: string; Release?: string };
  const body = {
    kind,
    name: e.name,
    message: e.message,
    stack: e.stack,
    route,
    app: Constants.expoConfig?.version ?? null,
    update: Updates.updateId ?? (Updates.isEmbeddedLaunch ? "embedded" : null),
    platform: Platform.OS,
    os: String(consts.Release ?? Platform.Version),
    device: consts.Model ?? null,
  };
  void fetch(`${API_URL}/api/crash`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
}

/** Uncaught JS errors (outside rendering): reported, then handled as before. */
type Handler = (error: unknown, isFatal?: boolean) => void;
const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } };
if (g.ErrorUtils) {
  const previous = g.ErrorUtils.getGlobalHandler();
  g.ErrorUtils.setGlobalHandler((error, isFatal) => {
    reportCrash(error, isFatal ? "fatal" : "error");
    previous(error, isFatal);
  });
}
