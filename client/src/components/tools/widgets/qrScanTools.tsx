"use client";

/**
 * QR code scanner: reads codes from an image (file, drop or paste) or the
 * camera, entirely in the browser with jsQR. Nothing is uploaded.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ExternalLink, ImageUp } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { CopyButton, KeyValues, Panel } from "../shells/parts";
import { cn } from "@/lib/cn";

type JsQR = (typeof import("jsqr"))["default"];
let jsqrPromise: Promise<JsQR> | null = null;
const loadJsQR = () => (jsqrPromise ??= import("jsqr").then((m) => m.default));

interface Found {
  text: string;
  from: string;
  at: number;
}

/** What a code's text is, with its useful parts. */
function describe(text: string): { kind: string; rows: [string, string][]; url?: string } {
  if (/^https?:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      return { kind: "Web link", rows: [["Site", u.hostname]], url: u.href };
    } catch {
      /* not a valid URL: fall through */
    }
  }
  if (/^upi:\/\/pay\?/i.test(text)) {
    const p = new URLSearchParams(text.slice(text.indexOf("?") + 1));
    return {
      kind: "UPI payment",
      rows: [
        ["Pay to (UPI ID)", p.get("pa") ?? "—"],
        ["Name", p.get("pn") ?? "—"],
        ...(p.get("am") ? [["Amount", `₹${p.get("am")}`] as [string, string]] : []),
        ...(p.get("tn") ? [["Note", p.get("tn")!] as [string, string]] : []),
      ],
    };
  }
  if (/^WIFI:/i.test(text)) {
    const get = (k: string) => new RegExp(`[:;]${k}:((?:\\\\.|[^;])*)`, "i").exec(text)?.[1]?.replace(/\\(.)/g, "$1") ?? "";
    return {
      kind: "Wi-Fi network",
      rows: [
        ["Network (SSID)", get("S")],
        ["Password", get("P") || "(none)"],
        ["Security", get("T") || "None"],
      ],
    };
  }
  if (/^BEGIN:VCARD/i.test(text)) {
    const line = (k: string) => new RegExp(`^${k}[^:]*:(.*)$`, "im").exec(text)?.[1]?.trim() ?? "";
    return { kind: "Contact card", rows: [["Name", line("FN") || line("N").replace(/;/g, " ").trim()], ["Phone", line("TEL")], ["Email", line("EMAIL")]].filter((r) => r[1]) as [string, string][] };
  }
  if (/^mailto:/i.test(text)) return { kind: "Email", rows: [["To", text.slice(7).split("?")[0]]] };
  if (/^tel:/i.test(text)) return { kind: "Phone number", rows: [["Number", text.slice(4)]] };
  if (/^(smsto|sms):/i.test(text)) return { kind: "Text message", rows: [["To", text.split(":")[1] ?? ""]] };
  if (/^geo:/i.test(text)) return { kind: "Location", rows: [["Coordinates", text.slice(4).split("?")[0]]] };
  return { kind: "Text", rows: [] };
}

/** Reads a code from image pixels, trying a smaller copy too (large blurry codes read better scaled down). */
async function readImage(img: CanvasImageSource & { width: number; height: number }): Promise<string | null> {
  const jsQR = await loadJsQR();
  for (const side of [1400, 700]) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const r = jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
    if (r?.data) return r.data;
  }
  return null;
}

function QrScanner() {
  const [found, setFound] = useState<Found[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cam, setCam] = useState<"off" | "starting" | "on">("off");
  const [drag, setDrag] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = useCallback((text: string, from: string) => {
    setFound((xs) => (xs[0]?.text === text ? xs : [{ text, from, at: Date.now() }, ...xs.filter((x) => x.text !== text)].slice(0, 20)));
  }, []);

  const fromFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setStatus("That isn't an image. Use a PNG, JPG, WebP or a screenshot.");
        return;
      }
      setStatus("Reading…");
      const url = URL.createObjectURL(file);
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return url;
      });
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const text = await readImage(img);
        if (text === null) setStatus("No QR code found. Crop closer to the code, or try a sharper picture.");
        else {
          setStatus(null);
          add(text, file.name || "Pasted image");
        }
      } catch {
        setStatus("That image couldn't be opened.");
      }
    },
    [add],
  );

  // Paste a screenshot anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (f) {
        e.preventDefault();
        void fromFile(f);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [fromFile]);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCam("off");
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("This browser can't use the camera here. Upload a photo of the code instead.");
      return;
    }
    setCam("starting");
    setStatus(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      setCam("on");
    } catch (e) {
      setCam("off");
      setStatus(e instanceof DOMException && e.name === "NotAllowedError" ? "Camera access was blocked. Allow it in the address bar, or upload a photo instead." : "No camera could be started. Upload a photo of the code instead.");
    }
  };

  // Scan camera frames a few times a second while the camera is on.
  useEffect(() => {
    if (cam !== "on") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const c = document.createElement("canvas");
    const loop = async () => {
      const v = video.current;
      if (stopped || !v) return;
      if (v.videoWidth) {
        const jsQR = await loadJsQR();
        const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * scale);
        c.height = Math.round(v.videoHeight * scale);
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        const r = jsQR(d.data, d.width, d.height, { inversionAttempts: "dontInvert" });
        if (r?.data) {
          add(r.data, "Camera");
          navigator.vibrate?.(60);
        }
      }
      timer = setTimeout(loop, 250);
    };
    void loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [cam, add]);

  const latest = found[0];
  const info = latest ? describe(latest.text) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title="Scan" bodyClassName="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files[0];
            if (f) void fromFile(f);
          }}
          className={cn("relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-sunken", drag ? "border-brand-400" : "border-line-strong")}
        >
          <video ref={video} playsInline muted className={cn("absolute inset-0 h-full w-full object-cover", cam === "on" ? "block" : "hidden")} />
          {cam === "on" && <div className="pointer-events-none absolute inset-[18%] rounded-lg ring-2 ring-white/80" aria-hidden="true" />}
          {cam !== "on" && preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="The image being scanned" className="absolute inset-0 h-full w-full object-contain" />
          )}
          {cam !== "on" && !preview && (
            <div className="px-6 text-center">
              <ImageUp className="mx-auto h-8 w-8 text-fg-subtle" aria-hidden="true" />
              <p className="mt-2 text-[14px] text-fg">Drop an image, paste a screenshot (Ctrl/⌘ + V), or use the camera</p>
              <p className="mt-1 text-[12.5px] text-fg-muted">PNG, JPG, WebP, screenshots and photos</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}>
            <ImageUp className="h-4 w-4" aria-hidden="true" /> Choose image
          </button>
          {cam === "off" ? (
            <button type="button" className="btn btn-secondary" onClick={start}>
              <Camera className="h-4 w-4" aria-hidden="true" /> Use camera
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={stop}>
              <CameraOff className="h-4 w-4" aria-hidden="true" /> {cam === "starting" ? "Starting…" : "Stop camera"}
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void fromFile(f);
              e.target.value = "";
            }}
          />
        </div>
        {status && (
          <p role="status" className="text-[13.5px] text-fg-muted">
            {status}
          </p>
        )}
      </Panel>

      <Panel title={found.length > 1 ? `Result (${found.length} codes read)` : "Result"} bodyClassName="space-y-4">
        {!latest || !info ? (
          <p className="text-[14px] leading-relaxed text-fg-muted">The code&apos;s contents show here. Links aren&apos;t opened automatically, so you can check where they go first.</p>
        ) : (
          <>
            <div className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3" aria-live="polite">
              <p className="text-[12.5px] font-medium text-fg-muted">
                {info.kind} · from {latest.from}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-all font-mono text-[15px] text-fg">{latest.text}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton text={latest.text} />
                {info.url && (
                  <a href={info.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-secondary btn-sm">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open link
                  </a>
                )}
              </div>
            </div>
            {info.rows.length > 0 && <KeyValues rows={info.rows} />}
            {info.url && !/^https:/i.test(info.url) && <p className="text-[12.5px] text-amber-300">This link isn&apos;t https, so the connection to it isn&apos;t encrypted.</p>}
            {found.length > 1 && (
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-fg">Earlier</p>
                <ul className="space-y-1.5">
                  {found.slice(1).map((f) => (
                    <li key={f.at} className="flex items-center justify-between gap-3 rounded-md bg-sunken px-3 py-1.5">
                      <span className="min-w-0 truncate font-mono text-[13px] text-fg">{f.text}</span>
                      <CopyButton text={f.text} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

export default function QrScanTools({ tool }: { tool: ToolDef }) {
  return tool.slug === "qr-scanner" ? <QrScanner /> : null;
}
