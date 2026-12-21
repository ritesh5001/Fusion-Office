/**
 * Landing pages for the audio conversions people search for by name
 * ("m4a to mp3", "mp4 to mp3"). Audio files open the audio converter preset to
 * the target; videos open Extract audio, which reads the soundtrack without
 * decoding the picture. Page text: lib/seo/content/audioPages.ts.
 */

export type AudioSource = "wav" | "m4a" | "flac" | "ogg" | "aac" | "opus" | "mp3" | "mp4" | "mov" | "webm" | "video";
export type AudioTarget = "mp3" | "wav";

export interface AudioPair {
  slug: string;
  from: AudioSource;
  to: AudioTarget;
  /** "audio": the audio converter; "video": Extract audio. */
  via: "audio" | "video";
}

const VIDEO_SOURCES: AudioSource[] = ["mp4", "mov", "webm", "video"];

const pair = (from: AudioSource, to: AudioTarget): AudioPair => ({ slug: `${from}-to-${to}`, from, to, via: VIDEO_SOURCES.includes(from) ? "video" : "audio" });

export const AUDIO_PAIRS: AudioPair[] = [
  pair("wav", "mp3"),
  pair("m4a", "mp3"),
  pair("flac", "mp3"),
  pair("ogg", "mp3"),
  pair("aac", "mp3"),
  pair("opus", "mp3"),
  pair("mp3", "wav"),
  pair("m4a", "wav"),
  pair("flac", "wav"),
  pair("ogg", "wav"),
  pair("mp4", "mp3"),
  pair("mov", "mp3"),
  pair("webm", "mp3"),
  pair("video", "mp3"),
];

export const audioPairBySlug = (slug: string) => AUDIO_PAIRS.find((p) => p.slug === slug);

/** How each format is written on the page. */
export const AUDIO_LABEL: Record<AudioSource | AudioTarget, string> = {
  wav: "WAV",
  m4a: "M4A",
  flac: "FLAC",
  ogg: "OGG",
  aac: "AAC",
  opus: "Opus",
  mp3: "MP3",
  mp4: "MP4",
  mov: "MOV",
  webm: "WebM",
  video: "Video",
};
