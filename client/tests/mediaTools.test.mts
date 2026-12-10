// Phase 6 engines: audio editing, analysis and tone synthesis.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  changePitch, changeSpeed, changeTempo, channelOp, cut, decodeWav, detectPitch, dominantFrequency, duration, encodeWav, fade, findSilence,
  frames, gain, join, levels, loudness, mixdown, noteOf, normalizeGain, parseTime, peaks, removeSilence, resample, reverse, slice, spectrum, timeLabel,
  type Pcm,
} from "../src/lib/tools/engines/audio.ts";
import { DTMF, binaural, binauralPair, dtmf, dtmfKeys, metronome, noise, rng, sweep, sweepFrequency, tone, waveAt } from "../src/lib/tools/engines/tone.ts";

const SR = 48000;
const sine = (hz: number, seconds: number, amp = 0.5, sr = SR): Float32Array => Float32Array.from({ length: Math.round(seconds * sr) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr));
const mono = (c: Float32Array, sr = SR): Pcm => ({ sampleRate: sr, channels: [c] });
const close = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} is not within ${tol} of ${b}`);

test("WAV round-trips at 16, 24 and 32 bits", () => {
  const p: Pcm = { sampleRate: 44100, channels: [sine(440, 0.1, 0.5, 44100), sine(660, 0.1, 0.25, 44100)] };
  for (const bits of [16, 24, 32] as const) {
    const bytes = encodeWav(p, bits);
    assert.equal(bytes.length, 44 + 4410 * 2 * (bits / 8));
    const back = decodeWav(bytes);
    assert.equal(back.sampleRate, 44100);
    assert.equal(back.channels.length, 2);
    const err = Math.max(...Array.from(p.channels[0], (s, i) => Math.abs(s - back.channels[0][i])));
    assert.ok(err < (bits === 16 ? 1e-4 : 1e-6), `${bits}-bit error ${err}`);
  }
  assert.throws(() => decodeWav(new Uint8Array(20)));
});

test("times read and print", () => {
  assert.equal(parseTime("90"), 90);
  assert.equal(parseTime("1:30"), 90);
  assert.equal(parseTime("1:02:03.5"), 3723.5);
  assert.ok(Number.isNaN(parseTime("1:3x")));
  assert.equal(timeLabel(83.456), "1:23");
  assert.equal(timeLabel(83.456, true), "1:23.46");
  assert.equal(timeLabel(3725), "1:02:05");
});

test("levels: peak, RMS and clipping", () => {
  const lv = levels(mono(sine(1000, 1, 0.5)));
  close(lv.peakDb, -6.02, 0.01);
  close(lv.rmsDb, -9.03, 0.02);
  assert.equal(lv.clipped, 0);
  assert.equal(levels(mono(new Float32Array([1, -1, 0.5]))).clipped, 2);
});

test("loudness matches BS.1770 for a 997 Hz sine", () => {
  // A full-scale 997 Hz sine in one channel reads −3.01 LUFS; in both channels of a stereo file, 0 LUFS.
  const s = sine(997, 5, 1);
  close(loudness(mono(s)), -3.01, 0.05, "mono");
  close(loudness({ sampleRate: SR, channels: [s, s] }), 0, 0.05, "stereo");
  close(loudness(mono(sine(997, 5, 0.1))), -23.01, 0.05, "−20 dBFS mono");
  assert.equal(loudness(mono(new Float32Array(SR))), -Infinity);
});

test("normalise by peak and by loudness, never over the ceiling", () => {
  const p = mono(sine(440, 2, 0.25));
  close(normalizeGain(p, "peak", -1).db, -1 + 12.04, 0.02);
  const loud = normalizeGain(p, "loudness", -14, -1);
  assert.ok(loud.db <= -1 + 12.04 + 1e-9);
  const quietGoal = normalizeGain(p, "loudness", -30, -1);
  assert.equal(quietGoal.limited, false);
  close(loudness(gain(p, quietGoal.db)), -30, 0.05);
});

test("slice, cut and join keep lengths right", () => {
  const p = mono(sine(220, 2));
  assert.equal(frames(slice(p, 0.5, 1.5)), SR);
  close(duration(cut(p, 0.5, 1.0)), 1.5 - 0.01, 0.0001);
  const a = mono(sine(220, 1)), b = mono(sine(330, 1));
  assert.equal(frames(join([a, b], { gap: 0.5 })), SR * 2.5);
  assert.equal(frames(join([a, b], { crossfade: 0.25 })), SR * 1.75);
  // Clips of different channel counts join as stereo.
  assert.equal(join([a, { sampleRate: SR, channels: [sine(1, 1), sine(1, 1)] }]).channels.length, 2);
});

test("fades start and end at silence", () => {
  const p = fade(mono(new Float32Array(SR).fill(0.5)), 0.1, 0.2, "linear");
  assert.equal(p.channels[0][0], 0);
  close(p.channels[0][SR / 2], 0.5, 1e-9);
  close(p.channels[0][SR - 1], 0, 0.001);
  close(p.channels[0][Math.round(SR * 0.05)], 0.25, 0.001);
});

test("reverse, mixdown and channel modes", () => {
  const p: Pcm = { sampleRate: SR, channels: [new Float32Array([1, 2, 3]), new Float32Array([3, 2, 1])] };
  assert.deepEqual([...reverse(p).channels[0]], [3, 2, 1]);
  assert.deepEqual([...mixdown(p)], [2, 2, 2]);
  assert.deepEqual([...channelOp(p, "swap").channels[0]], [3, 2, 1]);
  assert.equal(channelOp(p, "left").channels.length, 1);
  assert.equal(channelOp(mono(new Float32Array(3)), "stereo").channels.length, 2);
  assert.deepEqual([...channelOp(p, "invert-right").channels[1]], [-3, -2, -1]);
});

test("silence is found and long pauses shortened", () => {
  const talk = sine(300, 1);
  const p = mono(Float32Array.from([...new Float32Array(SR / 2), ...talk, ...new Float32Array(SR * 2), ...talk, ...new Float32Array(SR / 4)]));
  const found = findSilence(p, -40, 0.2);
  assert.equal(found.length, 3);
  close(found[1][1] - found[1][0], 2, 0.02);
  const { pcm, pauses } = removeSilence(p, { thresholdDb: -40, minLength: 0.5, keep: 0.3, edgesOnly: false });
  assert.equal(pauses, 2);
  // Both clips, the middle pause cut to 0.3 s, and the 0.25 s tail (shorter than the 0.5 s minimum, so kept).
  close(duration(pcm), 2 + 0.3 + 0.25, 0.02);
  const edges = removeSilence(p, { thresholdDb: -40, minLength: 0.2, keep: 0.3, edgesOnly: true });
  close(duration(edges.pcm), 4, 0.05);
});

test("resample and speed change the length as expected", () => {
  const p = mono(sine(440, 1, 0.5, 44100), 44100);
  const r = resample(p, 48000);
  assert.equal(frames(r), 48000);
  close(dominantFrequency(r.channels[0], 48000), 440, 1);
  const fast = changeSpeed(p, 2);
  assert.equal(frames(fast), 22050);
  close(dominantFrequency(fast.channels[0], 44100), 880, 3);
});

test("tempo keeps pitch; pitch shift keeps length", () => {
  const p = mono(sine(440, 2));
  const faster = changeTempo(p, 1.5);
  close(duration(faster), 2 / 1.5, 0.01);
  close(dominantFrequency(faster.channels[0], SR), 440, 4);
  const slower = changeTempo(p, 0.75);
  close(duration(slower), 2 / 0.75, 0.01);
  close(dominantFrequency(slower.channels[0], SR), 440, 4);
  const up = changePitch(p, 12);
  assert.equal(frames(up), frames(p));
  close(dominantFrequency(up.channels[0], SR), 880, 8);
  const down = changePitch(p, -5);
  close(dominantFrequency(down.channels[0], SR), 440 * Math.pow(2, -5 / 12), 5);
});

test("spectrum, pitch detection and note names", () => {
  const sp = spectrum(sine(1000, 0.1, 1), 0, 4096);
  const bin = Math.round((1000 * 4096) / SR);
  close(sp[bin], 0, 1.5, "full-scale sine ≈ 0 dB");
  close(detectPitch(sine(220, 0.05, 0.5), SR), 220, 1);
  assert.equal(detectPitch(new Float32Array(2400), SR), 0);
  assert.equal(noteOf(440)?.label, "A4");
  assert.equal(noteOf(261.63)?.label, "C4");
  assert.equal(noteOf(452)?.cents, 47);
  assert.equal(noteOf(0), null);
  const pk = peaks(Float32Array.from([0, 1, -1, 0.5]), 2);
  assert.deepEqual([...pk.max], [1, 0.5]);
  assert.deepEqual([...pk.min], [0, -1]);
});

test("tones, sweeps and noise", () => {
  assert.equal(waveAt("square", 0.25), 1);
  assert.equal(waveAt("triangle", 0.25), 1);
  assert.equal(waveAt("sawtooth", 0.5), 0);
  const t = tone({ wave: "sine", frequency: 1000, seconds: 1 });
  close(dominantFrequency(t.channels[0], SR), 1000, 1);
  close(levels(t).peakDb, -6.02, 0.05);
  close(sweepFrequency(5, 10, 20, 20000, "log"), Math.sqrt(20 * 20000), 0.01);
  close(sweepFrequency(5, 10, 100, 300, "linear"), 200, 1e-9);
  assert.equal(frames(sweep({ from: 20, to: 20000, seconds: 2 })), 2 * SR);
  for (const color of ["white", "pink", "brown"] as const) {
    const n = noise({ color, seconds: 1, seed: 3 });
    assert.equal(n.channels.length, 2);
    close(levels(n).peak, 0.5, 0.001, color);
  }
  // Pink and brown put more energy in the lows than white.
  const lowShare = (c: Float32Array) => {
    const s = spectrum(c, 0, 8192).map((d) => Math.pow(10, d / 10));
    const low = s.slice(1, 40).reduce((a, v) => a + v, 0), high = s.slice(1000, 1040).reduce((a, v) => a + v, 0);
    return low / high;
  };
  const r = rng(5);
  assert.ok(lowShare(noise({ color: "brown", seconds: 0.5, seed: 9 }).channels[0]) > lowShare(noise({ color: "white", seconds: 0.5, seed: 9 }).channels[0]) * 100);
  assert.ok(r() !== r());
});

test("DTMF, binaural beats and metronome", () => {
  assert.deepEqual(DTMF["5"], [770, 1336]);
  assert.deepEqual(dtmfKeys("+1 (800) 555-0199,#"), ["1", "8", "0", "0", "5", "5", "5", "0", "1", "9", "9", ",", "#"]);
  const d = dtmf({ digits: "12", toneMs: 100, gapMs: 50, sampleRate: 8000 });
  assert.equal(frames(d), 2 * 150 * 8);
  assert.deepEqual(binauralPair(200, 10), [195, 205]);
  const b = binaural({ base: 200, beat: 10, seconds: 2 });
  close(dominantFrequency(b.channels[0], SR), 195, 1);
  close(dominantFrequency(b.channels[1], SR), 205, 1);
  const m = metronome({ bpm: 120, perBar: 4, bars: 2 });
  assert.equal(frames(m), 4 * SR);
  // The first beat (accented) starts at sample 0, the second exactly half a second later.
  assert.ok(Math.abs(m.channels[0][10]) > 0.1);
  assert.ok(Math.abs(m.channels[0][SR / 2 + 10]) > 0.1);
  assert.ok(Math.abs(m.channels[0][SR / 4]) < 1e-6);
});
