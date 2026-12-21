"use client";

/**
 * Video converter: any common video format to MP4, WebM, MOV, MKV, TS, AVI,
 * WMV, FLV, MPEG or 3GP. Runs in the browser when it can read the file and
 * write the format (nothing uploaded); otherwise the file goes to our server's
 * ffmpeg and is deleted straight after (lib/media/videoFormats.ts decides).
 */
import { useEffect, useMemo, useState } from "react";
import { Film, Server, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatBytes, stem } from "@/lib/tools/files";
import { timeLabel } from "@/lib/tools/engines/audio";
import { convertVideo, probeVideo, quality, webCodecsReady, type Container, type Converted, type QualityName, type VideoInfo } from "@/lib/media/video";
import type { ToolDef } from "@/lib/tools/registry";
import { SOURCE_LABEL, pairBySlug, type VideoPair } from "@/lib/media/videoPairs";
import { CONVERTER_ACCEPT, SERVER_INPUT_EXTENSIONS, SERVER_VIDEO_MAX_MB, VIDEO_FORMATS, extensionOf, formatById, planConversion, type VideoFormatId } from "@/lib/media/videoFormats";
import { Segmented, Select } from "../controls";
import { Panel } from "../shells/parts";
import { ErrorNote, MediaDrop, Note, Progress, ResultFile, Working, nextPaint } from "./mediaKit";

const QUALITIES: { value: "copy" | QualityName; label: string; hint: string }[] = [
  { value: "copy", label: "Copy", hint: "No re-encode where possible" },
  { value: "low", label: "Small", hint: "Smaller file" },
  { value: "medium", label: "Medium", hint: "Balanced" },
  { value: "high", label: "High", hint: "Near original" },
  { value: "very-high", label: "Best", hint: "Largest file" },
];

const CODECS: Record<string, { value: string; label: string }[]> = {
  mp4: [{ value: "avc", label: "H.264 · plays everywhere" }, { value: "hevc", label: "H.265 / HEVC · smaller, Apple devices" }, { value: "vp9", label: "VP9" }, { value: "av1", label: "AV1 · smallest, newer devices" }],
  mov: [{ value: "avc", label: "H.264" }, { value: "hevc", label: "H.265 / HEVC" }],
  mkv: [{ value: "avc", label: "H.264" }, { value: "hevc", label: "H.265 / HEVC" }, { value: "vp9", label: "VP9" }, { value: "av1", label: "AV1" }],
  webm: [{ value: "vp9", label: "VP9 · web, YouTube" }, { value: "av1", label: "AV1 · smallest" }, { value: "vp8", label: "VP8 · older players" }],
  ts: [{ value: "avc", label: "H.264" }, { value: "hevc", label: "H.265 / HEVC" }],
};

/** Whether this browser can show a preview of a file of this type. */
function canPreview(mime: string) {
  if (typeof document === "undefined") return false;
  return document.createElement("video").canPlayType(mime) !== "";
}

async function serverMessage(res: Response) {
  const body = await res.json().catch(() => null);
  const msg = (body as { error?: string } | null)?.error;
  if (res.status === 413) return msg ?? `Videos up to ${SERVER_VIDEO_MAX_MB} MB can be converted on our server.`;
  if (res.status === 429) return "Too many conversions in a short time. Wait a few minutes and try again.";
  return msg ?? "Our server couldn't convert this video. Try again, or try another format.";
}

export function VideoFormatConverter({ preset }: { preset?: VideoPair }) {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [reading, setReading] = useState(false);
  const [target, setTarget] = useState<VideoFormatId>(preset?.to ?? "mp4");
  const [codec, setCodec] = useState("auto");
  // Copy by default: when the codecs fit, nothing is re-encoded (lossless and fast).
  const [q, setQ] = useState<"copy" | QualityName>("copy");
  const [preferServer, setPreferServer] = useState(false);
  const [busy, setBusy] = useState<{ p: number | null; label: string } | null>(null);
  const [error, setError] = useState("");
  const [browserFailed, setBrowserFailed] = useState(false);
  const [out, setOut] = useState<{ result: Converted; name: string; where: "browser" | "server" } | null>(null);
  const [previewOk, setPreviewOk] = useState(true);

  const url = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => {
    setOut(null);
    setError("");
    setBrowserFailed(false);
  }, [file, target, codec, q, preferServer]);
  useEffect(() => setCodec("auto"), [target]);

  const open = async (f: File) => {
    setFile(f);
    setInfo(null);
    setPreviewOk(true);
    setPreferServer(false);
    const ext = extensionOf(f.name);
    // A format page keeps its target; otherwise MP4, unless it already is one.
    setTarget(preset?.to ?? (ext === "mp4" || ext === "m4v" ? "webm" : "mp4"));
    if (!webCodecsReady() || SERVER_INPUT_EXTENSIONS.includes(ext)) return;
    setReading(true);
    try {
      const i = await probeVideo(f);
      if (i.width || i.audioCodec) setInfo(i);
    } catch {
      // The browser can't read it: the server will.
    } finally {
      setReading(false);
    }
  };

  // AC3, E-AC3 and DTS sound copied as is: lossless, but many players can't play it.
  const surroundKept = !!info?.audioCodec && ["ac3", "eac3", "dts"].includes(info.audioCodec) && target !== "mkv";
  const plan = file ? planConversion({ canRead: !!info, webCodecs: webCodecsReady(), target, size: file.size, preferServer }) : null;
  const fmt = formatById(target);

  const viaBrowser = async (f: File) => {
    const video: Record<string, unknown> = {};
    if (codec !== "auto") video.codec = codec;
    if (q !== "copy") Object.assign(video, { bitrate: await quality(q), forceTranscode: true });
    return convertVideo(f, { container: target as Container, video }, (p) => setBusy({ p, label: "Converting on this device…" }));
  };

  const viaServer = async (f: File): Promise<Converted> => {
    setBusy({ p: null, label: `Uploading and converting on our server… larger videos can take a few minutes.` });
    const res = await apiFetch(`/api/convert/video?to=${target}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream", "x-filename": encodeURIComponent(f.name) },
      body: f,
    });
    if (!res.ok) throw new Error(await serverMessage(res));
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { bytes, mime: res.headers.get("content-type") ?? "application/octet-stream", ext: fmt.ext, dropped: [] };
  };

  const run = async (forceServer = false) => {
    if (!file || !plan || plan.where === "none") return;
    setError("");
    setOut(null);
    setBusy({ p: 0, label: "Starting…" });
    await nextPaint();
    try {
      const where = plan.where === "browser" && !forceServer ? "browser" : "server";
      const result = where === "browser" ? await viaBrowser(file) : await viaServer(file);
      setOut({ result, name: `${stem(file.name)}.${fmt.ext}`, where });
    } catch (e) {
      setError((e as Error).message || "The video couldn't be converted.");
      if (plan.where === "browser" && !forceServer) setBrowserFailed(true);
    } finally {
      setBusy(null);
    }
  };

  const options = VIDEO_FORMATS.map((f) => ({ value: f.id, label: `${f.label} · ${f.hint}`, group: f.browser ? "On this device (where the browser can)" : "On our server" }));
  const ext = file ? extensionOf(file.name).toUpperCase() : "";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Video" bodyClassName="space-y-5">
        {file ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-medium text-fg">{file.name}</p>
              <p className="text-[12px] text-fg-muted">
                {info ? `${timeLabel(info.duration)} · ${info.width ? `${info.width} × ${info.height} · ` : ""}` : ""}
                {formatBytes(file.size)}
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFile(null)}>
              Close
            </button>
          </div>
        ) : (
          <MediaDrop
            accept={CONVERTER_ACCEPT}
            onFiles={([f]) => void open(f)}
            label={preset ? `Open your ${SOURCE_LABEL[preset.from]} video` : "Open a video"}
            hint={preset ? `It becomes ${formatById(preset.to).label}. Other video formats work here too.` : "MP4, MOV, MKV, WebM, AVI, WMV, FLV, MPEG, 3GP, TS and more."}
            icon={<Film className="h-9 w-9 text-fg-subtle" aria-hidden="true" />}
          />
        )}
        {reading && <Working label="Reading the video…" />}

        {file && !reading && (
          <>
            {!info && <Note>This browser can&apos;t open {ext || "this"} files, so it will be converted on our server.</Note>}
            <Select label="Convert to" value={target} onChange={setTarget} options={options} />
            {plan?.where === "browser" && (
              <>
                <Select label="Video codec" value={codec} onChange={setCodec} options={[{ value: "auto", label: "Automatic (best this browser can make)" }, ...(CODECS[target] ?? [])]} />
                <Segmented label="Quality" value={q} onChange={setQ} options={QUALITIES} />
              </>
            )}

            {plan?.where === "browser" && (
              <p className="flex items-start gap-2 text-[12.5px] text-fg-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" /> Converted on this device. Nothing is uploaded.
              </p>
            )}
            {plan?.where === "server" && (
              <p className="flex items-start gap-2 text-[12.5px] text-fg-muted">
                <Server className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  {info && !fmt.browser ? `Browsers can't make ${fmt.label} files, so it's` : "It's"} converted on our server and deleted straight after. Up to {SERVER_VIDEO_MAX_MB} MB.
                </span>
              </p>
            )}
            {plan?.where === "none" && <ErrorNote>{plan.reason}</ErrorNote>}

            <button type="button" className="btn btn-primary w-full" onClick={() => void run()} disabled={!!busy || plan?.where === "none"}>
              Convert to {fmt.label}
            </button>
            {busy && (busy.p == null ? <Working label={busy.label} /> : <Progress value={busy.p} label={busy.label} />)}
            {error && <ErrorNote>{error}</ErrorNote>}
            {browserFailed && file.size <= SERVER_VIDEO_MAX_MB * 1024 * 1024 && (
              <button type="button" className="btn btn-ghost w-full" onClick={() => void run(true)} disabled={!!busy}>
                Try on our server instead
              </button>
            )}
          </>
        )}
      </Panel>

      <div className="min-w-0 space-y-4">
        <Panel title={file ? "Original" : "Preview"}>
          {file && previewOk ? (
            <video src={url} controls playsInline onError={() => setPreviewOk(false)} className="block max-h-[420px] w-full rounded-xl bg-black ring-1 ring-line" aria-label="Original video" />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl bg-sunken p-6 text-center ring-1 ring-line">
              <Film className="h-10 w-10 text-fg-subtle" aria-hidden="true" />
              <p className="max-w-[44ch] text-[14px] text-fg-muted">
                {file ? `Your browser can't play ${ext || "this"} files, but it can still be converted.` : "Open a video to start. Common formats are converted on this device; older ones like AVI and WMV on our server."}
              </p>
            </div>
          )}
        </Panel>
        {out && (
          <Panel title="Result">
            <ConvertedFile out={out.result} name={out.name} original={file!.size} />
            {out.where === "browser" && (out.result.dropped.length > 0 || surroundKept) && file && file.size <= SERVER_VIDEO_MAX_MB * 1024 * 1024 && (
              <div className="mt-3 space-y-2">
                {surroundKept && out.result.dropped.length === 0 && (
                  <Note>The sound was kept as {info?.audioCodec?.toUpperCase()}, which web browsers and many phones play silently. For sound that plays everywhere, convert on our server: it turns it into AAC.</Note>
                )}
                <p className="text-[13px] text-fg-muted">Our server converts every track, including sound your browser can&apos;t decode. The file is deleted straight after.</p>
                <button type="button" className="btn btn-primary w-full" onClick={() => void run(true)} disabled={!!busy}>
                  Convert on our server to keep everything
                </button>
              </div>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

function ConvertedFile({ out, name, original }: { out: Converted; name: string; original: number }) {
  const playable = canPreview(out.mime);
  const url = useMemo(() => (playable ? URL.createObjectURL(new Blob([out.bytes as Uint8Array<ArrayBuffer>], { type: out.mime })) : ""), [out, playable]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const change = out.bytes.length / original - 1;
  return (
    <div className="space-y-3">
      {playable ? (
        <video src={url} controls playsInline className="block max-h-[420px] w-full rounded-xl bg-black ring-1 ring-line" aria-label="Result preview" />
      ) : (
        <Note>Browsers can&apos;t play {name.split(".").pop()?.toUpperCase()} files, so there&apos;s no preview. Download it and open it in VLC, Windows Media Player or your phone&apos;s player.</Note>
      )}
      {out.dropped.map((d) => (
        <Note key={d}>{d}</Note>
      ))}
      <ResultFile name={name} bytes={out.bytes} type={out.mime} extra={Math.abs(change) > 0.005 ? `${change < 0 ? `${Math.round(-change * 100)}% smaller` : `${Math.round(change * 100)}% larger`} than the original` : undefined} />
    </div>
  );
}

export default function VideoConvertTools({ tool }: { tool: ToolDef }) {
  return <VideoFormatConverter key={tool.slug} preset={pairBySlug(tool.slug)} />;
}
