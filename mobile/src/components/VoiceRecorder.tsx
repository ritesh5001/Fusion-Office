import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { Download, ExternalLink, Mic, Pause, Play, Share2, Square } from "lucide-react-native";
import { C } from "@/theme";
import { formatBytes, keepOutput, openWithApp, saveToDevice, shareFile, type SavedFile } from "@/lib/files";
import { addRecent } from "@/lib/recents";
import * as haptics from "@/lib/haptics";
import type { ToolDef } from "@/lib/tools";
import { BackHeader, Screen } from "./Screen";
import { PressScale, T, ToolTile } from "./ui";

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

/**
 * The voice recorder, natively: it keeps recording with the screen off or in
 * another app (the website's version stops when the page is hidden). AAC in
 * .m4a, which plays everywhere; recordings are saved to Recent.
 */
export function VoiceRecorder({ tool }: { tool: ToolDef }) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 100);
  const [phase, setPhase] = useState<"idle" | "recording" | "paused" | "saving">("idle");
  const [takes, setTakes] = useState<SavedFile[]>([]);
  const busy = useRef(false);

  const live = phase === "recording" || phase === "paused";
  // Leaving the screen mid-recording keeps what was recorded.
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);
  useEffect(
    () => () => {
      if (liveRef.current) void recorder.stop().catch(() => {});
      void setAudioModeAsync({ allowsRecording: false, allowsBackgroundRecording: false }).catch(() => {});
    },
    [recorder],
  );

  const guard = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await fn();
    } catch (e) {
      setPhase("idle");
      Alert.alert("Recording didn't work", (e as Error).message || "Try again.");
    } finally {
      busy.current = false;
    }
  };

  const start = () =>
    guard(async () => {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) throw new Error("Microphone access is off. Turn it on for Fusion Office in your phone's Settings.");
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, allowsBackgroundRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      haptics.press();
      setPhase("recording");
    });

  const pause = () => (recorder.pause(), setPhase("paused"));
  const resume = () => (recorder.record(), setPhase("recording"));

  const stop = () =>
    guard(async () => {
      setPhase("saving");
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error("Nothing was recorded.");
      const saved = await keepOutput(uri, `recording-${stamp()}.m4a`, "audio/mp4", true);
      await addRecent(saved, tool.slug, tool.name);
      await setAudioModeAsync({ allowsRecording: false, allowsBackgroundRecording: false });
      haptics.success();
      setTakes((cur) => [saved, ...cur]);
      setPhase("idle");
    });

  // Metering is in dBFS (about -60 quiet to 0 loud).
  const level = live && phase === "recording" ? Math.max(0, Math.min(1, ((state.metering ?? -60) + 60) / 60)) : 0;

  return (
    <Screen tabs={false}>
      <BackHeader title={tool.name} />
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center", marginTop: 6 }}>
        <ToolTile tool={tool} size={48} />
        <T style={{ flex: 1, fontSize: 13.5, lineHeight: 19, color: C.fgMuted }}>Keeps recording with the screen off. Recordings stay on this phone.</T>
      </View>

      <View style={{ marginTop: 28, alignItems: "center", borderRadius: 24, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, paddingVertical: 28, paddingHorizontal: 20 }}>
        <T weight="display" accessibilityRole="timer" style={{ fontSize: 52, letterSpacing: -1, color: phase === "recording" ? C.fg : C.fgMuted, fontVariant: ["tabular-nums"] }}>
          {clock(live || phase === "saving" ? state.durationMillis : 0)}
        </T>
        <T style={{ marginTop: 4, fontSize: 13, color: C.fgMuted }}>{phase === "recording" ? "Recording" : phase === "paused" ? "Paused" : phase === "saving" ? "Saving…" : "Ready"}</T>
        <View accessibilityElementsHidden style={{ marginTop: 18, alignSelf: "stretch", height: 8, borderRadius: 4, backgroundColor: C.raised, overflow: "hidden" }}>
          <View style={{ width: `${Math.round(level * 100)}%`, height: 8, borderRadius: 4, backgroundColor: level > 0.9 ? C.danger : C.accent }} />
        </View>

        <View style={{ marginTop: 24, flexDirection: "row", alignItems: "center", gap: 22 }}>
          {live && (
            <PressScale onPress={phase === "recording" ? pause : resume} accessibilityLabel={phase === "recording" ? "Pause" : "Resume"} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}>
              {phase === "recording" ? <Pause size={22} color={C.fg} /> : <Play size={22} color={C.fg} />}
            </PressScale>
          )}
          <PressScale
            disabled={phase === "saving"}
            onPress={live ? stop : start}
            accessibilityLabel={live ? "Stop and save" : "Start recording"}
            style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: live ? C.danger : C.accent, alignItems: "center", justifyContent: "center", opacity: phase === "saving" ? 0.5 : 1 }}
          >
            {live ? <Square size={28} color="#fff" fill="#fff" /> : <Mic size={32} color={C.onAccent} />}
          </PressScale>
        </View>
      </View>

      {takes.length > 0 && (
        <View style={{ marginTop: 24, gap: 8 }}>
          <T weight="semibold" style={{ fontSize: 15 }}>Saved recordings</T>
          {takes.map((f) => (
            <Take key={f.uri} file={f} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Take({ file }: { file: SavedFile }) {
  const act = (fn: () => Promise<unknown>) => () => void fn().catch((e: Error) => Alert.alert("Couldn't do that", e.message));
  const btn = { width: 38, height: 38, borderRadius: 12, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: C.raised };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, padding: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="medium" numberOfLines={1} style={{ fontSize: 14 }}>{file.name}</T>
        <T style={{ fontSize: 12, color: C.fgMuted }}>{formatBytes(file.size)}</T>
      </View>
      <PressScale onPress={act(() => openWithApp(file))} accessibilityLabel={`Play ${file.name}`} style={btn}>
        <ExternalLink size={16} color={C.fg} />
      </PressScale>
      <PressScale onPress={act(() => shareFile(file))} accessibilityLabel={`Share ${file.name}`} style={btn}>
        <Share2 size={16} color={C.fg} />
      </PressScale>
      <PressScale
        onPress={act(async () => {
          const where = await saveToDevice(file);
          if (where) Alert.alert("Saved", `Saved to ${where}.`);
        })}
        accessibilityLabel={`Download ${file.name}`}
        style={btn}
      >
        <Download size={16} color={C.fg} />
      </PressScale>
    </View>
  );
}
