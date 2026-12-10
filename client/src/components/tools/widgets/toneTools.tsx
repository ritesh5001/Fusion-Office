"use client";

/**
 * Live tone tools: tone generator, noise, metronome, frequency sweep, binaural
 * beats and DTMF. Sound is made with Web Audio nodes while you listen; the
 * download renders the same settings to samples (lib/tools/engines/tone.ts)
 * and saves them as MP3 or WAV.
 */
import { useEffect, useRef, useState } from "react";
import { Download, Minus, Play, Plus, Square } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { noteOf, timeLabel, type Pcm } from "@/lib/tools/engines/audio";
import { DTMF, binaural, binauralPair, click, clickInterval, dtmf, dtmfKeys, metronome, noise, noiseSamples, rng, sweep, sweepFrequency, tone, type NoiseColor, type Wave } from "@/lib/tools/engines/tone";
import { encodeAudio, type AudioFormat } from "@/lib/media/audioIo";
import { LiveShell } from "../shells/LiveShell";
import { NumberField, Segmented, Select, Slider, TextInput, Toggle } from "../controls";
import { cn } from "@/lib/cn";
import { ErrorNote, Note, Working, useFrame } from "./mediaKit";

// ── Shared ──────────────────────────────────────────────────────────────────

/** One AudioContext per page, made on the first click (browsers require a gesture). */
function useAudio() {
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => () => void ctx.current?.close().catch(() => {}), []);
  return () => {
    if (!ctx.current) ctx.current = new AudioContext();
    ctx.current.resume().catch(() => {});
    return ctx.current;
  };
}

const dbGain = (db: number) => (db <= -60 ? 0 : Math.pow(10, db / 20));
const hzLabel = (v: number) => (v >= 1000 ? `${+(v / 1000).toFixed(v >= 10000 ? 1 : 3)} kHz` : `${+v.toFixed(v < 10 ? 2 : 1)} Hz`);

/** Frequency slider on a log scale (20 Hz – 20 kHz feels even). */
function FreqSlider({ label, value, onChange, min = 20, max = 20000 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const toPos = (f: number) => Math.log(f / min) / Math.log(max / min);
  const fromPos = (p: number) => min * Math.pow(max / min, p);
  return (
    <div className="space-y-2">
      <Slider label={label} value={Math.round(toPos(value) * 1000)} onChange={(p) => onChange(Math.round(fromPos(p / 1000) * 10) / 10)} min={0} max={1000} format={() => hzLabel(value)} />
      <NumberField label={`${label} (Hz)`} value={value} onChange={(v) => onChange(Math.max(min, Math.min(max, v || min)))} min={min} max={max} step={0.1} suffix="Hz" />
    </div>
  );
}

function Volume({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return <Slider label="Volume" value={value} onChange={onChange} min={-60} max={0} step={1} format={(v) => (v <= -60 ? "Off" : `${v} dB`)} />;
}

const SAFE = "Start quietly and turn up slowly: test tones can be much louder than music, especially high ones in headphones.";

/** Duration and format choice plus a button that renders and saves the sound. */
function Save({ render, name, durations = [5, 10, 30, 60], unit = "s" }: { render: (seconds: number) => Pcm; name: string; durations?: number[]; unit?: "s" | "min" }) {
  const [seconds, setSeconds] = useState(durations[1] ?? durations[0]);
  const [format, setFormat] = useState<AudioFormat>("wav16");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    await new Promise((r) => setTimeout(r, 30));
    try {
      const pcm = render(unit === "min" ? seconds * 60 : seconds);
      const enc = await encodeAudio(pcm, format, 192);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([enc.bytes as Uint8Array<ArrayBuffer>], { type: enc.type }));
      a.download = `${name}.${enc.ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 border-t border-line pt-4">
      {durations.length > 1 ? (
        <Segmented label="Save a recording" value={seconds} onChange={setSeconds} options={durations.map((d) => ({ value: d, label: `${d} ${unit}` }))} />
      ) : (
        <p className="text-[13px] font-medium text-fg">Save as a file</p>
      )}
      <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: "wav16", label: "WAV", hint: "Exact, larger" }, { value: "mp3", label: "MP3", hint: "Small" }]} />
      <button type="button" className="btn btn-secondary w-full" onClick={save} disabled={busy}>
        <Download className="h-4 w-4" aria-hidden="true" /> Download
      </button>
      {busy && <Working label="Rendering…" />}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}

function StartStop({ on, toggle, label = "Play" }: { on: boolean; toggle: () => void; label?: string }) {
  return (
    <button type="button" className="btn btn-primary btn-lg min-w-36" onClick={toggle}>
      {on ? <Square className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
      {on ? "Stop" : label}
    </button>
  );
}

/** Space starts and stops (unless typing in a field). */
function useSpace(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable) return;
      e.preventDefault();
      ref.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function BigReadout({ value, sub }: { value: string; sub?: string }) {
  return (
    <div className="text-center">
      <p className="font-display text-[clamp(44px,9vw,88px)] font-bold leading-none tracking-[-0.03em] text-fg tabular-nums" aria-live="polite">
        {value}
      </p>
      {sub && <p className="mt-3 text-[15px] text-fg-muted">{sub}</p>}
    </div>
  );
}

// ── Tone generator ──────────────────────────────────────────────────────────

const WAVES: { value: Wave; label: string }[] = [
  { value: "sine", label: "Sine" },
  { value: "square", label: "Square" },
  { value: "sawtooth", label: "Sawtooth" },
  { value: "triangle", label: "Triangle" },
];

function ToneGenerator() {
  const audio = useAudio();
  const nodes = useRef<{ osc: OscillatorNode; gain: GainNode; pan: StereoPannerNode } | null>(null);
  const [on, setOn] = useState(false);
  const [freq, setFreq] = useState(440);
  const [wave, setWave] = useState<Wave>("sine");
  const [vol, setVol] = useState(-18);
  const [side, setSide] = useState<"both" | "left" | "right">("both");

  const stop = () => {
    const n = nodes.current;
    if (!n) return;
    const t = n.gain.context.currentTime;
    n.gain.gain.setTargetAtTime(0, t, 0.015);
    n.osc.stop(t + 0.1);
    nodes.current = null;
    setOn(false);
  };
  const start = () => {
    const ctx = audio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    osc.type = wave;
    osc.frequency.value = freq;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(dbGain(vol), ctx.currentTime, 0.015);
    pan.pan.value = side === "left" ? -1 : side === "right" ? 1 : 0;
    osc.connect(gain).connect(pan).connect(ctx.destination);
    osc.start();
    nodes.current = { osc, gain, pan };
    setOn(true);
  };
  useEffect(() => {
    const n = nodes.current;
    if (!n) return;
    const t = n.osc.context.currentTime;
    n.osc.frequency.setTargetAtTime(freq, t, 0.01);
    n.osc.type = wave;
    n.gain.gain.setTargetAtTime(dbGain(vol), t, 0.02);
    n.pan.pan.setTargetAtTime(side === "left" ? -1 : side === "right" ? 1 : 0, t, 0.01);
  }, [freq, wave, vol, side]);
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSpace(() => (nodes.current ? stop() : start()));
  const note = noteOf(freq);

  return (
    <LiveShell
      display={<BigReadout value={hzLabel(freq)} sub={note ? `${note.label}${note.cents ? ` ${note.cents > 0 ? "+" : ""}${note.cents} cents` : ""} · ${WAVES.find((w) => w.value === wave)!.label} wave` : undefined} />}
      controls={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setFreq((f) => Math.max(20, Math.round(f / 2 ** (1 / 12) * 10) / 10))} aria-label="Down a semitone">
            <Minus className="h-4 w-4" aria-hidden="true" /> Semitone
          </button>
          <StartStop on={on} toggle={() => (on ? stop() : start())} />
          <button type="button" className="btn btn-ghost" onClick={() => setFreq((f) => Math.min(20000, Math.round(f * 2 ** (1 / 12) * 10) / 10))} aria-label="Up a semitone">
            <Plus className="h-4 w-4" aria-hidden="true" /> Semitone
          </button>
        </>
      }
      sideTitle="Settings"
      side={
        <div className="space-y-5">
          <FreqSlider label="Frequency" value={freq} onChange={setFreq} />
          <Select
            label="Presets"
            value=""
            onChange={(v) => v && setFreq(Number(v))}
            options={[
              { value: "", label: "Pick a preset…" },
              { value: "440", label: "A4 · 440 Hz (tuning)" },
              { value: "261.6", label: "Middle C · 261.6 Hz" },
              { value: "1000", label: "1 kHz · test tone" },
              { value: "50", label: "50 Hz · mains hum (India, Europe)" },
              { value: "60", label: "60 Hz · mains hum (Americas)" },
              { value: "100", label: "100 Hz · bass check" },
              { value: "8000", label: "8 kHz · hearing test" },
              { value: "15000", label: "15 kHz · high-frequency check" },
            ]}
          />
          <Segmented label="Wave" value={wave} onChange={setWave} options={WAVES} />
          <Volume value={vol} onChange={setVol} />
          <Segmented label="Play in" value={side} onChange={setSide} options={[{ value: "left", label: "Left" }, { value: "both", label: "Both" }, { value: "right", label: "Right" }]} />
          <Note>{SAFE}</Note>
          <Save name={`tone-${freq}hz-${wave}`} render={(s) => tone({ wave, frequency: freq, seconds: s, amplitude: Math.max(0.001, dbGain(vol)) })} />
        </div>
      }
      shortcuts={[["Space", "play / stop"]]}
    />
  );
}

// ── Noise ───────────────────────────────────────────────────────────────────

const COLORS: { value: NoiseColor; label: string; hint: string }[] = [
  { value: "white", label: "White", hint: "Hiss, all frequencies equal" },
  { value: "pink", label: "Pink", hint: "Softer, like steady rain" },
  { value: "brown", label: "Brown", hint: "Deep rumble, like a waterfall" },
];

function NoiseGenerator() {
  const audio = useAudio();
  const nodes = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const [on, setOn] = useState(false);
  const [color, setColor] = useState<NoiseColor>("pink");
  const [vol, setVol] = useState(-20);
  const [timer, setTimer] = useState(0);
  const [left, setLeft] = useState(0);
  const endsAt = useRef(0);

  const stop = (fadeSec = 0.05) => {
    const n = nodes.current;
    if (!n) return;
    const t = n.gain.context.currentTime;
    n.gain.gain.cancelScheduledValues(t);
    n.gain.gain.setValueAtTime(n.gain.gain.value, t);
    n.gain.gain.linearRampToValueAtTime(0, t + fadeSec);
    n.src.stop(t + fadeSec + 0.05);
    nodes.current = null;
    setOn(false);
  };
  const start = (c = color) => {
    stop();
    const ctx = audio();
    // 10 seconds of noise, looped; long enough that the repeat isn't noticeable.
    const len = ctx.sampleRate * 10;
    const random = rng(Date.now());
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const s = noiseSamples(c, len, 0.9, random);
      // Cross-fade the loop point so there's no click.
      const x = Math.round(ctx.sampleRate * 0.05);
      for (let i = 0; i < x; i++) s[i] = s[i] * (i / x) + s[len - x + i] * (1 - i / x);
      buf.copyToChannel(s.subarray(0, len - x) as Float32Array<ArrayBuffer>, ch);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopEnd = (len - Math.round(ctx.sampleRate * 0.05)) / ctx.sampleRate;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(dbGain(vol), ctx.currentTime + 0.5);
    src.connect(gain).connect(ctx.destination);
    src.start();
    nodes.current = { src, gain };
    endsAt.current = timer ? Date.now() + timer * 60000 : 0;
    setOn(true);
  };
  useEffect(() => {
    const n = nodes.current;
    if (n) n.gain.gain.setTargetAtTime(dbGain(vol), n.gain.context.currentTime, 0.05);
  }, [vol]);
  useEffect(() => {
    endsAt.current = on && timer ? Date.now() + timer * 60000 : 0;
  }, [timer, on]);
  useFrame(on, () => {
    if (!endsAt.current) return setLeft(0);
    const rest = endsAt.current - Date.now();
    setLeft(Math.max(0, rest));
    // The sleep timer fades out over the last 30 seconds.
    if (rest <= 30000 && nodes.current && rest > 0) nodes.current.gain.gain.setTargetAtTime(dbGain(vol) * (rest / 30000), nodes.current.gain.context.currentTime, 0.2);
    if (rest <= 0) stop(1);
  });
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSpace(() => (nodes.current ? stop() : start()));

  return (
    <LiveShell
      display={<BigReadout value={`${COLORS.find((c) => c.value === color)!.label} noise`} sub={on ? (left ? `Stops in ${timeLabel(left / 1000)}` : "Playing") : COLORS.find((c) => c.value === color)!.hint} />}
      controls={<StartStop on={on} toggle={() => (on ? stop() : start())} />}
      sideTitle="Settings"
      side={
        <div className="space-y-5">
          <Segmented
            label="Colour"
            value={color}
            onChange={(c) => {
              setColor(c);
              if (on) start(c);
            }}
            options={COLORS}
          />
          <Volume value={vol} onChange={setVol} />
          <Segmented label="Sleep timer" value={timer} onChange={setTimer} options={[{ value: 0, label: "Off" }, { value: 15, label: "15 min" }, { value: 30, label: "30 min" }, { value: 60, label: "1 hour" }, { value: 120, label: "2 hours" }, { value: 480, label: "8 hours" }]} />
          <Note>Keep the volume low for sleep, and below about −20 dB in headphones for long listening. Leave the page open while it plays.</Note>
          <Save name={`${color}-noise`} render={(s) => noise({ color, seconds: s, amplitude: Math.max(0.01, dbGain(vol) * 1.5) })} durations={[1, 5, 10]} unit="min" />
        </div>
      }
      shortcuts={[["Space", "play / stop"]]}
    />
  );
}

// ── Metronome ───────────────────────────────────────────────────────────────

const TEMPO_NAMES: [number, string][] = [
  [40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"], [999, "Prestissimo"],
];
const tempoName = (bpm: number) => TEMPO_NAMES.find(([max]) => bpm < max)?.[1] ?? "Prestissimo";

function Metronome() {
  const audio = useAudio();
  const [on, setOn] = useState(false);
  const [bpm, setBpm] = useState(100);
  const [perBar, setPerBar] = useState(4);
  const [sub, setSub] = useState(1);
  const [vol, setVol] = useState(-6);
  const [beat, setBeat] = useState(-1);
  const state = useRef({ next: 0, count: 0, timer: 0 as ReturnType<typeof setInterval> | 0, gain: null as GainNode | null, bufs: null as AudioBuffer[] | null });
  const settings = useRef({ bpm, perBar, sub });
  settings.current = { bpm, perBar, sub };
  const marks = useRef<{ time: number; beat: number }[]>([]);
  const taps = useRef<number[]>([]);

  const stop = () => {
    const s = state.current;
    if (s.timer) clearInterval(s.timer);
    s.timer = 0;
    setOn(false);
    setBeat(-1);
  };
  const start = () => {
    const ctx = audio();
    const s = state.current;
    const mk = (accent: boolean, amp: number) => {
      const c = click(accent, ctx.sampleRate, amp);
      const b = ctx.createBuffer(1, c.length, ctx.sampleRate);
      b.copyToChannel(c as Float32Array<ArrayBuffer>, 0);
      return b;
    };
    s.bufs = [mk(true, 0.8), mk(false, 0.7), mk(false, 0.3)];
    s.gain = ctx.createGain();
    s.gain.gain.value = dbGain(vol);
    s.gain.connect(ctx.destination);
    s.next = ctx.currentTime + 0.06;
    s.count = 0;
    marks.current = [];
    // Look-ahead scheduling: a timer queues clicks 0.12 s ahead on the audio clock, so timing doesn't depend on the timer.
    s.timer = setInterval(() => {
      const { bpm, perBar, sub } = settings.current;
      while (s.next < ctx.currentTime + 0.12) {
        const isBeat = s.count % sub === 0;
        const beatNo = Math.floor(s.count / sub) % perBar;
        const node = ctx.createBufferSource();
        node.buffer = s.bufs![!isBeat ? 2 : beatNo === 0 && perBar > 1 ? 0 : 1];
        node.connect(s.gain!);
        node.start(s.next);
        if (isBeat) marks.current.push({ time: s.next, beat: beatNo });
        s.next += clickInterval(bpm, sub);
        s.count++;
      }
    }, 25);
    setOn(true);
  };
  useEffect(() => {
    if (state.current.gain) state.current.gain.gain.value = dbGain(vol);
  }, [vol]);
  useFrame(on, () => {
    const ctx = state.current.gain?.context;
    if (!ctx) return;
    while (marks.current.length > 1 && marks.current[1].time <= ctx.currentTime) marks.current.shift();
    const m = marks.current[0];
    if (m && m.time <= ctx.currentTime) setBeat(m.beat);
  });
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSpace(() => (state.current.timer ? stop() : start()));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") setBpm((b) => Math.min(260, b + (e.shiftKey ? 10 : 1)));
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") setBpm((b) => Math.max(30, b - (e.shiftKey ? 10 : 1)));
      else if (e.key.toLowerCase() === "t") tap();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now].slice(-8);
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i]);
      setBpm(Math.max(30, Math.min(260, Math.round(60000 / (gaps.reduce((a, g) => a + g, 0) / gaps.length)))));
    }
  };

  return (
    <LiveShell
      display={
        <div className="space-y-6 text-center">
          <BigReadout value={`${bpm}`} sub={`BPM · ${tempoName(bpm)}`} />
          <div className="flex justify-center gap-2.5" aria-hidden="true">
            {Array.from({ length: perBar }, (_, i) => (
              <span key={i} className={cn("h-4 w-4 rounded-full ring-1 ring-line-strong transition-colors duration-75", beat === i ? (i === 0 && perBar > 1 ? "bg-accent" : "bg-brand-300") : "bg-sunken")} />
            ))}
          </div>
        </div>
      }
      controls={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setBpm((b) => Math.max(30, b - 1))} aria-label="Slower">
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <StartStop on={on} toggle={() => (on ? stop() : start())} label="Start" />
          <button type="button" className="btn btn-ghost" onClick={() => setBpm((b) => Math.min(260, b + 1))} aria-label="Faster">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-secondary" onClick={tap}>
            Tap tempo
          </button>
        </>
      }
      sideTitle="Settings"
      side={
        <div className="space-y-5">
          <Slider label="Tempo" value={bpm} onChange={setBpm} min={30} max={260} format={(v) => `${v} BPM`} />
          <Select label="Beats per bar" value={String(perBar)} onChange={(v) => setPerBar(Number(v))} options={[1, 2, 3, 4, 5, 6, 7, 9, 12].map((n) => ({ value: String(n), label: n === 1 ? "1 (no accent)" : `${n} (${n}/4${n === 6 || n === 9 || n === 12 ? ` or ${n}/8` : ""})` }))} />
          <Segmented label="Clicks per beat" value={sub} onChange={setSub} options={[{ value: 1, label: "1", hint: "Quarters" }, { value: 2, label: "2", hint: "Eighths" }, { value: 3, label: "3", hint: "Triplets" }, { value: 4, label: "4", hint: "Sixteenths" }]} />
          <Volume value={vol} onChange={setVol} />
          <Note>Clicks are timed on the audio clock, so they stay steady even when the page is busy. Keep this tab in front: some browsers slow background tabs.</Note>
          <Save name={`metronome-${bpm}bpm`} render={(s) => metronome({ bpm, perBar: Math.max(1, perBar), bars: Math.max(1, Math.round((s * bpm) / 60 / perBar)), subdivision: sub })} durations={[30, 60, 180, 300]} />
        </div>
      }
      shortcuts={[["Space", "start / stop"], ["↑ ↓", "tempo (Shift: ±10)"], ["T", "tap tempo"]]}
    />
  );
}

// ── Frequency sweep ─────────────────────────────────────────────────────────

function FrequencySweep() {
  const audio = useAudio();
  const [on, setOn] = useState(false);
  const [from, setFrom] = useState(20);
  const [to, setTo] = useState(20000);
  const [seconds, setSeconds] = useState(20);
  const [scale, setScale] = useState<"log" | "linear">("log");
  const [loop, setLoop] = useState(false);
  const [vol, setVol] = useState(-20);
  const [now, setNow] = useState(0);
  const run = useRef<{ osc: OscillatorNode; gain: GainNode; t0: number } | null>(null);

  const stop = () => {
    const r = run.current;
    if (r) {
      const t = r.gain.context.currentTime;
      r.gain.gain.cancelScheduledValues(t);
      r.gain.gain.setTargetAtTime(0, t, 0.01);
      r.osc.stop(t + 0.08);
    }
    run.current = null;
    setOn(false);
  };
  const start = () => {
    stop();
    const ctx = audio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + 0.05;
    osc.frequency.setValueAtTime(from, t0);
    if (scale === "log") osc.frequency.exponentialRampToValueAtTime(to, t0 + seconds);
    else osc.frequency.linearRampToValueAtTime(to, t0 + seconds);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(dbGain(vol), t0 + 0.02);
    gain.gain.setValueAtTime(dbGain(vol), t0 + seconds - 0.02);
    gain.gain.linearRampToValueAtTime(0, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
    osc.onended = () => {
      if (run.current?.osc !== osc) return;
      run.current = null;
      if (loopRef.current) start();
      else setOn(false);
    };
    run.current = { osc, gain, t0 };
    setOn(true);
  };
  const loopRef = useRef(loop);
  loopRef.current = loop;
  useFrame(on, () => {
    const r = run.current;
    if (r) setNow(Math.max(0, r.gain.context.currentTime - r.t0));
  });
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSpace(() => (run.current ? stop() : start()));
  const f = on ? sweepFrequency(now, seconds, from, to, scale) : from;

  return (
    <LiveShell
      display={
        <div className="w-full max-w-[560px] space-y-6">
          <BigReadout value={hzLabel(f)} sub={on ? `${timeLabel(now)} of ${timeLabel(seconds)}` : `${hzLabel(from)} → ${hzLabel(to)} in ${seconds} s`} />
          <div className="h-1.5 overflow-hidden rounded-full bg-sunken ring-1 ring-line" aria-hidden="true">
            <div className="h-full bg-brand-400" style={{ width: `${on ? Math.min(100, (now / seconds) * 100) : 0}%` }} />
          </div>
        </div>
      }
      controls={<StartStop on={on} toggle={() => (on ? stop() : start())} label="Start sweep" />}
      sideTitle="Settings"
      side={
        <div className="space-y-5">
          <Select
            label="Range"
            value={`${from}-${to}`}
            onChange={(v) => {
              const [a, b] = v.split("-").map(Number);
              if (a && b) {
                setFrom(a);
                setTo(b);
              }
            }}
            options={[
              { value: "20-20000", label: "20 Hz – 20 kHz · full range" },
              { value: "20-200", label: "20 – 200 Hz · bass and subwoofer" },
              { value: "200-2000", label: "200 Hz – 2 kHz · midrange" },
              { value: "2000-20000", label: "2 – 20 kHz · treble, hearing range" },
              { value: "20000-20", label: "20 kHz – 20 Hz · downwards" },
              { value: `${from}-${to}`, label: `Custom: ${hzLabel(from)} – ${hzLabel(to)}` },
            ].filter((o, i, all) => all.findIndex((x) => x.value === o.value) === i)}
          />
          <FreqSlider label="Start" value={from} onChange={setFrom} />
          <FreqSlider label="End" value={to} onChange={setTo} />
          <Slider label="Length" value={seconds} onChange={setSeconds} min={2} max={120} format={(v) => `${v} s`} />
          <Segmented label="Sweep" value={scale} onChange={setScale} options={[{ value: "log", label: "Logarithmic", hint: "Equal time per octave" }, { value: "linear", label: "Linear", hint: "Equal time per Hz" }]} />
          <Toggle label="Repeat" checked={loop} onChange={setLoop} />
          <Volume value={vol} onChange={setVol} />
          <Note>{SAFE} Rattles and buzzes as the sweep passes a frequency point to a loose panel or a room resonance.</Note>
          <Save name={`sweep-${Math.round(from)}-${Math.round(to)}hz`} render={() => sweep({ from, to, seconds, scale, amplitude: Math.max(0.01, dbGain(vol)) })} durations={[seconds]} />
        </div>
      }
      shortcuts={[["Space", "start / stop"]]}
    />
  );
}

// ── Binaural beats ──────────────────────────────────────────────────────────

const BANDS: { value: number; label: string; hint: string }[] = [
  { value: 2, label: "Delta · 2 Hz", hint: "Deep sleep" },
  { value: 6, label: "Theta · 6 Hz", hint: "Drowsy, meditative" },
  { value: 10, label: "Alpha · 10 Hz", hint: "Relaxed, awake" },
  { value: 18, label: "Beta · 18 Hz", hint: "Alert, focused" },
  { value: 40, label: "Gamma · 40 Hz", hint: "Studied for attention" },
];

function BinauralBeats() {
  const audio = useAudio();
  const [on, setOn] = useState(false);
  const [base, setBase] = useState(200);
  const [beat, setBeat] = useState(10);
  const [vol, setVol] = useState(-20);
  const [bed, setBed] = useState(false);
  const nodes = useRef<{ l: OscillatorNode; r: OscillatorNode; gain: GainNode; noise?: AudioBufferSourceNode; noiseGain?: GainNode } | null>(null);

  const stop = () => {
    const n = nodes.current;
    if (!n) return;
    const t = n.gain.context.currentTime;
    n.gain.gain.setTargetAtTime(0, t, 0.3);
    n.noiseGain?.gain.setTargetAtTime(0, t, 0.3);
    n.l.stop(t + 1.5);
    n.r.stop(t + 1.5);
    n.noise?.stop(t + 1.5);
    nodes.current = null;
    setOn(false);
  };
  const start = () => {
    const ctx = audio();
    const [fl, fr] = binauralPair(base, beat);
    const merger = ctx.createChannelMerger(2);
    const l = ctx.createOscillator(), r = ctx.createOscillator();
    l.frequency.value = fl;
    r.frequency.value = fr;
    l.connect(merger, 0, 0);
    r.connect(merger, 0, 1);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(dbGain(vol), ctx.currentTime, 0.5);
    merger.connect(gain).connect(ctx.destination);
    l.start();
    r.start();
    nodes.current = { l, r, gain };
    if (bed) addBed(ctx);
    setOn(true);
  };
  const addBed = (ctx: AudioContext) => {
    const n = nodes.current;
    if (!n || n.noise) return;
    const len = ctx.sampleRate * 8;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const random = rng(11);
    for (let c = 0; c < 2; c++) buf.copyToChannel(noiseSamples("pink", len, 0.5, random) as Float32Array<ArrayBuffer>, c);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noiseGain.gain.setTargetAtTime(dbGain(vol - 14), ctx.currentTime, 0.5);
    noise.connect(noiseGain).connect(ctx.destination);
    noise.start();
    n.noise = noise;
    n.noiseGain = noiseGain;
  };
  useEffect(() => {
    const n = nodes.current;
    if (!n) return;
    const t = n.gain.context.currentTime;
    const [fl, fr] = binauralPair(base, beat);
    n.l.frequency.setTargetAtTime(fl, t, 0.1);
    n.r.frequency.setTargetAtTime(fr, t, 0.1);
    n.gain.gain.setTargetAtTime(dbGain(vol), t, 0.1);
    n.noiseGain?.gain.setTargetAtTime(dbGain(vol - 14), t, 0.1);
    if (bed && !n.noise) addBed(n.gain.context as AudioContext);
    if (!bed && n.noise) {
      n.noiseGain!.gain.setTargetAtTime(0, t, 0.2);
      n.noise.stop(t + 1);
      n.noise = undefined;
      n.noiseGain = undefined;
    }
  }, [base, beat, vol, bed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSpace(() => (nodes.current ? stop() : start()));
  const [fl, fr] = binauralPair(base, beat);
  const band = [...BANDS].reverse().find((b) => beat >= b.value * 0.75) ?? BANDS[0];

  return (
    <LiveShell
      display={<BigReadout value={`${+beat.toFixed(1)} Hz`} sub={`${band.label.split(" ·")[0]} range · left ${hzLabel(fl)}, right ${hzLabel(fr)} · use headphones`} />}
      controls={<StartStop on={on} toggle={() => (on ? stop() : start())} />}
      sideTitle="Settings"
      side={
        <div className="space-y-5">
          <Segmented label="Beat presets" value={beat} onChange={setBeat} options={BANDS} />
          <Slider label="Beat frequency" value={beat} onChange={setBeat} min={0.5} max={45} step={0.5} format={(v) => `${v} Hz`} />
          <Slider label="Carrier tone" value={base} onChange={setBase} min={80} max={600} step={5} format={(v) => `${v} Hz`} />
          <Toggle label="Soft pink noise underneath" checked={bed} onChange={setBed} />
          <Volume value={vol} onChange={setVol} />
          <Note>Binaural beats only work in headphones: each ear gets a slightly different tone, and your brain hears the difference as a slow pulse. They&apos;re for relaxation and focus experiments, not a medical treatment; skip them if you have epilepsy.</Note>
          <Save name={`binaural-${beat}hz`} render={(s) => binaural({ base, beat, seconds: s, amplitude: Math.max(0.01, dbGain(vol) * 1.2), noiseLevel: bed ? dbGain(vol - 14) : 0 })} durations={[1, 5, 10]} unit="min" />
        </div>
      }
      shortcuts={[["Space", "play / stop"]]}
    />
  );
}

// ── DTMF ────────────────────────────────────────────────────────────────────

const PAD = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
const LETTERS: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ", "0": "+" };

function DtmfGenerator() {
  const audio = useAudio();
  const [digits, setDigits] = useState("+91 98765 43210");
  const [toneMs, setToneMs] = useState(120);
  const [gapMs, setGapMs] = useState(80);
  const [abcd, setAbcd] = useState(false);
  const [vol, setVol] = useState(-12);
  const [down, setDown] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const held = useRef<{ oscs: OscillatorNode[]; gain: GainNode; started: number } | null>(null);
  const seq = useRef<AudioBufferSourceNode | null>(null);

  const press = (k: string) => {
    release();
    const ctx = audio();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(dbGain(vol) / 2, ctx.currentTime, 0.003);
    gain.connect(ctx.destination);
    const oscs = DTMF[k].map((f) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(gain);
      o.start();
      return o;
    });
    held.current = { oscs, gain, started: ctx.currentTime };
    setDown(k);
  };
  const release = () => {
    const h = held.current;
    if (!h) return;
    // At least 70 ms, the shortest tone exchanges are required to recognise.
    const t = Math.max(h.gain.context.currentTime, h.started + 0.07);
    h.gain.gain.setTargetAtTime(0, t, 0.004);
    h.oscs.forEach((o) => o.stop(t + 0.05));
    held.current = null;
    setDown(null);
  };
  const playSequence = () => {
    if (seq.current) {
      seq.current.stop();
      seq.current = null;
      setPlaying(false);
      return;
    }
    const ctx = audio();
    const pcm = dtmf({ digits, toneMs, gapMs, amplitude: dbGain(vol), sampleRate: ctx.sampleRate });
    if (!pcm.channels[0].length) return;
    const buf = ctx.createBuffer(1, pcm.channels[0].length, ctx.sampleRate);
    buf.copyToChannel(pcm.channels[0] as Float32Array<ArrayBuffer>, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.onended = () => {
      if (seq.current === src) {
        seq.current = null;
        setPlaying(false);
      }
    };
    src.start();
    seq.current = src;
    setPlaying(true);
  };
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      const k = e.key.toUpperCase();
      if (k in DTMF && (abcd || !"ABCD".includes(k))) {
        e.preventDefault();
        press(k);
      }
    };
    const onUp = () => release();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [abcd, vol]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => release(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = dtmfKeys(digits);
  const pad = PAD.filter((k) => abcd || !"ABCD".includes(k));

  return (
    <LiveShell
      display={
        <div className="space-y-5">
          <p className="min-h-[1.2em] text-center font-display text-[32px] font-bold tracking-[0.06em] text-fg" aria-live="polite">
            {down ? `${down} · ${DTMF[down][0]} + ${DTMF[down][1]} Hz` : "Press and hold a key"}
          </p>
          <div className={cn("mx-auto grid gap-2.5", abcd ? "grid-cols-4" : "grid-cols-3")} role="group" aria-label="Telephone keypad">
            {pad.map((k) => (
              <button
                key={k}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  press(k);
                }}
                onPointerUp={release}
                onPointerLeave={() => down === k && release()}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !e.repeat && press(k)}
                onKeyUp={release}
                className={cn("flex h-16 w-20 flex-col items-center justify-center rounded-2xl ring-1 ring-line-strong transition-colors", down === k ? "bg-brand-500/30 ring-brand-400" : "bg-sunken hover:bg-raised")}
                aria-label={`Key ${k}`}
              >
                <span className="font-display text-[24px] font-semibold leading-none text-fg">{k}</span>
                {LETTERS[k] && <span className="mt-1 text-[10px] tracking-[0.15em] text-fg-subtle">{LETTERS[k]}</span>}
              </button>
            ))}
          </div>
        </div>
      }
      controls={
        <button type="button" className="btn btn-primary" onClick={playSequence} disabled={!keys.length}>
          {playing ? <Square className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />} {playing ? "Stop" : "Dial the number"}
        </button>
      }
      sideTitle="Number and timing"
      side={
        <div className="space-y-5">
          <TextInput label="Number to dial" hint="Digits, * and #. A comma pauses for 2 seconds; other characters are skipped." value={digits} onChange={setDigits} />
          <p className="font-mono text-[13px] text-fg-muted">{keys.join(" ") || "No dialable keys"}</p>
          <div className="grid grid-cols-2 gap-3">
            <Slider label="Tone length" value={toneMs} onChange={setToneMs} min={40} max={500} step={10} format={(v) => `${v} ms`} />
            <Slider label="Gap" value={gapMs} onChange={setGapMs} min={40} max={500} step={10} format={(v) => `${v} ms`} />
          </div>
          <Volume value={vol} onChange={setVol} />
          <Toggle label="Show A, B, C and D keys" hint="Used by some phone systems and radios" checked={abcd} onChange={setAbcd} />
          <Note>DTMF is what a phone sends when you press a key: one low and one high tone together. Phone systems need at least about 40 ms of tone and 40 ms of gap.</Note>
          <Save name={`dtmf-${keys.filter((k) => k !== ",").join("").replace(/[*#]/g, (m) => (m === "*" ? "star" : "hash")) || "tones"}`} render={() => dtmf({ digits, toneMs, gapMs, amplitude: dbGain(vol), sampleRate: 44100 })} durations={[0]} />
        </div>
      }
      shortcuts={[["0–9 * #", "play a key"]]}
    />
  );
}

export default function ToneTools({ tool }: { tool: ToolDef }) {
  switch (tool.slug) {
    case "tone-generator":
      return <ToneGenerator />;
    case "noise-generator":
      return <NoiseGenerator />;
    case "metronome":
      return <Metronome />;
    case "frequency-sweep":
      return <FrequencySweep />;
    case "binaural-beats":
      return <BinauralBeats />;
    case "dtmf-generator":
      return <DtmfGenerator />;
    default:
      return null;
  }
}
