"use client";

/**
 * Audio tools: one editor shared by the edit tools (trim, volume, fade, speed,
 * tempo, pitch, reverse, normalise, silence, channels, convert), plus the
 * inspector, waveform image, spectrogram and joiner. Files are decoded,
 * edited and encoded in the browser (lib/tools/engines/audio.ts for the edits,
 * lib/media/audioIo.ts for decoding, playback and MP3/WAV); nothing is uploaded.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Pause, Play, Repeat, Trash2, X } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { stem } from "@/lib/tools/files";
import { audioPairBySlug } from "@/lib/media/audioPairs";
import {
  changePitch, changeSpeed, changeTempo, channelOp, cut, dbToGain, detectPitch, dominantFrequency, duration, fade, findSilence, frames, gain, join, levels,
  mixdown, noteOf, normalizeGain, peaks, removeSilence, resample, reverse, slice, spectrogram, timeLabel,
  type ChannelMode, type FadeCurve, type Levels, type NormalizeMode, type Pcm,
} from "@/lib/tools/engines/audio";
import { AUDIO_FORMATS, Player, decodeAudio, encodeAudio, probeAudio, type AudioFormat, type AudioProbe } from "@/lib/media/audioIo";
import { ColorField, NumberField, Segmented, Select, Slider, Toggle } from "../controls";
import { DownloadButton, KeyValues, Panel } from "../shells/parts";
import { StatGrid } from "./kit";
import { AUDIO_ACCEPT, ErrorNote, MediaDrop, Note, RangeFields, ResultFile, Waveform, Working, nextPaint, useFrame, type Range } from "./mediaKit";

// ── Shared state ────────────────────────────────────────────────────────────

interface Loaded {
  file: File;
  pcm: Pcm;
  format?: string;
  codec?: string;
}

function useDecoded() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async (file: File) => {
    setError("");
    setBusy(true);
    try {
      const d = await decodeAudio(file);
      if (!frames(d.pcm)) throw new Error("The file decoded to no audio.");
      setLoaded({ file, ...d });
    } catch (e) {
      setError((e as Error).message || "That file couldn't be opened.");
    } finally {
      setBusy(false);
    }
  };
  return { loaded, busy, error, open, clear: () => setLoaded(null) };
}

/** One Web Audio player per page; `which` says what is playing (to show the right playhead). */
function usePlayer() {
  const player = useRef<Player | null>(null);
  const [which, setWhich] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  useEffect(() => () => player.current?.dispose(), []);
  const get = () => {
    if (!player.current) {
      player.current = new Player();
      player.current.onEnd = () => setWhich(null);
    }
    return player.current;
  };
  useFrame(which !== null, () => setPos(get().position()));
  return {
    which,
    pos,
    play(id: string, p: Pcm, from = 0, to?: number, loop = false) {
      get().play(p, from, to, loop);
      setWhich(id);
    },
    stop() {
      player.current?.stop();
      setWhich(null);
    },
  };
}

type PlayerApi = ReturnType<typeof usePlayer>;

function PlayButton({ id, pcm, player, from = 0, to, label = "Play", loop = false }: { id: string; pcm: Pcm; player: PlayerApi; from?: number; to?: number; label?: string; loop?: boolean }) {
  const on = player.which === id;
  return (
    <button type="button" className={on ? "btn btn-secondary btn-sm" : "btn btn-ghost btn-sm"} onClick={() => (on ? player.stop() : player.play(id, pcm, from, to, loop))} aria-pressed={on}>
      {on ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : loop ? <Repeat className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
      {on ? "Stop" : label}
    </button>
  );
}

const db = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)} dB` : "silent");
const lufs = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)} LUFS` : "–");
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`);
const chLabel = (n: number) => (n === 1 ? "Mono" : n === 2 ? "Stereo" : `${n} channels`);

function OpenFile({ state, hint }: { state: ReturnType<typeof useDecoded>; hint?: string }) {
  if (state.loaded)
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-sunken px-3 py-2 ring-1 ring-line">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-fg">{state.loaded.file.name}</p>
          <p className="text-[12px] text-fg-muted">
            {timeLabel(duration(state.loaded.pcm), true)} · {hz(state.loaded.pcm.sampleRate)} · {chLabel(state.loaded.pcm.channels.length)}
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={state.clear} aria-label="Close this file">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  return (
    <div className="space-y-3">
      <MediaDrop accept={AUDIO_ACCEPT} onFiles={([f]) => state.open(f)} label="Open audio file" hint={hint ?? "MP3, WAV, M4A, Ogg, FLAC or the sound from a video. It stays on this device."} compact />
      {state.busy && <Working label="Reading the audio…" />}
      {state.error && <ErrorNote>{state.error}</ErrorNote>}
    </div>
  );
}

// ── Edit tools ──────────────────────────────────────────────────────────────

interface Ctx<O> {
  o: O;
  set: (patch: Partial<O>) => void;
  pcm: Pcm;
  sel: Range | null;
  setSel: (r: Range | null) => void;
}

interface EditTool<O> {
  action: string;
  suffix: string;
  defaults: O;
  /** Default output format. */
  format?: AudioFormat;
  /** The waveform selection matters (the trimmer). */
  usesSelection?: boolean;
  Options?: (c: Ctx<O>) => ReactNode;
  /** Areas to shade on the original waveform. */
  regions?: (pcm: Pcm, o: O) => Range[];
  apply: (pcm: Pcm, o: O, sel: Range | null) => { pcm: Pcm; note?: ReactNode };
}

const edit = <O,>(t: EditTool<O>) => t as unknown as EditTool<Record<string, unknown>>;

type TrimO = { mode: "keep" | "remove"; fadeIn: number; fadeOut: number };
type VolumeO = { db: number; fadeIn: number; fadeOut: number };
type FadeO = { fadeIn: number; fadeOut: number; curve: FadeCurve };
type SpeedO = { speed: number };
type TempoO = { tempo: number };
type PitchO = { semitones: number; cents: number };
type NormO = { mode: NormalizeMode; peak: number; lufs: number; ceiling: number };
type SilenceO = { threshold: number; minLength: number; keep: number; edgesOnly: boolean };
type ChannelO = { mode: ChannelMode };
type ConvertO = { rate: number; channels: "keep" | "mono" | "stereo" };

const CURVES: { value: FadeCurve; label: string; hint: string }[] = [
  { value: "smooth", label: "Smooth", hint: "S-curve, natural for music" },
  { value: "linear", label: "Linear", hint: "Even steps" },
  { value: "exponential", label: "Slow start", hint: "Quiet longer, then rises" },
  { value: "logarithmic", label: "Fast start", hint: "Rises quickly" },
];

function FadeFields({ o, set, max }: { o: { fadeIn: number; fadeOut: number }; set: (p: { fadeIn?: number; fadeOut?: number }) => void; max: number }) {
  const top = Math.max(0.5, Math.min(30, Math.floor(max / 2)));
  return (
    <div className="grid grid-cols-2 gap-3">
      <Slider label="Fade in" value={o.fadeIn} onChange={(fadeIn) => set({ fadeIn })} min={0} max={top} step={0.1} format={(v) => `${v.toFixed(1)} s`} />
      <Slider label="Fade out" value={o.fadeOut} onChange={(fadeOut) => set({ fadeOut })} min={0} max={top} step={0.1} format={(v) => `${v.toFixed(1)} s`} />
    </div>
  );
}

function LevelsNote({ pcm }: { pcm: Pcm }) {
  const lv = useMemo(() => levels(pcm), [pcm]);
  return (
    <Note>
      Now: peak {db(lv.peakDb)}, loudness {lufs(lv.lufs)}
      {lv.clipped > 0 && <>, {lv.clipped.toLocaleString()} clipped samples</>}.
    </Note>
  );
}

const EDIT_TOOLS: Record<string, EditTool<Record<string, unknown>>> = {
  "audio-trimmer": edit<TrimO>({
    action: "Trim audio",
    suffix: "trimmed",
    defaults: { mode: "keep", fadeIn: 0, fadeOut: 0 },
    usesSelection: true,
    Options: ({ o, set, pcm, sel, setSel }) => (
      <>
        <RangeFields value={sel ?? [0, duration(pcm)]} total={duration(pcm)} onChange={setSel} />
        <Segmented label="What to do with the selection" value={o.mode} onChange={(mode) => set({ mode })} options={[{ value: "keep", label: "Keep it", hint: "Cut everything else" }, { value: "remove", label: "Remove it", hint: "Join the parts around it" }]} />
        <FadeFields o={o} set={set} max={sel ? sel[1] - sel[0] : duration(pcm)} />
      </>
    ),
    apply: (pcm, o, sel) => {
      const [a, b] = sel ?? [0, duration(pcm)];
      const part = o.mode === "keep" ? slice(pcm, a, b) : cut(pcm, a, b);
      return { pcm: fade(part, o.fadeIn, o.fadeOut, "smooth") };
    },
  }),
  "audio-volume": edit<VolumeO>({
    action: "Change volume",
    suffix: "volume",
    defaults: { db: 6, fadeIn: 0, fadeOut: 0 },
    Options: ({ o, set, pcm }) => {
      const peak = levels(pcm).peakDb + o.db;
      return (
        <>
          <Slider label="Volume change" value={o.db} onChange={(v) => set({ db: v })} min={-30} max={30} step={0.5} format={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)} dB (×${dbToGain(v).toFixed(2)})`} />
          <LevelsNote pcm={pcm} />
          {peak > 0 && <Note>This pushes the peak to {db(peak)}, over full scale, so the loudest parts will distort. Lower the change, or use Normalize to get as loud as possible without clipping.</Note>}
          <FadeFields o={o} set={set} max={duration(pcm)} />
        </>
      );
    },
    apply: (pcm, o) => ({ pcm: fade(gain(pcm, o.db), o.fadeIn, o.fadeOut, "smooth") }),
  }),
  "audio-fade": edit<FadeO>({
    action: "Apply fades",
    suffix: "faded",
    defaults: { fadeIn: 2, fadeOut: 3, curve: "smooth" },
    Options: ({ o, set, pcm }) => (
      <>
        <FadeFields o={o} set={set} max={duration(pcm)} />
        <Segmented label="Curve" value={o.curve} onChange={(curve) => set({ curve })} options={CURVES} />
      </>
    ),
    apply: (pcm, o) => ({ pcm: fade(pcm, o.fadeIn, o.fadeOut, o.curve) }),
  }),
  "audio-speed": edit<SpeedO>({
    action: "Change speed",
    suffix: "speed",
    defaults: { speed: 1.25 },
    Options: ({ o, set, pcm }) => (
      <>
        <Slider label="Speed" value={o.speed} onChange={(speed) => set({ speed })} min={0.25} max={4} step={0.05} format={(v) => `${v.toFixed(2)}×`} />
        <Segmented label="Presets" value={o.speed} onChange={(speed) => set({ speed })} options={[0.5, 0.75, 1.25, 1.5, 2].map((v) => ({ value: v, label: `${v}×` }))} />
        <Note>
          Like a tape or record: faster is higher, slower is lower. New length {timeLabel(duration(pcm) / o.speed, true)}, pitch {o.speed >= 1 ? "+" : ""}
          {(12 * Math.log2(o.speed)).toFixed(1)} semitones. To keep the pitch, use Change Tempo.
        </Note>
      </>
    ),
    apply: (pcm, o) => ({ pcm: changeSpeed(pcm, o.speed) }),
  }),
  "audio-tempo": edit<TempoO>({
    action: "Change tempo",
    suffix: "tempo",
    defaults: { tempo: 1.25 },
    Options: ({ o, set, pcm }) => (
      <>
        <Slider label="Tempo" value={o.tempo} onChange={(tempo) => set({ tempo })} min={0.5} max={2} step={0.05} format={(v) => `${v.toFixed(2)}× (${v >= 1 ? "+" : ""}${Math.round((v - 1) * 100)}%)`} />
        <Segmented label="Presets" value={o.tempo} onChange={(tempo) => set({ tempo })} options={[0.75, 0.9, 1.1, 1.25, 1.5].map((v) => ({ value: v, label: `${v}×` }))} />
        <Note>
          Same pitch, new length {timeLabel(duration(pcm) / o.tempo, true)}. Speech stays clear up to about 1.5×; music sounds best within ±25%.
        </Note>
      </>
    ),
    apply: (pcm, o) => ({ pcm: changeTempo(pcm, o.tempo) }),
  }),
  "audio-pitch": edit<PitchO>({
    action: "Shift pitch",
    suffix: "pitch",
    defaults: { semitones: 2, cents: 0 },
    Options: ({ o, set }) => {
      const total = o.semitones + o.cents / 100;
      return (
        <>
          <Slider label="Semitones" value={o.semitones} onChange={(semitones) => set({ semitones })} min={-12} max={12} step={1} format={(v) => `${v > 0 ? "+" : ""}${v}`} />
          <Slider label="Fine tune" value={o.cents} onChange={(cents) => set({ cents })} min={-50} max={50} step={1} format={(v) => `${v > 0 ? "+" : ""}${v} cents`} />
          <Note>
            {total === 0 ? "No change." : `${total > 0 ? "Up" : "Down"} ${Math.abs(total).toFixed(2)} semitones (×${Math.pow(2, total / 12).toFixed(3)} in frequency). The length stays the same.`} 12 semitones is one octave.
          </Note>
        </>
      );
    },
    apply: (pcm, o) => ({ pcm: changePitch(pcm, o.semitones + o.cents / 100) }),
  }),
  "reverse-audio": edit<Record<string, never>>({
    action: "Reverse audio",
    suffix: "reversed",
    defaults: {},
    Options: () => <Note>Plays the whole clip backwards, end first.</Note>,
    apply: (pcm) => ({ pcm: reverse(pcm) }),
  }),
  "normalize-audio": edit<NormO>({
    action: "Normalize",
    suffix: "normalized",
    defaults: { mode: "peak", peak: -1, lufs: -14, ceiling: -1 },
    Options: ({ o, set, pcm }) => (
      <>
        <Segmented
          label="Normalize to"
          value={o.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "peak", label: "Peak level", hint: "Loudest sample hits the target" },
            { value: "loudness", label: "Loudness (LUFS)", hint: "How loud it sounds" },
          ]}
        />
        {o.mode === "peak" ? (
          <Slider label="Target peak" value={o.peak} onChange={(peak) => set({ peak })} min={-12} max={0} step={0.1} format={(v) => `${v.toFixed(1)} dBFS`} />
        ) : (
          <>
            <Select
              label="Target loudness"
              value={String(o.lufs)}
              onChange={(v) => set({ lufs: Number(v) })}
              options={[
                { value: "-14", label: "−14 LUFS · Spotify, YouTube, Tidal" },
                { value: "-16", label: "−16 LUFS · Apple Music, podcasts (stereo)" },
                { value: "-19", label: "−19 LUFS · Podcasts (mono)" },
                { value: "-23", label: "−23 LUFS · EBU R128 broadcast" },
                { value: "-24", label: "−24 LUFS · US broadcast (ATSC A/85)" },
                { value: "-9", label: "−9 LUFS · Loud club master" },
              ]}
            />
            <Slider label="Peak ceiling" value={o.ceiling} onChange={(ceiling) => set({ ceiling })} min={-6} max={0} step={0.1} format={(v) => `${v.toFixed(1)} dBFS`} />
          </>
        )}
        <LevelsNote pcm={pcm} />
      </>
    ),
    apply: (pcm, o) => {
      const g = normalizeGain(pcm, o.mode, o.mode === "peak" ? o.peak : o.lufs, o.ceiling);
      const note = (
        <>
          {g.db >= 0 ? "+" : ""}
          {g.db.toFixed(1)} dB applied.
          {g.limited && <> The target needed more gain than the peak ceiling allows, so it stops short; compress the audio first to get louder.</>}
        </>
      );
      return { pcm: gain(pcm, g.db), note };
    },
  }),
  "remove-silence": edit<SilenceO>({
    action: "Remove silence",
    suffix: "no-silence",
    defaults: { threshold: -45, minLength: 0.8, keep: 0.3, edgesOnly: false },
    regions: (pcm, o) => findSilence(pcm, o.threshold, o.edgesOnly ? 0.05 : o.minLength).filter(([s, e]) => !o.edgesOnly || s <= 0.0001 || e >= duration(pcm) - 0.0001),
    Options: ({ o, set }) => (
      <>
        <Slider label="Silence is below" value={o.threshold} onChange={(threshold) => set({ threshold })} min={-70} max={-20} step={1} format={(v) => `${v} dB`} />
        <Toggle label="Only trim the start and end" checked={o.edgesOnly} onChange={(edgesOnly) => set({ edgesOnly })} />
        {!o.edgesOnly && (
          <>
            <Slider label="Shorten pauses longer than" value={o.minLength} onChange={(minLength) => set({ minLength })} min={0.2} max={5} step={0.1} format={(v) => `${v.toFixed(1)} s`} />
            <Slider label="Leave this much of each pause" value={o.keep} onChange={(keep) => set({ keep })} min={0} max={Math.max(0.1, Math.min(2, o.minLength))} step={0.05} format={(v) => `${v.toFixed(2)} s`} />
          </>
        )}
        <Note>Shaded areas on the waveform are the silences that will be cut. Raise the level if background noise hides the pauses.</Note>
      </>
    ),
    apply: (pcm, o) => {
      const r = removeSilence(pcm, { thresholdDb: o.threshold, minLength: o.edgesOnly ? 0.05 : o.minLength, keep: o.keep, edgesOnly: o.edgesOnly });
      return { pcm: r.pcm, note: <>{r.removed.toFixed(1)} s removed from {r.pauses} {r.pauses === 1 ? "pause" : "pauses"}.</> };
    },
  }),
  "stereo-to-mono": edit<ChannelO>({
    action: "Convert channels",
    suffix: "channels",
    defaults: { mode: "mono" },
    Options: ({ o, set, pcm }) => (
      <>
        <Segmented
          label="Make it"
          value={o.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "mono", label: "Mono", hint: "Mix both sides together" },
            { value: "stereo", label: "Stereo", hint: "Same sound on both sides" },
            { value: "swap", label: "Swap sides", hint: "Left ↔ right" },
            { value: "left", label: "Left only", hint: "As a mono file" },
            { value: "right", label: "Right only", hint: "As a mono file" },
            { value: "invert-right", label: "Fix phase", hint: "Flip the right channel" },
          ]}
        />
        <Note>
          This file is {chLabel(pcm.channels.length).toLowerCase()}. &ldquo;Fix phase&rdquo; repairs a stereo file whose sound disappears when played in mono.
        </Note>
      </>
    ),
    apply: (pcm, o) => ({ pcm: channelOp(pcm, o.mode) }),
  }),
  "audio-converter": edit<ConvertO>({
    action: "Convert",
    suffix: "",
    defaults: { rate: 0, channels: "keep" },
    format: "wav16",
    Options: ({ o, set, pcm }) => (
      <>
        <Select
          label="Sample rate"
          value={String(o.rate)}
          onChange={(v) => set({ rate: Number(v) })}
          options={[
            { value: "0", label: `Keep (${hz(pcm.sampleRate)})` },
            { value: "48000", label: "48 kHz · video" },
            { value: "44100", label: "44.1 kHz · CD, music" },
            { value: "32000", label: "32 kHz" },
            { value: "22050", label: "22.05 kHz" },
            { value: "16000", label: "16 kHz · speech recognition" },
            { value: "8000", label: "8 kHz · telephone" },
          ]}
        />
        <Segmented label="Channels" value={o.channels} onChange={(channels) => set({ channels })} options={[{ value: "keep", label: "Keep" }, { value: "mono", label: "Mono" }, { value: "stereo", label: "Stereo" }]} />
      </>
    ),
    apply: (pcm, o) => {
      let p = o.rate ? resample(pcm, o.rate) : pcm;
      if (o.channels !== "keep") p = channelOp(p, o.channels);
      return { pcm: p };
    },
  }),
};

function OutputFormat({ format, setFormat, kbps, setKbps }: { format: AudioFormat; setFormat: (f: AudioFormat) => void; kbps: number; setKbps: (k: number) => void }) {
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <Segmented label="Save as" value={format} onChange={setFormat} options={AUDIO_FORMATS} />
      {format === "mp3" && <Segmented label="MP3 quality" value={kbps} onChange={setKbps} options={[{ value: 128, label: "128 kbps", hint: "Speech, small" }, { value: 192, label: "192 kbps", hint: "Good for music" }, { value: 320, label: "320 kbps", hint: "Highest" }]} />}
    </div>
  );
}

function EditStudio({ slug, tool }: { slug: string; tool: EditTool<Record<string, unknown>> }) {
  const src = useDecoded();
  const player = usePlayer();
  const [o, setO] = useState(tool.defaults);
  const set = (patch: Partial<typeof o>) => setO((cur) => ({ ...cur, ...patch }));
  const [sel, setSel] = useState<Range | null>(null);
  const [format, setFormat] = useState<AudioFormat>(tool.format ?? "mp3");
  const [kbps, setKbps] = useState(192);
  const [result, setResult] = useState<{ pcm: Pcm; note?: ReactNode; file?: { name: string; bytes: Uint8Array; type: string } } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const pcm = src.loaded?.pcm;

  // A new file or new settings make the old result stale.
  useEffect(() => {
    setResult(null);
    player.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcm, o, sel, format, kbps]);
  useEffect(() => {
    if (pcm && tool.usesSelection) setSel([0, duration(pcm)]);
    else setSel(null);
  }, [pcm, tool.usesSelection]);

  const regions = useMemo(() => (pcm && tool.regions ? tool.regions(pcm, o) : undefined), [pcm, o, tool]);

  const run = async () => {
    if (!pcm || !src.loaded) return;
    setError("");
    setBusy("Working on it…");
    await nextPaint();
    try {
      const r = tool.apply(pcm, o, sel);
      if (!frames(r.pcm)) throw new Error("Nothing is left after that edit. Select a longer part.");
      setBusy(format === "mp3" ? "Encoding MP3…" : "Saving WAV…");
      await nextPaint();
      const enc = await encodeAudio(r.pcm, format, kbps);
      const base = stem(src.loaded.file.name);
      setResult({ ...r, file: { name: `${base}${tool.suffix ? `-${tool.suffix}` : ""}.${enc.ext}`, bytes: enc.bytes, type: enc.type } });
    } catch (e) {
      setError((e as Error).message || "Something went wrong.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Audio" bodyClassName="space-y-5">
        <OpenFile state={src} />
        {pcm && (
          <>
            {tool.Options?.({ o, set, pcm, sel, setSel })}
            <OutputFormat format={format} setFormat={setFormat} kbps={kbps} setKbps={setKbps} />
            <button type="button" className="btn btn-primary w-full" onClick={run} disabled={!!busy}>
              {tool.action}
            </button>
            {busy && <Working label={busy} />}
            {error && <ErrorNote>{error}</ErrorNote>}
          </>
        )}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel
          title="Original"
          actions={
            pcm && (
              <>
                {sel && tool.usesSelection && <PlayButton id="sel" pcm={pcm} player={player} from={sel[0]} to={sel[1]} label="Play selection" />}
                <PlayButton id="src" pcm={pcm} player={player} />
              </>
            )
          }
        >
          {pcm ? (
            <Waveform
              pcm={pcm}
              selection={tool.usesSelection ? sel : null}
              onSelect={tool.usesSelection ? (r) => setSel(r) : undefined}
              onSeek={(t) => player.play("src", pcm, t)}
              position={player.which === "src" || player.which === "sel" ? player.pos : null}
              regions={regions}
            />
          ) : (
            <p className="py-10 text-center text-[14px] text-fg-muted">Open an audio file to see its waveform.</p>
          )}
        </Panel>
        {result && (
          <Panel title="Result" actions={<PlayButton id="out" pcm={result.pcm} player={player} />}>
            <div className="space-y-3">
              <Waveform pcm={result.pcm} color="#2cb67d" onSeek={(t) => player.play("out", result.pcm, t)} position={player.which === "out" ? player.pos : null} height={110} />
              {result.note && <Note>{result.note}</Note>}
              {result.file && <ResultFile {...result.file} extra={`${timeLabel(duration(result.pcm), true)} · ${chLabel(result.pcm.channels.length)} · ${hz(result.pcm.sampleRate)}`} />}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Inspector ───────────────────────────────────────────────────────────────

function Inspector() {
  const src = useDecoded();
  const player = usePlayer();
  const [probe, setProbe] = useState<AudioProbe | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const file = src.loaded?.file;
  useEffect(() => {
    setProbe(null);
    if (!file) return;
    probeAudio(file).then(setProbe, () => setProbe({ tags: {} }));
  }, [file]);
  useEffect(() => {
    if (!probe?.cover) return setCover(null);
    const u = URL.createObjectURL(new Blob([probe.cover.data as Uint8Array<ArrayBuffer>], { type: probe.cover.type }));
    setCover(u);
    return () => URL.revokeObjectURL(u);
  }, [probe]);
  const pcm = src.loaded?.pcm;
  const lv: Levels | null = useMemo(() => (pcm ? levels(pcm) : null), [pcm]);
  const freq = useMemo(() => (pcm ? dominantFrequency(mixdown(pcm), pcm.sampleRate) : 0), [pcm]);
  const bitrate = probe?.bitrate ?? (file && probe?.duration ? (file.size * 8) / probe.duration : null);
  const report = () =>
    [
      ["File", file?.name],
      ["Size", file && `${file.size} bytes`],
      ["Container", probe?.format],
      ["Codec", probe?.codecString ?? probe?.codec],
      ["Duration", pcm && timeLabel(duration(pcm), true)],
      ["Sample rate", probe?.sampleRate && hz(probe.sampleRate)],
      ["Channels", probe?.channels && chLabel(probe.channels)],
      ["Bitrate", bitrate && `${Math.round(bitrate / 1000)} kbps`],
      ["Peak", lv && db(lv.peakDb)],
      ["RMS", lv && db(lv.rmsDb)],
      ["Loudness", lv && lufs(lv.lufs)],
      ["Clipped samples", lv?.clipped],
      ...Object.entries(probe?.tags ?? {}),
    ]
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Audio file" bodyClassName="space-y-4">
        <OpenFile state={src} hint="Any audio file, or a video to inspect its soundtrack. Nothing is uploaded." />
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="Cover art" className="w-full rounded-lg ring-1 ring-line" />
        )}
        {pcm && <DownloadButton data={report} filename={`${stem(file!.name)}-info.txt`} label="Save report" />}
      </Panel>
      <div className="min-w-0 space-y-4">
        {pcm && lv ? (
          <>
            <Panel title="Waveform" actions={<PlayButton id="src" pcm={pcm} player={player} />}>
              <Waveform pcm={pcm} onSeek={(t) => player.play("src", pcm, t)} position={player.which === "src" ? player.pos : null} />
            </Panel>
            <StatGrid
              items={[
                { label: "Duration", value: timeLabel(duration(pcm), true), strong: true },
                { label: "Loudness", value: lufs(lv.lufs), hint: "Integrated, EBU R128" },
                { label: "Peak", value: db(lv.peakDb), hint: lv.clipped ? `${lv.clipped.toLocaleString()} clipped samples` : "No clipping" },
                { label: "Sample rate", value: hz(probe?.sampleRate ?? pcm.sampleRate) },
                { label: "Channels", value: chLabel(probe?.channels ?? pcm.channels.length) },
                { label: "Bitrate", value: bitrate ? `${Math.round(bitrate / 1000)} kbps` : "–", hint: probe?.bitrate ? undefined : "Average, from the file size" },
              ]}
            />
            <Panel title="Details">
              <KeyValues
                rows={(
                  [
                    ["Container", probe?.format ?? "…"],
                    ["Codec", probe?.codecString ? `${probe.codec} (${probe.codecString})` : probe?.codec ?? "…"],
                    ["MIME type", probe?.mime],
                    ["RMS level", db(lv.rmsDb)],
                    ["DC offset", `${(lv.dcOffset * 100).toFixed(3)}%`],
                    ["Strongest frequency", freq ? `${hz(freq)}${noteOf(freq) ? ` (${noteOf(freq)!.label})` : ""}` : "–"],
                    ...Object.entries(probe?.tags ?? {}),
                  ] as [string, string | undefined][]
                ).filter(([, v]) => v)}
              />
            </Panel>
          </>
        ) : (
          <Panel title="Details">
            <p className="py-8 text-center text-[14px] text-fg-muted">Open a file to see its format, levels and tags.</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

// ── Waveform image ──────────────────────────────────────────────────────────

type WaveStyle = "bars" | "mirror" | "line" | "filled";

function drawWaveImage(pcm: Pcm, o: { style: WaveStyle; width: number; height: number; color: string; bg: string; transparent: boolean; bar: number; gap: number; round: boolean; normalize: boolean }): { svg: string; draw: (ctx: CanvasRenderingContext2D) => void } {
  const mono = mixdown(pcm);
  const W = o.width, H = o.height;
  const step = o.style === "bars" || o.style === "mirror" ? o.bar + o.gap : 1;
  const count = Math.max(1, Math.floor(W / step));
  const { min, max } = peaks(mono, count);
  let top = 1;
  if (o.normalize) top = Math.max(1e-6, ...Array.from(max), ...Array.from(min, (v) => -v));
  const shapes: string[] = [];
  const ops: ((ctx: CanvasRenderingContext2D) => void)[] = [];
  const r = o.round ? Math.min(o.bar / 2, 6) : 0;
  if (o.style === "bars" || o.style === "mirror") {
    for (let i = 0; i < count; i++) {
      const amp = Math.max(Math.abs(max[i]), Math.abs(min[i])) / top;
      const h = Math.max(o.bar, amp * (o.style === "mirror" ? H : H) * 0.96);
      const x = i * step + o.gap / 2;
      const y = o.style === "mirror" ? (H - h) / 2 : H - h;
      shapes.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${o.bar}" height="${h.toFixed(1)}" rx="${r}"/>`);
      ops.push((ctx) => {
        ctx.beginPath();
        ctx.roundRect(x, y, o.bar, h, r);
        ctx.fill();
      });
    }
  } else {
    const mid = H / 2;
    const ys = Array.from({ length: count }, (_, i) => [mid - (max[i] / top) * mid * 0.96, mid - (min[i] / top) * mid * 0.96]);
    if (o.style === "filled") {
      const d = `M0 ${mid} ` + ys.map(([t], i) => `L${i} ${t.toFixed(1)}`).join(" ") + " " + ys.map(([, b], i) => `L${count - 1 - i} ${ys[count - 1 - i][1].toFixed(1)}`).join(" ") + " Z";
      shapes.push(`<path d="${d}"/>`);
      ops.push((ctx) => ctx.fill(new Path2D(d)));
    } else {
      // One point per pixel, alternating between the column's top and bottom: reads as a classic oscilloscope line.
      const centre = ys.map(([t, b], i) => `${i ? "L" : "M"}${i} ${(i % 2 ? t : b).toFixed(1)}`).join(" ");
      shapes.push(`<path d="${centre}" fill="none" stroke="${o.color}" stroke-width="1.5" stroke-linejoin="round"/>`);
      ops.push((ctx) => {
        ctx.strokeStyle = o.color;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = "round";
        ctx.stroke(new Path2D(centre));
      });
    }
  }
  const bg = o.transparent ? "" : `<rect width="100%" height="100%" fill="${o.bg}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}<g fill="${o.color}">${shapes.join("")}</g></svg>`;
  return {
    svg,
    draw: (ctx) => {
      ctx.clearRect(0, 0, W, H);
      if (!o.transparent) {
        ctx.fillStyle = o.bg;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.fillStyle = o.color;
      ops.forEach((f) => f(ctx));
    },
  };
}

function WaveformImage() {
  const src = useDecoded();
  const [o, setO] = useState({ style: "mirror" as WaveStyle, width: 1200, height: 240, color: "#7f5af0", bg: "#0f0e17", transparent: true, bar: 4, gap: 2, round: true, normalize: true });
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const canvas = useRef<HTMLCanvasElement>(null);
  const pcm = src.loaded?.pcm;
  const art = useMemo(() => (pcm ? drawWaveImage(pcm, o) : null), [pcm, o]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !art) return;
    c.width = o.width;
    c.height = o.height;
    art.draw(c.getContext("2d")!);
  }, [art, o.width, o.height]);
  const png = () =>
    new Promise<void>((resolve) =>
      canvas.current?.toBlob((b) => {
        if (b) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(b);
          a.download = `${stem(src.loaded!.file.name)}-waveform.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        resolve();
      }, "image/png"),
    );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Design" bodyClassName="space-y-5">
        <OpenFile state={src} />
        <Segmented label="Style" value={o.style} onChange={(style) => set({ style })} options={[{ value: "mirror", label: "Bars, centred" }, { value: "bars", label: "Bars, from the bottom" }, { value: "filled", label: "Filled wave" }, { value: "line", label: "Line" }]} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Width" value={o.width} onChange={(width) => set({ width: Math.max(100, Math.min(6000, width)) })} min={100} max={6000} suffix="px" />
          <NumberField label="Height" value={o.height} onChange={(height) => set({ height: Math.max(20, Math.min(2000, height)) })} min={20} max={2000} suffix="px" />
        </div>
        {(o.style === "bars" || o.style === "mirror") && (
          <div className="grid grid-cols-2 gap-3">
            <Slider label="Bar width" value={o.bar} onChange={(bar) => set({ bar })} min={1} max={24} format={(v) => `${v} px`} />
            <Slider label="Gap" value={o.gap} onChange={(gap) => set({ gap })} min={0} max={16} format={(v) => `${v} px`} />
          </div>
        )}
        <ColorField label="Wave colour" value={o.color} onChange={(color) => set({ color })} />
        <Toggle label="Transparent background" checked={o.transparent} onChange={(transparent) => set({ transparent })} />
        {!o.transparent && <ColorField label="Background" value={o.bg} onChange={(bg) => set({ bg })} />}
        {(o.style === "bars" || o.style === "mirror") && <Toggle label="Rounded bars" checked={o.round} onChange={(round) => set({ round })} />}
        <Toggle label="Fill the height" hint="Scale so the loudest part reaches the edge" checked={o.normalize} onChange={(normalize) => set({ normalize })} />
      </Panel>
      <Panel
        title="Preview"
        actions={
          art && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={png}>
                PNG
              </button>
              <DownloadButton data={art.svg} filename={`${stem(src.loaded!.file.name)}-waveform.svg`} type="image/svg+xml" label="SVG" />
            </>
          )
        }
      >
        {art ? (
          <div className="overflow-hidden rounded-lg ring-1 ring-line" style={{ background: "repeating-conic-gradient(#1c1b25 0% 25%, #24232f 0% 50%) 0 0/20px 20px" }}>
            <canvas ref={canvas} className="block h-auto w-full" aria-label="Waveform image preview" />
          </div>
        ) : (
          <p className="py-10 text-center text-[14px] text-fg-muted">Open an audio file to draw its waveform.</p>
        )}
      </Panel>
    </div>
  );
}

// ── Spectrogram ─────────────────────────────────────────────────────────────

/** A perceptual dark-to-bright colour ramp (close to "magma"). */
const RAMP: [number, number, number][] = [
  [0, 0, 4], [28, 16, 68], [79, 18, 123], [129, 37, 129], [181, 54, 122], [229, 80, 100], [251, 135, 97], [254, 194, 135], [252, 253, 191],
];
function rampColor(t: number, gray: boolean): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  if (gray) return [x * 255, x * 255, x * 255];
  const p = x * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(p));
  const f = p - i;
  return [0, 1, 2].map((k) => RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f) as [number, number, number];
}

function Spectrogram() {
  const src = useDecoded();
  const player = usePlayer();
  const [o, setO] = useState({ size: 2048, scale: "log" as "log" | "linear", maxHz: 0, range: 90, gray: false });
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const canvas = useRef<HTMLCanvasElement>(null);
  const pcm = src.loaded?.pcm;
  const [busy, setBusy] = useState(false);
  const [spec, setSpec] = useState<ReturnType<typeof spectrogram> | null>(null);
  const mono = useMemo(() => (pcm ? mixdown(pcm) : null), [pcm]);
  useEffect(() => {
    if (!pcm || !mono) return setSpec(null);
    let live = true;
    setBusy(true);
    nextPaint().then(() => {
      if (!live) return;
      setSpec(spectrogram(mono, pcm.sampleRate, o.size, 1400));
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [pcm, mono, o.size]);
  const nyquist = (pcm?.sampleRate ?? 48000) / 2;
  const top = o.maxHz || nyquist;
  const H = 512;

  useEffect(() => {
    const c = canvas.current;
    if (!c || !spec) return;
    const W = spec.columns.length;
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(W, H);
    const bins = spec.size / 2;
    const binHz = spec.sampleRate / spec.size;
    const lo = 20;
    for (let y = 0; y < H; y++) {
      const frac = 1 - y / (H - 1);
      const f = o.scale === "log" ? lo * Math.pow(top / lo, frac) : frac * top;
      const bin = Math.min(bins - 1, Math.max(0, Math.round(f / binHz)));
      for (let x = 0; x < W; x++) {
        const v = spec.columns[x][bin];
        const [r, g, b] = rampColor((v + o.range) / o.range, o.gray);
        const k = (y * W + x) * 4;
        img.data[k] = r;
        img.data[k + 1] = g;
        img.data[k + 2] = b;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [spec, o.scale, o.range, o.gray, top]);

  const freq = useMemo(() => (mono && pcm ? dominantFrequency(mono, pcm.sampleRate) : 0), [mono, pcm]);
  const pitchNow = useMemo(() => {
    if (!mono || !pcm || player.which !== "src") return 0;
    const start = Math.max(0, Math.round(player.pos * pcm.sampleRate) - 1024);
    return detectPitch(mono.subarray(start, start + 2048), pcm.sampleRate);
  }, [mono, pcm, player.which, player.pos]);
  const ticks = (o.scale === "log" ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000] : [0.25, 0.5, 0.75].map((f) => Math.round(top * f))).filter((f) => f < top && f > 20);
  const yOf = (f: number) => (o.scale === "log" ? 1 - Math.log(f / 20) / Math.log(top / 20) : 1 - f / top);
  const png = () =>
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${stem(src.loaded!.file.name)}-spectrogram.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <Panel title="Settings" bodyClassName="space-y-5">
        <OpenFile state={src} />
        <Segmented label="Frequency scale" value={o.scale} onChange={(scale) => set({ scale })} options={[{ value: "log", label: "Log", hint: "Like hearing: octaves equal" }, { value: "linear", label: "Linear", hint: "Hz evenly spaced" }]} />
        <Select
          label="Top frequency"
          value={String(o.maxHz)}
          onChange={(v) => set({ maxHz: Number(v) })}
          options={[
            { value: "0", label: `Everything (${hz(nyquist)})` },
            { value: "16000", label: "16 kHz" },
            { value: "8000", label: "8 kHz · speech" },
            { value: "4000", label: "4 kHz" },
            { value: "2000", label: "2 kHz · notes and hum" },
          ]}
        />
        <Segmented label="Detail" value={o.size} onChange={(size) => set({ size })} options={[{ value: 1024, label: "Time", hint: "Sharper in time" }, { value: 2048, label: "Balanced" }, { value: 8192, label: "Pitch", hint: "Sharper in frequency" }]} />
        <Slider label="Dynamic range" value={o.range} onChange={(range) => set({ range })} min={40} max={130} step={5} format={(v) => `${v} dB`} />
        <Toggle label="Greyscale" checked={o.gray} onChange={(gray) => set({ gray })} />
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel
          title="Spectrogram"
          actions={
            pcm && (
              <>
                <PlayButton id="src" pcm={pcm} player={player} />
                <button type="button" className="btn btn-secondary btn-sm" onClick={png} disabled={!spec}>
                  Save PNG
                </button>
              </>
            )
          }
        >
          {pcm ? (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg bg-black ring-1 ring-line">
                <canvas ref={canvas} className="block h-[340px] w-full" style={{ imageRendering: "auto" }} aria-label="Spectrogram: time left to right, frequency bottom to top, brightness is loudness" />
                {ticks.map((f) => (
                  <span key={f} className="pointer-events-none absolute left-1 -translate-y-1/2 rounded bg-black/60 px-1 font-mono text-[10px] text-white/80" style={{ top: `${yOf(f) * 100}%` }}>
                    {hz(f)}
                  </span>
                ))}
                {player.which === "src" && <div className="absolute inset-y-0 w-px bg-white" style={{ left: `${(player.pos / duration(pcm)) * 100}%` }} aria-hidden="true" />}
                {busy && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <Working label="Analysing…" />
                  </div>
                )}
              </div>
              <div className="flex justify-between font-mono text-[11px] text-fg-subtle">
                <span>0:00</span>
                <span>{timeLabel(duration(pcm), true)}</span>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-[14px] text-fg-muted">Open an audio file to see its frequencies over time.</p>
          )}
        </Panel>
        {pcm && (
          <StatGrid
            items={[
              { label: "Strongest frequency", value: freq ? hz(freq) : "–", hint: noteOf(freq) ? `Nearest note ${noteOf(freq)!.label} (${noteOf(freq)!.cents >= 0 ? "+" : ""}${noteOf(freq)!.cents} cents)` : undefined, strong: true },
              { label: "Pitch at the playhead", value: pitchNow ? hz(pitchNow) : "–", hint: pitchNow ? noteOf(pitchNow)!.label : "Press Play to follow the pitch" },
              { label: "Sample rate", value: hz(pcm.sampleRate), hint: `Shows up to ${hz(nyquist)}` },
            ]}
          />
        )}
      </div>
    </div>
  );
}

// ── Joiner ──────────────────────────────────────────────────────────────────

interface Clip {
  id: number;
  file: File;
  pcm: Pcm;
}

let clipSeq = 0;

function Joiner() {
  const player = usePlayer();
  const [clips, setClips] = useState<Clip[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [o, setO] = useState({ mode: "gap" as "gap" | "crossfade", gap: 0.5, crossfade: 2, normalize: false });
  const set = (p: Partial<typeof o>) => setO((c) => ({ ...c, ...p }));
  const [format, setFormat] = useState<AudioFormat>("mp3");
  const [kbps, setKbps] = useState(192);
  const [result, setResult] = useState<{ pcm: Pcm; file: { name: string; bytes: Uint8Array; type: string } } | null>(null);
  useEffect(() => setResult(null), [clips, o, format, kbps]);

  const add = async (files: File[]) => {
    setError("");
    for (const [k, f] of files.entries()) {
      setBusy(`Reading ${f.name} (${k + 1} of ${files.length})…`);
      try {
        const d = await decodeAudio(f);
        setClips((cur) => [...cur, { id: ++clipSeq, file: f, pcm: d.pcm }]);
      } catch (e) {
        setError(`${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy("");
  };
  const move = (i: number, d: number) =>
    setClips((cur) => {
      const next = cur.slice();
      const [c] = next.splice(i, 1);
      next.splice(i + d, 0, c);
      return next;
    });

  const run = async () => {
    setError("");
    setBusy("Joining…");
    await nextPaint();
    try {
      const rate = Math.max(...clips.map((c) => c.pcm.sampleRate));
      const ch = Math.max(...clips.map((c) => c.pcm.channels.length));
      let parts = clips.map((c) => resample(c.pcm, rate));
      if (ch === 2) parts = parts.map((p) => channelOp(p, "stereo"));
      if (o.normalize) parts = parts.map((p) => gain(p, normalizeGain(p, "loudness", -16, -1).db));
      const pcm = join(parts, o.mode === "gap" ? { gap: o.gap } : { crossfade: o.crossfade });
      setBusy(format === "mp3" ? "Encoding MP3…" : "Saving WAV…");
      await nextPaint();
      const enc = await encodeAudio(pcm, format, kbps);
      setResult({ pcm, file: { name: `joined-audio.${enc.ext}`, bytes: enc.bytes, type: enc.type } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const total = clips.reduce((a, c) => a + duration(c.pcm), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel title="Settings" bodyClassName="space-y-5">
        <Segmented label="Between clips" value={o.mode} onChange={(mode) => set({ mode })} options={[{ value: "gap", label: "Gap", hint: "Silence between" }, { value: "crossfade", label: "Crossfade", hint: "Blend into the next" }]} />
        {o.mode === "gap" ? (
          <Slider label="Silence between clips" value={o.gap} onChange={(gap) => set({ gap })} min={0} max={10} step={0.1} format={(v) => `${v.toFixed(1)} s`} />
        ) : (
          <Slider label="Crossfade length" value={o.crossfade} onChange={(crossfade) => set({ crossfade })} min={0.1} max={12} step={0.1} format={(v) => `${v.toFixed(1)} s`} />
        )}
        <Toggle label="Even out the volume" hint="Bring every clip to the same loudness (−16 LUFS)" checked={o.normalize} onChange={(normalize) => set({ normalize })} />
        <OutputFormat format={format} setFormat={setFormat} kbps={kbps} setKbps={setKbps} />
        <button type="button" className="btn btn-primary w-full" onClick={run} disabled={clips.length < 2 || !!busy}>
          Join {clips.length || ""} clips
        </button>
        {busy && <Working label={busy} />}
        {error && <ErrorNote>{error}</ErrorNote>}
      </Panel>
      <div className="min-w-0 space-y-4">
        <Panel title={clips.length ? `Clips (${clips.length}, ${timeLabel(total)} in all)` : "Clips"}>
          <div className="space-y-3">
            {clips.map((c, i) => (
              <div key={c.id} className="space-y-1.5 rounded-lg bg-sunken p-2.5 ring-1 ring-line">
                <div className="flex items-center gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-raised font-mono text-[12px] text-fg-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-fg">{c.file.name}</span>
                  <span className="font-mono text-[12px] text-fg-muted">{timeLabel(duration(c.pcm))}</span>
                  <PlayButton id={`c${c.id}`} pcm={c.pcm} player={player} label="" />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} disabled={i === clips.length - 1} aria-label="Move down">
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClips((cur) => cur.filter((x) => x.id !== c.id))} aria-label={`Remove ${c.file.name}`}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <Waveform pcm={c.pcm} height={44} />
              </div>
            ))}
            <MediaDrop accept={AUDIO_ACCEPT} multiple onFiles={add} label={clips.length ? "Add more clips" : "Open audio files"} hint={clips.length ? undefined : "Choose two or more files. They're joined in the order shown; use the arrows to reorder."} compact={clips.length > 0} />
          </div>
        </Panel>
        {result && (
          <Panel title="Result" actions={<PlayButton id="out" pcm={result.pcm} player={player} />}>
            <div className="space-y-3">
              <Waveform pcm={result.pcm} color="#2cb67d" onSeek={(t) => player.play("out", result.pcm, t)} position={player.which === "out" ? player.pos : null} height={110} />
              <ResultFile {...result.file} extra={timeLabel(duration(result.pcm), true)} />
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

export default function AudioTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "audio-inspector") return <Inspector />;
  if (tool.slug === "audio-waveform") return <WaveformImage />;
  if (tool.slug === "audio-spectrogram") return <Spectrogram />;
  if (tool.slug === "audio-joiner") return <Joiner />;
  // Format pages ("m4a-to-mp3"): the converter, saving to that format by default.
  const pair = audioPairBySlug(tool.slug);
  if (pair) return <EditStudio slug={tool.slug} tool={{ ...EDIT_TOOLS["audio-converter"], action: `Convert to ${pair.to.toUpperCase()}`, format: pair.to === "mp3" ? "mp3" : "wav16" }} />;
  const spec = EDIT_TOOLS[tool.slug];
  return spec ? <EditStudio slug={tool.slug} tool={spec} /> : null;
}
