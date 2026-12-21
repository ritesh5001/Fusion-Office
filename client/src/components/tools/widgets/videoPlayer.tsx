"use client";

/**
 * Online video player: play videos from this device (a playlist of files) or
 * a direct link (MP4, WebM, and HLS where the browser plays it natively), with
 * subtitles, speed, A–B repeat, frame snapshots, picture-in-picture,
 * keyboard shortcuts and resume. Files never leave the device.
 *
 * Links need `media-src https:`, which only this page's security policy
 * allows (next.config.ts). After an in-app navigation the previous page's
 * stricter policy is still in force, so a blocked link reloads this page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Camera, Captions, Film, Link2, ListVideo, Maximize, PictureInPicture2, Repeat, Trash2, X } from "lucide-react";
import { downloadFile, stem } from "@/lib/tools/files";
import type { ToolDef } from "@/lib/tools/registry";
import { checkVideoLink, clock, resumeKey, shiftVtt, shouldResume, srtToVtt } from "@/lib/media/player";
import { Segmented, Toggle } from "../controls";
import { Panel } from "../shells/parts";
import { ErrorNote, MediaDrop, Note } from "./mediaKit";

const PLAYER_ACCEPT = "video/*,audio/*,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.ogg,.mp3,.m4a,.wav,.flac,.ts,.m3u8,.srt,.vtt";
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3];
const RELOADED = "fo-player:reloaded";

interface Item {
  id: string;
  name: string;
  src: string;
  /** Local file (blob: URL) or a link. */
  local: boolean;
  hls?: boolean;
}

const nativeHls = () => typeof document !== "undefined" && document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== "";

/** What each player page leads with. */
const VARIANTS: Record<string, { label: string; hint: string; placeholder: string; linkFirst?: boolean }> = {
  "mp4-player": { label: "Open MP4 videos", hint: "Add several to make a playlist. They stay on this device.", placeholder: "https://example.com/video.mp4" },
  "mkv-player": { label: "Open MKV videos", hint: "Add several to make a playlist, with .srt subtitles if you have them.", placeholder: "https://example.com/video.mkv" },
  "m3u8-player": { label: "Open a video file", hint: "Or play a file from this device.", placeholder: "https://example.com/live/stream.m3u8", linkFirst: true },
};
const DEFAULT_VARIANT = { label: "Open videos", hint: "MP4, WebM, MOV, MKV and audio. Add several to make a playlist.", placeholder: "https://example.com/video.mp4", linkFirst: false };

const fileId = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export default function VideoPlayerTool({ tool }: { tool: ToolDef }) {
  const variant = VARIANTS[tool.slug] ?? DEFAULT_VARIANT;
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [current, setCurrent] = useState(0);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const [playError, setPlayError] = useState("");
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [ab, setAb] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [subs, setSubs] = useState<{ name: string; vtt: string } | null>(null);
  const [subShift, setSubShift] = useState(0);
  const [info, setInfo] = useState("");
  const [notice, setNotice] = useState("");
  const [time, setTime] = useState(0);
  const item = items[current];

  // Revoke blob URLs when items go away.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const count = useRef(0);
  count.current = items.length;
  const append = useCallback((more: Item[]) => {
    setCurrent(count.current);
    setItems((prev) => [...prev, ...more]);
  }, []);

  const loadSubs = useCallback(async (f: File) => {
    const text = await f.text();
    setSubs({ name: f.name, vtt: srtToVtt(text) });
    setSubShift(0);
  }, []);

  const addFiles = useCallback((files: File[]) => {
    const added = files.filter((f) => !/\.(srt|vtt)$/i.test(f.name)).map((f) => {
      const src = URL.createObjectURL(f);
      urls.current.add(src);
      return { id: fileId(f), name: f.name, src, local: true };
    });
    const subtitle = files.find((f) => /\.(srt|vtt)$/i.test(f.name));
    if (subtitle) void loadSubs(subtitle);
    if (added.length) append(added);
  }, [append, loadSubs]);

  const addLink = useCallback((raw: string) => {
    const r = checkVideoLink(raw);
    if (!r.ok) return setLinkError(r.reason);
    setLinkError("");
    setLink("");
    append([{ id: r.url, name: r.name, src: r.url, local: false, hls: r.kind === "hls" }]);
  }, [append]);

  // A shared link: /tools/video-player?src=https://…
  useEffect(() => {
    const src = new URLSearchParams(window.location.search).get("src");
    if (src) addLink(src);
  }, [addLink]);

  // The page that was open before an in-app navigation may still be enforcing
  // its own media policy, which blocks links. Reload once to get this page's.
  useEffect(() => {
    const onBlocked = (e: SecurityPolicyViolationEvent) => {
      if ((e.effectiveDirective !== "media-src" && e.effectiveDirective !== "connect-src") || !/^https?:/.test(e.blockedURI)) return;
      const target = items[current];
      if (!target || target.local || sessionStorage.getItem(RELOADED) === target.src) return;
      sessionStorage.setItem(RELOADED, target.src);
      window.location.assign(`${window.location.pathname}?src=${encodeURIComponent(target.src)}`);
    };
    document.addEventListener("securitypolicyviolation", onBlocked);
    return () => document.removeEventListener("securitypolicyviolation", onBlocked);
  }, [items, current]);

  const subsUrl = useMemo(() => (subs ? URL.createObjectURL(new Blob([shiftVtt(subs.vtt, subShift)], { type: "text/vtt" })) : ""), [subs, subShift]);
  useEffect(() => () => void (subsUrl && URL.revokeObjectURL(subsUrl)), [subsUrl]);
  // Show the track as soon as it's attached.
  useEffect(() => {
    const t = video.current?.textTracks[0];
    if (t) t.mode = "showing";
  }, [subsUrl, item]);

  // HLS where the browser has no built-in player (Chrome, Firefox): hls.js,
  // loaded only when a stream is played.
  const viaHlsJs = !!item?.hls && !nativeHls();
  useEffect(() => {
    if (!viaHlsJs || !item || !video.current) return;
    let player: { destroy(): void } | null = null;
    let cancelled = false;
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled || !video.current) return;
      if (!Hls.isSupported()) {
        setPlayError("This browser can't play HLS streams. Try Safari, or a current Chrome, Edge or Firefox.");
        return;
      }
      const h = new Hls({ enableWorker: true });
      player = h;
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        setPlayError(
          d.type === Hls.ErrorTypes.NETWORK_ERROR
            ? "The stream couldn't be loaded. The link may be wrong or offline, or the stream's server doesn't allow playback from other sites (CORS)."
            : "The stream couldn't be played. It may be copy-protected or use a format this browser can't decode.",
        );
        h.destroy();
      });
      h.loadSource(item.src);
      h.attachMedia(video.current);
    });
    return () => {
      cancelled = true;
      player?.destroy();
    };
  }, [viaHlsJs, item]);

  // New item: reset per-video state.
  useEffect(() => {
    setPlayError("");
    setAb({ a: null, b: null });
    setInfo("");
  }, [item?.id]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed, item?.id]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? "" : n)), 1500);
  };

  const onLoaded = () => {
    const v = video.current;
    if (!v || !item) return;
    v.playbackRate = speed;
    setInfo(v.videoWidth ? `${v.videoWidth} × ${v.videoHeight} · ${clock(v.duration)}` : Number.isFinite(v.duration) ? `Audio · ${clock(v.duration)}` : "Live stream");
    const saved = Number(localStorage.getItem(resumeKey(item.id)) ?? 0);
    if (shouldResume(saved, v.duration)) {
      v.currentTime = saved;
      flash(`Resumed at ${clock(saved)}`);
    }
  };

  const lastSave = useRef(0);
  const onTime = () => {
    const v = video.current;
    if (!v || !item) return;
    setTime(v.currentTime);
    if (ab.a != null && ab.b != null && v.currentTime >= ab.b) v.currentTime = ab.a;
    if (Math.abs(v.currentTime - lastSave.current) > 5) {
      lastSave.current = v.currentTime;
      try {
        localStorage.setItem(resumeKey(item.id), String(Math.floor(v.currentTime)));
      } catch {
        // Storage full or blocked: resuming is a nicety.
      }
    }
  };

  const onEnded = () => {
    if (item) localStorage.removeItem(resumeKey(item.id));
    if (!loop && autoNext && current < items.length - 1) setCurrent(current + 1);
  };

  const onError = () => {
    if (!item) return;
    const ext = item.name.split(".").pop()?.toUpperCase() ?? "";
    setPlayError(
      item.local
        ? `This browser can't play this ${ext ? `${ext} ` : ""}file. Convert it to MP4 first and it will play here and almost everywhere else.`
        : "The video couldn't be loaded. The link may have expired, need a login, or point to a page rather than a video file. Some sites also block playing their videos on other sites.",
    );
  };

  const snapshot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob(
      async (blob) => {
        if (!blob) return;
        downloadFile({ name: `${stem(item?.name ?? "video")}-${clock(v.currentTime).replace(/:/g, "-")}.png`, bytes: new Uint8Array(await blob.arrayBuffer()), type: "image/png" });
        flash("Frame saved");
      },
      "image/png",
    );
  };
  const canSnapshot = !!item?.local;

  const pip = async () => {
    const v = video.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      flash("Picture-in-picture isn't available here");
    }
  };
  const fullscreen = () => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  };

  // Keyboard shortcuts (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = video.current;
      if (!v || !item || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      const seek = (d: number) => (v.currentTime = Math.min(Math.max(0, v.currentTime + d), v.duration || Infinity));
      const step = (d: number) => {
        const i = SPEEDS.indexOf(speed);
        const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 3 : i) + d))];
        setSpeed(next);
        flash(`Speed ${next}×`);
      };
      const actions: Record<string, () => void> = {
        " ": () => (v.paused ? void v.play() : v.pause()),
        k: () => (v.paused ? void v.play() : v.pause()),
        ArrowLeft: () => seek(-5),
        ArrowRight: () => seek(5),
        j: () => seek(-10),
        l: () => seek(10),
        ",": () => (v.pause(), seek(-1 / 30)),
        ".": () => (v.pause(), seek(1 / 30)),
        ArrowUp: () => ((v.volume = Math.min(1, v.volume + 0.1)), flash(`Volume ${Math.round(v.volume * 100)}%`)),
        ArrowDown: () => ((v.volume = Math.max(0, v.volume - 0.1)), flash(`Volume ${Math.round(v.volume * 100)}%`)),
        m: () => ((v.muted = !v.muted), flash(v.muted ? "Muted" : "Sound on")),
        f: fullscreen,
        p: () => void pip(),
        "[": () => step(-1),
        "]": () => step(1),
        n: () => current < items.length - 1 && setCurrent(current + 1),
        b: () => current > 0 && setCurrent(current - 1),
        s: () => canSnapshot && snapshot(),
      };
      const run = actions[k] ?? (/^[0-9]$/.test(k) && Number.isFinite(v.duration) ? () => (v.currentTime = (v.duration * Number(k)) / 10) : null);
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const setPoint = (which: "a" | "b") => {
    const t = video.current?.currentTime ?? 0;
    setAb((p) => {
      const next = { ...p, [which]: t };
      if (next.a != null && next.b != null && next.b <= next.a) return which === "a" ? { a: t, b: null } : { a: p.a, b: null };
      return next;
    });
  };

  const remove = (i: number) => {
    const it = items[i];
    if (it.local) {
      URL.revokeObjectURL(it.src);
      urls.current.delete(it.src);
    }
    setItems((prev) => prev.filter((_, j) => j !== i));
    if (i < current || (i === current && current === items.length - 1)) setCurrent(Math.max(0, current - 1));
  };

  const linkForm = (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        addLink(link);
      }}
    >
      <label className="sr-only" htmlFor="player-link">
        Video link
      </label>
      <div className="relative min-w-0 flex-1">
        <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
        <input id="player-link" className="input w-full pl-9" inputMode="url" placeholder={variant.placeholder} value={link} onChange={(e) => setLink(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={!link.trim()}>
        Play
      </button>
    </form>
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <div ref={stage} className="relative overflow-hidden rounded-2xl bg-black ring-1 ring-line">
          {item ? (
            <video
              key={item.id}
              ref={video}
              src={viaHlsJs ? undefined : item.src}
              controls
              autoPlay
              playsInline
              loop={loop}
              preload="metadata"
              onLoadedMetadata={onLoaded}
              onTimeUpdate={onTime}
              onEnded={onEnded}
              onError={onError}
              onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
              className="block aspect-video max-h-[70vh] w-full bg-black"
              aria-label={item.name}
            >
              {subsUrl && <track kind="subtitles" src={subsUrl} srcLang="und" label={subs?.name ?? "Subtitles"} default />}
            </video>
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center">
              <Film className="h-12 w-12 text-white/40" aria-hidden="true" />
              <p className="max-w-[46ch] text-[14px] text-white/70">Open videos from your device or paste a link to start watching. Files you open stay on this device.</p>
            </div>
          )}
          {notice && <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 text-[13px] font-medium text-white">{notice}</div>}
        </div>

        {item && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-semibold text-fg">{item.name}</p>
              <p className="text-[12.5px] text-fg-muted">
                {info || "Loading…"}
                {ab.a != null && ` · A ${clock(ab.a)}`}
                {ab.b != null && ` → B ${clock(ab.b)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-ghost btn-sm" onClick={snapshot} disabled={!canSnapshot} title={canSnapshot ? "Save this frame as a PNG (S)" : "Frames can only be saved from videos on this device"}>
                <Camera className="h-4 w-4" aria-hidden="true" /> Save frame
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pip()} title="Picture-in-picture (P)">
                <PictureInPicture2 className="h-4 w-4" aria-hidden="true" /> Pop out
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={fullscreen} title="Full screen (F)">
                <Maximize className="h-4 w-4" aria-hidden="true" /> Full screen
              </button>
            </div>
          </div>
        )}

        {playError && (
          <ErrorNote>
            {playError}
            {item?.local && (
              <>
                {" "}
                <Link href="/tools/video-converter" className="font-semibold underline">
                  Open the video converter
                </Link>
              </>
            )}
          </ErrorNote>
        )}

        <Panel title="Playback" bodyClassName="space-y-4">
          <Segmented label="Speed" value={speed} onChange={setSpeed} options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} />
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-fg">
                <Repeat className="h-4 w-4" aria-hidden="true" /> Repeat a section
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPoint("a")} disabled={!item}>
                  Set A {ab.a != null && `(${clock(ab.a)})`}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPoint("b")} disabled={!item || ab.a == null || time <= (ab.a ?? 0)}>
                  Set B {ab.b != null && `(${clock(ab.b)})`}
                </button>
                {(ab.a != null || ab.b != null) && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAb({ a: null, b: null })}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle label="Loop this video" checked={loop} onChange={setLoop} />
            <Toggle label="Play the next one automatically" checked={autoNext} onChange={setAutoNext} />
          </div>
        </Panel>

        <Panel title="Keyboard shortcuts" className="hidden md:block">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-3">
            {[
              ["Space / K", "Play, pause"],
              ["← / →", "Back, forward 5 s"],
              ["J / L", "Back, forward 10 s"],
              [", / .", "Frame by frame"],
              ["↑ / ↓", "Volume"],
              ["M", "Mute"],
              ["[ / ]", "Slower, faster"],
              ["0–9", "Jump to 0–90%"],
              ["F", "Full screen"],
              ["P", "Pop out"],
              ["S", "Save frame"],
              ["N / B", "Next, previous"],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="min-w-[72px] font-mono text-fg">{k}</dt>
                <dd className="text-fg-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <div className={`min-w-0 space-y-4 ${items.length ? "" : "order-first xl:order-none"}`}>
        <Panel title="Open" bodyClassName="space-y-4">
          {variant.linkFirst ? null : <MediaDrop accept={PLAYER_ACCEPT} multiple onFiles={addFiles} label={variant.label} hint={variant.hint} compact={items.length > 0} />}
          <div className={variant.linkFirst ? "order-first" : undefined}>
            <p className="mb-1.5 text-[13px] font-medium text-fg">{variant.linkFirst ? "Paste an .m3u8 stream link" : "Or play a link"}</p>
            {linkForm}
            {linkError && (
              <div className="mt-2">
                <ErrorNote>{linkError}</ErrorNote>
              </div>
            )}
          </div>
          {variant.linkFirst && <MediaDrop accept={PLAYER_ACCEPT} multiple onFiles={addFiles} label={variant.label} hint={variant.hint} compact />}
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-1.5">
              <ListVideo className="h-4 w-4" aria-hidden="true" /> Playlist {items.length > 0 && <span className="text-fg-muted">({items.length})</span>}
            </span>
          }
          actions={
            items.length > 1 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setItems([]), setCurrent(0))}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear
              </button>
            ) : undefined
          }
        >
          {items.length ? (
            <ol className="space-y-1">
              {items.map((it, i) => (
                <li key={`${it.id}-${i}`} className={`flex items-center gap-1 rounded-lg ${i === current ? "bg-brand-500/15 ring-1 ring-brand-500/40" : "hover:bg-sunken"}`}>
                  <button type="button" className="min-w-0 flex-1 truncate px-3 py-2 text-left text-[13.5px] text-fg" onClick={() => setCurrent(i)} aria-current={i === current ? "true" : undefined}>
                    <span className="mr-2 text-fg-subtle">{i + 1}.</span>
                    {it.name}
                    {!it.local && <span className="ml-1.5 text-[11.5px] text-fg-subtle">link</span>}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => remove(i)} aria-label={`Remove ${it.name}`}>
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[13px] text-fg-muted">Nothing here yet.</p>
          )}
        </Panel>

        <Panel title={<span className="flex items-center gap-1.5"><Captions className="h-4 w-4" aria-hidden="true" /> Subtitles</span>} bodyClassName="space-y-3">
          {subs ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-[13.5px] text-fg">{subs.name}</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSubs(null)}>
                  Remove
                </button>
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-fg">Timing {subShift !== 0 && <span className="text-fg-muted">({subShift > 0 ? "+" : ""}{subShift.toFixed(1)} s)</span>}</p>
                <div className="flex flex-wrap gap-1.5">
                  {[-1, -0.1, 0.1, 1].map((d) => (
                    <button key={d} type="button" className="btn btn-ghost btn-sm" onClick={() => setSubShift((s) => Math.round((s + d) * 10) / 10)}>
                      {d > 0 ? "+" : "−"}
                      {Math.abs(d)} s
                    </button>
                  ))}
                  {subShift !== 0 && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSubShift(0)}>
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <label className="btn btn-ghost btn-sm w-full cursor-pointer">
                Add .srt or .vtt subtitles
                <input type="file" accept=".srt,.vtt,text/vtt" className="sr-only" onChange={(e) => e.target.files?.[0] && void loadSubs(e.target.files[0])} />
              </label>
              <Note>Subtitles stay on this device. You can also drop a subtitle file together with the video.</Note>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
