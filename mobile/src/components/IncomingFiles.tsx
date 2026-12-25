import { useEffect } from "react";
import { Platform } from "react-native";
import { router, useRootNavigationState } from "expo-router";
import { useSession } from "@/lib/session";
import { toPicked } from "@/lib/files";
import { onIncoming, takeIncoming } from "../../modules/fo-downloads";

/**
 * Files opened with Fusion Office from a file manager, WhatsApp, Gmail, Drive…
 * ("Open with" or "Share"). Android hands them over at launch, or while the
 * app is open; they are copied into the app's cache and shown on /open, which
 * opens a single file in the viewer straight away.
 *
 * At a cold start the file arrives before the screens exist. Going to /open
 * then throws (and used to be swallowed, leaving you on Home), so wait until
 * the navigator is ready, and retry a moment later if it still refuses.
 */
export function IncomingFiles() {
  const { receive } = useSession();
  const ready = !!useRootNavigationState()?.key;
  useEffect(() => {
    if (Platform.OS !== "android" || !ready) return;
    let live = true;
    const show = (tries = 0) => {
      if (!live) return;
      try {
        router.push("/open");
      } catch {
        if (tries < 20) setTimeout(() => show(tries + 1), 150);
      }
    };
    const check = () =>
      takeIncoming()
        .then((files) => {
          if (!live || !files.length) return;
          // The guessed type is better than "application/octet-stream" from some apps.
          receive(files.map((f) => toPicked(f.uri, f.name, f.size, f.mimeType === "application/octet-stream" ? null : f.mimeType)));
          show();
        })
        .catch((err) => console.warn("[open with] could not read the file", err));
    check();
    const sub = onIncoming(check);
    return () => {
      live = false;
      sub.remove();
    };
  }, [receive, ready]);
  return null;
}
