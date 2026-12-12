import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

export interface VideoInfo {
  durationMs: number;
  /** As shown, after rotation. */
  width: number;
  height: number;
  /** Bits per second; 0 when unknown. */
  bitrate: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

export interface VideoOptions {
  startMs?: number;
  endMs?: number;
  /** Scale down so the shorter side is at most this many pixels (never up). */
  shortSide?: number;
  /** Target video bits per second; never above the source's. */
  bitrate?: number;
  mute?: boolean;
}

export interface VideoResult {
  uri: string;
  size: number;
  durationMs: number;
  width: number;
  height: number;
}

export interface ScannedPage {
  uri: string;
  size: number;
}

/** Native video edits and document scanning: Media3 + ML Kit on Android, AVFoundation + VisionKit on iOS. */
interface FoMedia {
  videoInfo(uri: string): Promise<VideoInfo>;
  transformVideo(uri: string, name: string, options: VideoOptions): Promise<VideoResult>;
  cancelVideo(): Promise<void>;
  scanDocument(pageLimit: number): Promise<ScannedPage[]>;
  addListener(event: "onVideoProgress", listener: (e: { progress: number }) => void): { remove(): void };
}

const native = Platform.OS === "web" ? null : requireOptionalNativeModule<FoMedia>("FoMedia");

/** True when this build has the native media module (builds from 1.4.0). */
export const hasNativeMedia = () => !!native;

export const videoInfo = (uri: string) => native!.videoInfo(uri);

/** Runs one video job; `onProgress` gets 0–1 while it works. */
export async function transformVideo(uri: string, name: string, options: VideoOptions, onProgress?: (fraction: number) => void) {
  const sub = onProgress ? native!.addListener("onVideoProgress", (e) => onProgress(e.progress)) : null;
  try {
    return await native!.transformVideo(uri, name, options);
  } finally {
    sub?.remove();
  }
}

export const cancelVideo = () => native?.cancelVideo();

/** Opens the scanner; resolves with the pages (auto-cropped JPEGs), or [] if the person backs out. */
export const scanDocument = (pageLimit = 30) => native!.scanDocument(pageLimit);
