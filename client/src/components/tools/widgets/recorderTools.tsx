"use client";

/**
 * Screen, webcam and voice recorders. MediaRecorder records in the browser;
 * recordings are kept in memory on this page until you download them and are
 * never uploaded.
 */
import { useEffect, useRef, useState } from "react";
import { Circle, Download, Mic, Monitor, Pause, Play, Square, SwitchCamera, Trash2, Video } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { formatBytes } from "@/lib/tools/files";
import { timeLabel } from "@/lib/tools/engines/audio";
import { decodeAudio, encodeAudio, type AudioFormat } from "@/lib/media/audioIo";
import { LiveShell, useWakeLock } from "../shells/LiveShell";
import { Segmented, Select, Toggle } from "../controls";
import { cn } from "@/lib/cn";
import { ErrorNote, Note, Working, useFrame } from "./mediaKit";

// ── Recording ───────────────────────────────────────────────────────────────

interface Take {
  id: number;
  url: string;
  blob: Blob;
  seconds: number;
  at: number;
  ext: string;
}

/** The first container/codec this browser records, most compatible first. */
function pickMime(kind: "video" | "audio"): { mime: string; ext: string } {
  const list =
    kind === "video"
      ? ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
      : ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  const mime = typeof MediaRecorder !== "undefined" ? (list.find((m) => MediaRecorder.isTypeSupported(m)) ?? "") : "";
  const ext = mime.includes("mp4") ? (kind === "audio" ? "m4a" : "mp4") : mime.includes("ogg") ? "ogg" : "webm";
  return { mime, ext };
}

let takeSeq = 0;

function useRecorder(kind: "video" | "audio") {
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clock = useRef({ started: 0, paused: 0, pausedAt: 0 });
  const [state, setState] = useState<"idle" | "recording" | "paused">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const takesRef = useRef(takes);
  takesRef.current = takes;
  useEffect(() => () => takesRef.current.forEach((t) => URL.revokeObjectURL(t.url)), []);
  useFrame(state === "recording", () => {
    const c = clock.current;
    setElapsed((performance.now() - c.started - c.paused) / 1000);
  });
  const start = (stream: MediaStream, bitrate?: number) => {
    const { mime, ext } = pickMime(kind);
    chunks.current = [];
    const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), ...(bitrate ? (kind === "video" ? { videoBitsPerSecond: bitrate } : { audioBitsPerSecond: bitrate }) : {}) });
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      const blob = new Blob(chunks.current, { type: r.mimeType || mime || (kind === "video" ? "video/webm" : "audio/webm") });
      const c = clock.current;
      const seconds = (performance.now() - c.started - c.paused - (c.pausedAt ? performance.now() - c.pausedAt : 0)) / 1000;
      setTakes((cur) => [{ id: ++takeSeq, url: URL.createObjectURL(blob), blob, seconds, at: Date.now(), ext }, ...cur]);
      setState("idle");
      setElapsed(0);
    };
    r.start(1000);
    rec.current = r;
    clock.current = { started: performance.now(), paused: 0, pausedAt: 0 };
    setState("recording");
  };
  return {
    state,
    elapsed,
    takes,
    start,
    stop: () => rec.current?.state !== "inactive" && rec.current?.stop(),
    pause: () => {
      if (rec.current?.state !== "recording") return;
      rec.current.pause();
      clock.current.pausedAt = performance.now();
      setState("paused");
    },
    resume: () => {
      if (rec.current?.state !== "paused") return;
      rec.current.resume();
      clock.current.paused += performance.now() - clock.current.pausedAt;
      clock.current.pausedAt = 0;
      setState("recording");
    },
    remove: (t: Take) => {
      URL.revokeObjectURL(t.url);
      setTakes((cur) => cur.filter((x) => x !== t));
    },
  };
}

type Rec = ReturnType<typeof useRecorder>;

const stamp = (at: number) => new Date(at).toISOString().slice(0, 19).replace(/[T:]/g, "-");

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function RecControls({ rec, ready, onStart, onStop, label }: { rec: Rec; ready: boolean; onStart: () => void; onStop?: () => void; label: string }) {
  if (rec.state === "idle")
    return (
      <button type="button" className="btn btn-primary btn-lg" onClick={onStart} disabled={!ready}>
        <Circle className="h-4 w-4 fill-red-500 text-red-500" aria-hidden="true" /> {label}
      </button>
    );
  return (
    <>
      <button
        type="button"
        className="btn btn-primary btn-lg"
        onClick={() => {
          rec.stop();
          onStop?.();
        }}
      >
        <Square className="h-4 w-4" aria-hidden="true" /> Stop
      </button>
      {rec.state === "recording" ? (
        <button type="button" className="btn btn-secondary" onClick={rec.pause}>
          <Pause className="h-4 w-4" aria-hidden="true" /> Pause
        </button>
      ) : (
        <button type="button" className="btn btn-secondary" onClick={rec.resume}>
          <Play className="h-4 w-4" aria-hidden="true" /> Resume
        </button>
      )}
    </>
  );
}

function RecBadge({ rec }: { rec: Rec }) {
  if (rec.state === "idle") return null;
  return (
    <span className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 font-mono text-[13px] text-white">
      <span className={cn("h-2.5 w-2.5 rounded-full bg-red-500", rec.state === "recording" && "animate-pulse")} aria-hidden="true" />
      {rec.state === "paused" ? "Paused " : ""}
      {timeLabel(rec.elapsed)}
    </span>
  );
}

function VideoTakes({ rec, name }: { rec: Rec; name: string }) {
  if (!rec.takes.length) return <p className="text-[13px] text-fg-muted">Recordings appear here. They stay on this page until you download them.</p>;
  return (
    <ul className="space-y-3">
      {rec.takes.map((t) => (
        <li key={t.id} className="overflow-hidden rounded-lg bg-sunken ring-1 ring-line">
          <video src={t.url} controls playsInline className="aspect-video w-full bg-black" aria-label={`Recording from ${new Date(t.at).toLocaleTimeString()}`} />
          <div className="flex items-center justify-between gap-2 px-2.5 py-2">
            <span className="text-[12px] text-fg-muted">
              {timeLabel(t.seconds)} · {formatBytes(t.blob.size)} · {t.ext.toUpperCase()}
            </span>
            <span className="flex gap-1">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => save(t.blob, `${name}-${stamp(t.at)}.${t.ext}`)}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Save
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => rec.remove(t)} aria-label="Delete recording">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const stopAll = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

const permissionError = (e: unknown, what: string) => {
  const name = (e as Error).name;
  if (name === "NotAllowedError") return `${what} access was blocked or cancelled. Allow it for this site (in the address bar) and try again.`;
  if (name === "NotFoundError") return `No ${what.toLowerCase()} was found on this device.`;
  if (name === "NotReadableError") return `The ${what.toLowerCase()} is in use by another app.`;
  return `The ${what.toLowerCase()} couldn't be started.`;
};

// ── Screen recorder ─────────────────────────────────────────────────────────

function ScreenRecorder() {
  const rec = useRecorder("video");
  const preview = useRef<HTMLVideoElement>(null);
  const streams = useRef<{ screen: MediaStream | null; mic: MediaStream | null; mix: AudioContext | null }>({ screen: null, mic: null, mix: null });
  const [mic, setMic] = useState(true);
  const [system, setSystem] = useState(true);
  const [fps, setFps] = useState(30);
  const [quality, setQuality] = useState(5_000_000);
  const [countdown, setCountdown] = useState(3);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  useWakeLock(rec.state !== "idle");
  const supported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  const cleanup = () => {
    const s = streams.current;
    stopAll(s.screen);
    stopAll(s.mic);
    s.mix?.close().catch(() => {});
    streams.current = { screen: null, mic: null, mix: null };
    if (preview.current) preview.current.srcObject = null;
    setLive(false);
  };
  useEffect(() => () => cleanup(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = async () => {
    setError("");
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: fps } }, audio: system });
      let micStream: MediaStream | null = null;
      if (mic) micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null);
      const s = streams.current;
      s.screen = screen;
      s.mic = micStream;
      // Mix screen sound and microphone into one track (a recording keeps only one audio track).
      const audioTracks = [...screen.getAudioTracks(), ...(micStream?.getAudioTracks() ?? [])];
      let audio: MediaStreamTrack[] = audioTracks;
      if (audioTracks.length > 1) {
        const ctx = new AudioContext();
        const dest = ctx.createMediaStreamDestination();
        for (const t of audioTracks) ctx.createMediaStreamSource(new MediaStream([t])).connect(dest);
        s.mix = ctx;
        audio = dest.stream.getAudioTracks();
      }
      const out = new MediaStream([...screen.getVideoTracks(), ...audio]);
      if (preview.current) {
        preview.current.srcObject = screen;
        preview.current.play().catch(() => {});
      }
      setLive(true);
      // "Stop sharing" in the browser's bar ends the recording.
      screen.getVideoTracks()[0].addEventListener("ended", () => {
        rec.stop();
        cleanup();
      });
      let n = countdown;
      if (n) {
        setCount(n);
        await new Promise<void>((done) => {
          const t = setInterval(() => {
            n -= 1;
            setCount(n);
            if (n <= 0) {
              clearInterval(t);
              done();
            }
          }, 1000);
        });
      }
      if (!streams.current.screen) return;
      rec.start(out, quality);
    } catch (e) {
      cleanup();
      setError(permissionError(e, "Screen"));
    }
  };

  return (
    <LiveShell
      display={
        <div className="relative w-full max-w-[760px] overflow-hidden rounded-2xl bg-black ring-1 ring-line">
          <video ref={preview} muted playsInline className="aspect-video w-full object-contain" aria-label="Screen preview" />
          {!live && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Monitor className="h-10 w-10 text-fg-subtle" aria-hidden="true" />
              <p className="max-w-[46ch] text-[14px] text-fg-muted">{supported ? "Your browser will ask which screen, window or tab to share. The recording is made on this device and never uploaded." : "This browser can't record the screen. Use Chrome, Edge or Firefox on a computer."}</p>
            </div>
          )}
          {count > 0 && <div className="absolute inset-0 flex items-center justify-center bg-black/40 font-display text-[120px] font-bold text-white">{count}</div>}
          <RecBadge rec={rec} />
        </div>
      }
      controls={<RecControls rec={rec} ready={supported && count === 0} onStart={begin} onStop={cleanup} label="Start recording" />}
      sideTitle={rec.takes.length ? `Recordings (${rec.takes.length})` : "Settings"}
      side={
        <div className="space-y-5">
          {error && <ErrorNote>{error}</ErrorNote>}
          {rec.state === "idle" && (
            <>
              <Toggle label="Microphone" hint="Your voice over the recording" checked={mic} onChange={setMic} />
              <Toggle label="Screen and tab sound" hint="Chrome and Edge: tick “Share audio” when choosing. Whole-screen sound works on Windows; on a Mac, share a tab." checked={system} onChange={setSystem} />
              <Segmented label="Frame rate" value={fps} onChange={setFps} options={[{ value: 15, label: "15 fps", hint: "Slides, smallest" }, { value: 30, label: "30 fps" }, { value: 60, label: "60 fps", hint: "Smooth motion" }]} />
              <Segmented label="Quality" value={quality} onChange={setQuality} options={[{ value: 2_500_000, label: "Standard" }, { value: 5_000_000, label: "High" }, { value: 12_000_000, label: "Best" }]} />
              <Segmented label="Countdown" value={countdown} onChange={setCountdown} options={[{ value: 0, label: "None" }, { value: 3, label: "3 s" }, { value: 5, label: "5 s" }]} />
            </>
          )}
          <VideoTakes rec={rec} name="screen-recording" />
          <Note>Saved as {pickMime("video").ext.toUpperCase()}. To trim or convert it, use Trim Video or Video Converter.</Note>
        </div>
      }
    />
  );
}

// ── Webcam recorder ─────────────────────────────────────────────────────────

function WebcamRecorder() {
  const rec = useRecorder("video");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [res, setRes] = useState<"720" | "1080">("720");
  const [mic, setMic] = useState(true);
  const [mirror, setMirror] = useState(true);
  useWakeLock(rec.state !== "idle");

  const stop = () => {
    stopAll(stream.current);
    stream.current = null;
    setOn(false);
  };
  const start = async (mode = facing, r = res, withMic = mic) => {
    setError("");
    stop();
    if (!navigator.mediaDevices?.getUserMedia) return setError("This browser can't use a camera here. Open the page over https in Chrome, Edge, Firefox or Safari.");
    try {
      const size = r === "1080" ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, ...size }, audio: withMic ? { echoCancellation: true, noiseSuppression: true } : false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setOn(true);
    } catch (e) {
      setError(permissionError(e, "Camera"));
    }
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <LiveShell
      display={
        <div className="relative w-full max-w-[760px] overflow-hidden rounded-2xl bg-black ring-1 ring-line">
          <video ref={video} playsInline muted className="aspect-video w-full object-cover" style={{ transform: mirror && facing === "user" ? "scaleX(-1)" : undefined }} aria-label="Camera preview" />
          {!on && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Video className="h-10 w-10 text-fg-subtle" aria-hidden="true" />
              <p className="max-w-[44ch] text-[14px] text-fg-muted">{error || "Your browser will ask to use the camera and microphone. Nothing is uploaded."}</p>
            </div>
          )}
          <RecBadge rec={rec} />
        </div>
      }
      controls={
        on ? (
          <>
            <RecControls rec={rec} ready={on} onStart={() => stream.current && rec.start(stream.current, res === "1080" ? 8_000_000 : 4_000_000)} label="Record" />
            {rec.state === "idle" && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const next = facing === "user" ? "environment" : "user";
                    setFacing(next);
                    start(next);
                  }}
                >
                  <SwitchCamera className="h-4 w-4" aria-hidden="true" /> Switch camera
                </button>
                <button type="button" className="btn btn-ghost" onClick={stop}>
                  Turn off camera
                </button>
              </>
            )}
          </>
        ) : (
          <button type="button" className="btn btn-primary btn-lg" onClick={() => start()}>
            <Video className="h-4 w-4" aria-hidden="true" /> Turn on camera
          </button>
        )
      }
      sideTitle={rec.takes.length ? `Recordings (${rec.takes.length})` : "Settings"}
      side={
        <div className="space-y-5">
          {error && on && <ErrorNote>{error}</ErrorNote>}
          {rec.state === "idle" && (
            <>
              <Segmented
                label="Resolution"
                value={res}
                onChange={(r) => {
                  setRes(r);
                  if (on) start(facing, r);
                }}
                options={[{ value: "720", label: "720p HD" }, { value: "1080", label: "1080p Full HD" }]}
              />
              <Toggle
                label="Record sound"
                checked={mic}
                onChange={(m) => {
                  setMic(m);
                  if (on) start(facing, res, m);
                }}
              />
              <Toggle label="Mirror the preview" hint="Only the preview: the recording shows you as others see you" checked={mirror} onChange={setMirror} />
            </>
          )}
          <VideoTakes rec={rec} name="webcam" />
        </div>
      }
    />
  );
}

// ── Voice recorder ──────────────────────────────────────────────────────────

function VoiceRecorder() {
  const rec = useRecorder("audio");
  const stream = useRef<MediaStream | null>(null);
  const meter = useRef<{ ctx: AudioContext; an: AnalyserNode; buf: Float32Array<ArrayBuffer> } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [device, setDevice] = useState("");
  const [clean, setClean] = useState(true);
  const [level, setLevel] = useState(0);
  const [format, setFormat] = useState<AudioFormat>("mp3");
  const [converting, setConverting] = useState(0);
  const history = useRef<number[]>([]);
  useWakeLock(rec.state !== "idle");

  const close = () => {
    stopAll(stream.current);
    stream.current = null;
    meter.current?.ctx.close().catch(() => {});
    meter.current = null;
  };
  useEffect(() => () => close(), []);

  const begin = async () => {
    setError("");
    close();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: device ? { exact: device } : undefined, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean } });
      stream.current = s;
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      ctx.createMediaStreamSource(s).connect(an);
      meter.current = { ctx, an, buf: new Float32Array(an.fftSize) };
      history.current = [];
      navigator.mediaDevices.enumerateDevices().then((d) => setDevices(d.filter((x) => x.kind === "audioinput" && x.deviceId)));
      rec.start(s, 128000);
    } catch (e) {
      setError(permissionError(e, "Microphone"));
    }
  };

  useFrame(rec.state !== "idle", () => {
    const m = meter.current;
    const c = canvas.current;
    if (!m) return;
    m.an.getFloatTimeDomainData(m.buf);
    let peak = 0;
    for (const v of m.buf) peak = Math.max(peak, Math.abs(v));
    setLevel(peak);
    if (rec.state === "recording") history.current.push(peak);
    if (!c) return;
    const W = c.clientWidth, H = c.clientHeight;
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#8f7bff";
    const hist = history.current.slice(-Math.floor(W / 3));
    hist.forEach((p, i) => {
      const h = Math.max(2, Math.sqrt(p) * H * 0.9);
      ctx.fillRect(W - (hist.length - i) * 3, (H - h) / 2, 2, h);
    });
  });

  const convert = async (t: Take) => {
    setConverting(t.id);
    setError("");
    try {
      const { pcm } = await decodeAudio(t.blob);
      const enc = await encodeAudio(pcm, format, 128);
      save(new Blob([enc.bytes as Uint8Array<ArrayBuffer>], { type: enc.type }), `voice-${stamp(t.at)}.${enc.ext}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConverting(0);
    }
  };
  const db = level > 0 ? 20 * Math.log10(level) : -Infinity;

  return (
    <LiveShell
      display={
        <div className="w-full max-w-[640px] space-y-5 text-center">
          <p className="font-display text-[clamp(44px,9vw,80px)] font-bold leading-none tabular-nums text-fg">{timeLabel(rec.elapsed)}</p>
          <canvas ref={canvas} className="h-24 w-full rounded-xl bg-sunken ring-1 ring-line" aria-hidden="true" />
          <div className="mx-auto h-2 max-w-[320px] overflow-hidden rounded-full bg-sunken ring-1 ring-line" role="meter" aria-label="Input level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Number.isFinite(db) ? Math.round(db) : -60}>
            <div className={cn("h-full transition-[width] duration-75", db > -3 ? "bg-red-500" : db > -12 ? "bg-amber-400" : "bg-accent")} style={{ width: `${Math.max(0, Math.min(100, ((Number.isFinite(db) ? db : -60) + 60) / 0.6))}%` }} />
          </div>
          <p className="text-[13px] text-fg-muted">{rec.state === "idle" ? "Press Record; your browser will ask to use the microphone." : db > -3 ? "Too loud: move back from the microphone." : rec.state === "paused" ? "Paused" : "Recording"}</p>
        </div>
      }
      controls={<RecControls rec={rec} ready onStart={begin} onStop={close} label="Record" />}
      sideTitle={rec.takes.length ? `Recordings (${rec.takes.length})` : "Settings"}
      side={
        <div className="space-y-5">
          {error && <ErrorNote>{error}</ErrorNote>}
          {rec.state === "idle" && (
            <>
              {devices.length > 1 && <Select label="Microphone" value={device} onChange={setDevice} options={[{ value: "", label: "Default" }, ...devices.map((d, i) => ({ value: d.deviceId, label: d.label || `Microphone ${i + 1}` }))]} />}
              <Toggle label="Clean up the sound" hint="Echo cancelling, noise suppression and automatic level. Turn off for music." checked={clean} onChange={setClean} />
            </>
          )}
          <Segmented label="Save as" value={format} onChange={setFormat} options={[{ value: "mp3", label: "MP3" }, { value: "wav16", label: "WAV" }]} />
          {rec.takes.length ? (
            <ul className="space-y-2.5">
              {rec.takes.map((t, i) => (
                <li key={t.id} className="space-y-2 rounded-lg bg-sunken p-2.5 ring-1 ring-line">
                  <div className="flex items-center justify-between text-[12.5px] text-fg-muted">
                    <span className="flex items-center gap-1.5 text-fg">
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" /> Take {rec.takes.length - i}
                    </span>
                    <span>
                      {timeLabel(t.seconds)} · {formatBytes(t.blob.size)}
                    </span>
                  </div>
                  <audio src={t.url} controls className="w-full" aria-label={`Take ${rec.takes.length - i}`} />
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => convert(t)} disabled={!!converting}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" /> {format === "mp3" ? "MP3" : "WAV"}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => save(t.blob, `voice-${stamp(t.at)}.${t.ext}`)}>
                      Original ({t.ext.toUpperCase()})
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => rec.remove(t)} aria-label="Delete take">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {converting === t.id && <Working label="Converting…" />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-fg-muted">Takes appear here. They stay on this page until you download them.</p>
          )}
        </div>
      }
    />
  );
}

export default function RecorderTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "screen-recorder") return <ScreenRecorder />;
  if (tool.slug === "webcam-recorder") return <WebcamRecorder />;
  if (tool.slug === "voice-recorder") return <VoiceRecorder />;
  return null;
}
