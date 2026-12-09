"use client";

/** Take photos with the camera, with a countdown and a mirror view. Photos stay on this device. */
import { useEffect, useRef, useState } from "react";
import { Camera, Download, SwitchCamera, Trash2 } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { LiveShell } from "../shells/LiveShell";
import { Segmented, Toggle } from "../controls";

type Shot = { url: string; blob: Blob; at: number; w: number; h: number };

function WebcamPhoto() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mirror, setMirror] = useState(true);
  const [delay, setDelay] = useState(3);
  const [quality, setQuality] = useState<"hd" | "full">("full");
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  };

  const start = async (mode = facing) => {
    setError("");
    stop();
    if (!navigator.mediaDevices?.getUserMedia) return setError("This browser can't use a camera here. Open the page over https in Chrome, Edge, Firefox or Safari.");
    try {
      const ideal = quality === "full" ? { width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, ...ideal }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setOn(true);
    } catch (e) {
      const name = (e as Error).name;
      setError(name === "NotAllowedError" ? "Camera access was blocked. Allow the camera for this site in your browser's address bar, then try again." : name === "NotFoundError" ? "No camera was found on this device." : "The camera couldn't be started. It may be in use by another app.");
    }
  };

  // Free the camera and the photo previews when leaving the page.
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    if (mirror && facing === "user") {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setShots((cur) => [{ url, blob, at: Date.now(), w: c.width, h: c.height }, ...cur]);
      },
      "image/jpeg",
      0.92,
    );
  };

  const shoot = () => {
    if (!delay) return capture();
    let n = delay;
    setCount(n);
    const t = setInterval(() => {
      n -= 1;
      setCount(n);
      if (n <= 0) {
        clearInterval(t);
        capture();
      }
    }, 1000);
  };

  // Space takes a photo (unless typing in a field or a button has focus).
  const shootRef = useRef(shoot);
  shootRef.current = shoot;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || !stream.current || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) return;
      e.preventDefault();
      shootRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const save = (s: Shot) => {
    const a = document.createElement("a");
    a.href = s.url;
    a.download = `photo-${new Date(s.at).toISOString().slice(0, 19).replace(/[T:]/g, "-")}.jpg`;
    a.click();
  };

  return (
    <LiveShell
      display={
        <div className="relative w-full max-w-[720px] overflow-hidden rounded-2xl bg-black ring-1 ring-line">
          <video ref={video} playsInline muted className="aspect-video w-full object-cover" style={{ transform: mirror && facing === "user" ? "scaleX(-1)" : undefined }} aria-label="Camera preview" />
          {!on && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Camera className="h-10 w-10 text-fg-subtle" aria-hidden="true" />
              <p className="max-w-[40ch] text-[14px] text-fg-muted">{error || "Your browser will ask to use the camera. The picture is never uploaded."}</p>
            </div>
          )}
          {count > 0 && <div className="absolute inset-0 flex items-center justify-center font-display text-[120px] font-bold text-white drop-shadow-lg" aria-live="assertive">{count}</div>}
          {flash && <div className="absolute inset-0 bg-white/80" aria-hidden="true" />}
        </div>
      }
      controls={
        on ? (
          <>
            <button type="button" className="btn btn-primary btn-lg" onClick={shoot} disabled={count > 0}>
              <Camera className="h-4 w-4" aria-hidden="true" /> {count > 0 ? `Taking in ${count}…` : "Take photo"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { const next = facing === "user" ? "environment" : "user"; setFacing(next); start(next); }}>
              <SwitchCamera className="h-4 w-4" aria-hidden="true" /> Switch camera
            </button>
            <button type="button" className="btn btn-ghost" onClick={stop}>
              Stop camera
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary btn-lg" onClick={() => start()}>
            <Camera className="h-4 w-4" aria-hidden="true" /> Start camera
          </button>
        )
      }
      sideTitle={shots.length ? `Photos (${shots.length})` : "Settings"}
      side={
        <div className="space-y-5">
          <Segmented label="Countdown" value={delay} onChange={setDelay} options={[{ value: 0, label: "None" }, { value: 3, label: "3 s" }, { value: 5, label: "5 s" }, { value: 10, label: "10 s" }]} />
          <Toggle label="Mirror front camera" hint="Saves the photo the way the preview looks, like a mirror" checked={mirror} onChange={setMirror} />
          <Segmented label="Resolution" value={quality} onChange={(q) => { setQuality(q); if (on) setTimeout(() => start(), 0); }} options={[{ value: "full", label: "Highest" }, { value: "hd", label: "HD 720p" }]} />
          {shots.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {shots.map((s) => (
                <li key={s.at} className="overflow-hidden rounded-lg bg-sunken ring-1 ring-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt={`Photo taken at ${new Date(s.at).toLocaleTimeString()}`} className="aspect-video w-full object-cover" />
                  <div className="flex items-center justify-between px-1.5 py-1">
                    <button type="button" onClick={() => save(s)} className="btn btn-ghost btn-sm" aria-label="Download photo">
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="text-[11px] text-fg-muted">{s.w}×{s.h}</span>
                    <button type="button" onClick={() => {
                        URL.revokeObjectURL(s.url);
                        setShots((cur) => cur.filter((x) => x !== s));
                      }} className="btn btn-ghost btn-sm" aria-label="Delete photo">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      }
      shortcuts={[["Space", "take photo"]]}
    />
  );
}

export default function WebcamTools({ tool }: { tool: ToolDef }) {
  return tool.slug === "webcam-photo" ? <WebcamPhoto /> : null;
}
