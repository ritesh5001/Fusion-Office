// FAQs and limits for the audio and video tools (SEO phase C, docs/SEO_PLAN.md).
import type { ToolExtra } from "./types";

const LONG = "Long recordings are decoded into memory: over about an hour can be too much for a phone.";

export const MEDIA_EXTRAS: Record<string, ToolExtra> = {
  "audio-trimmer": {
    faq: [
      ["How do I cut part of a song?", "Open it, drag across the waveform to select the part, play it to check, then keep the selection or delete it and download."],
      ["Can I make a ringtone?", "Yes. Select up to 30 seconds and save as MP3, which Android phones can set as a ringtone."],
    ],
    limits: ["One file at a time; to join clips afterwards, use Audio joiner.", LONG],
  },
  "audio-volume": {
    faq: [["How much louder can I make it?", "Up to +30 dB. The page warns when the peaks would go over full scale and distort; Normalize audio raises it as far as it safely can."]],
    limits: ["Turning up a quiet recording turns up its background noise too.", LONG],
  },
  "audio-fade": {
    faq: [["Which fade curve should I use?", "The smooth S-curve sounds most natural for music; linear is fine for speech. Slow-start fades feel gentler at the end of a song."]],
    limits: ["Fades are applied to the start and end of the file; to fade a section in the middle, trim it out first.", LONG],
  },
  "normalize-audio": {
    limits: ["Raising a quiet, noisy recording raises the noise as well.", "If the ceiling stops the peaks, the result can end up a little below the target LUFS."],
  },
  "remove-silence": {
    faq: [["Why isn't some silence removed?", "Background hum or room noise counts as sound. Raise \"Silence is below\" (for example from −45 to −35 dB) until the quiet parts are marked on the waveform."]],
    limits: ["Breaths and room noise between words may be kept unless the silence level is raised.", LONG],
  },
  "audio-speed": {
    faq: [["Speed or tempo: which one do I need?", "Speed changes pitch with it, like a tape. To make speech or music faster without the chipmunk effect, use Change tempo."]],
    limits: ["The pitch always moves with the speed; that's what this tool is for.", LONG],
  },
  "audio-tempo": {
    faq: [["How do I slow down a song to learn it?", "Set 70–80% tempo: the song plays slower in the same key, so you can play along."]],
    limits: ["Beyond about 0.7× or 1.5×, music can sound slightly smeared or echoey.", LONG],
  },
  "audio-pitch": {
    faq: [["How do I change the key of a song?", "Shift by semitones: +2 moves C up to D, −3 moves it down to A. The length stays the same."]],
    limits: ["Shifts of more than about 4 semitones make voices sound artificial.", LONG],
  },
  "reverse-audio": {
    faq: [["Can I reverse just one part?", "Yes. Select the part on the waveform and only that part is reversed; the rest plays normally."]],
    limits: [LONG],
  },
  "stereo-to-mono": {
    faq: [["How do I fix audio that only plays in one ear?", "Choose Left only or Right only, whichever side has the sound; it's copied to both channels."]],
    limits: ["Mixing to mono can cancel sounds recorded out of phase; try Fix phase first if parts disappear."],
  },
  "audio-joiner": {
    faq: [["Can I join files in different formats?", "Yes. MP3, WAV, M4A and others can be mixed; different sample rates are matched automatically."]],
    limits: ["All clips are held in memory; very many long clips can be too much for a phone."],
  },
  "audio-converter": {
    faq: [
      ["Which formats can I convert to?", "MP3 at 128, 192 or 320 kbps, or WAV at 16, 24 or 32-bit. There are one-click pages for common pairs, such as M4A to MP3."],
      ["Can it get the audio from a video?", "Yes, it reads the soundtrack of most MP4, MOV and WebM files. Extract audio does it faster for long videos."],
    ],
    limits: ["Output is MP3 or WAV only; it can't write M4A, OGG or FLAC.", LONG],
  },
  "audio-inspector": {
    faq: [["How do I check if a FLAC is really lossless?", "Open it in Audio spectrogram: a sharp cut-off around 16 or 20 kHz means it was made from an MP3."]],
    limits: ["It reports what the file contains; it can't tell where the file came from or who owns it."],
  },
  "audio-waveform": {
    faq: [["Can I use the waveform on social media?", "Yes. Download PNG for posts and thumbnails, or SVG for a website, where it stays sharp at any size."]],
    limits: ["Very long files are summarised into the number of bars you choose, so short details don't show."],
  },
  "audio-spectrogram": {
    limits: ["Frequencies above half the sample rate can't be shown (22 kHz for a 44.1 kHz file)."],
  },
  "screen-recorder": {
    faq: [
      ["Is there a time limit?", "No, but the recording is kept in memory until you save it, so very long recordings need plenty of free memory."],
      ["Does it work on phones?", "No. Phone browsers don't allow screen capture; use your phone's built-in screen recorder."],
    ],
  },
  "webcam-recorder": {
    faq: [["Why can't it see my camera?", "Allow camera access when the browser asks, and close other apps that use the camera, such as Zoom or Teams."]],
    limits: ["Recordings are held in memory until saved; save long ones promptly.", "Phones may stop recording when the screen locks."],
  },
  "voice-recorder": {
    faq: [["Are my recordings uploaded?", "No. They're recorded and saved on your device; nothing goes to a server."]],
    limits: ["On phones, recording can stop when the screen locks or you switch apps; the Android app keeps recording.", "Echo cancelling is on by default; turn it off for music."],
  },
  "tone-generator": {
    faq: [["How do I check my hearing range?", "Start at 1,000 Hz at low volume, then raise the frequency until you can't hear it. Most adults stop hearing somewhere between 14 and 17 kHz."]],
  },
  "noise-generator": {
    faq: [["White, pink or brown noise: which is best for sleep?", "Pink and brown noise are softer and deeper than white noise; most people find them more restful."]],
    limits: ["Keep the volume low for long listening.", "Phones may stop the sound when the screen locks unless the browser keeps playing in the background."],
  },
  metronome: {
    faq: [["Why does the click sound late with Bluetooth?", "Bluetooth adds a delay, often 0.1 to 0.3 seconds. Use wired headphones or the device speaker for practice."]],
    limits: ["Bluetooth headphones and speakers add delay."],
  },
  "frequency-sweep": {
    faq: [["How do I find what's rattling?", "Play a slow bass sweep (20–200 Hz) at moderate volume and note the frequency on screen when the rattle starts."]],
  },
  "binaural-beats": {
    faq: [["Do binaural beats work without headphones?", "No. Each ear needs its own tone; through speakers the two tones mix before they reach you."]],
  },
  "dtmf-generator": {
    faq: [["What are DTMF tones?", "The touch tones a phone keypad makes. Each key plays two frequencies at once, which phone menus decode."]],
    limits: ["Bluetooth speakers and calls with noise suppression can distort tones, so a phone menu may not recognise them."],
  },
  "video-crop": {
    faq: [["How do I crop a video for Instagram Reels?", "Choose the 9:16 preset, drag the box over the part to keep, and save."]],
  },
  "video-resize": {
    faq: [["Does making a video smaller reduce its file size?", "Yes. Going from 1080p to 720p usually cuts the file by about half."]],
  },
  "video-compress": {
    faq: [
      ["How do I compress a video for email?", "Choose Target size and type the limit, such as 20 MB; the bitrate is worked out for you."],
      ["Why is the result blurry?", "The target was too small for the video's length. Allow a bigger size, or lower the resolution to 720p, which looks sharper at small sizes."],
    ],
  },
  "video-rotate": {
    faq: [["Why does my rotated video still show sideways somewhere?", "By default the rotation is saved as a tag, which is instant and lossless but ignored by a few editors and sites. Turn on \"Re-encode the picture\" and it shows the right way up everywhere."]],
  },
  "video-speed": {
    faq: [["Can I make a slow-motion video?", "Yes, choose 0.5× or down to 0.25×. Each frame is shown for longer, so very slow speeds look jerky unless the video was filmed at a high frame rate."]],
  },
  "mute-video": {
    faq: [["Does removing the sound change the video?", "No. The picture is copied as it is, so it's quick and there's no loss of quality."]],
  },
  "extract-audio": {
    faq: [["MP3, WAV or Original?", "Original copies the sound untouched and is fastest. MP3 plays everywhere. WAV is for editing."]],
  },
  "video-to-gif": {
    faq: [["How do I keep the GIF small?", "Keep it under 5 seconds, 480 px wide and 10–12 fps. GIFs grow quickly with length and size."]],
  },
  "video-frames": {
    faq: [["What format should I save frames in?", "PNG for the best quality, JPG for smaller files, WebP for the web."]],
  },
  "video-thumbnails": {
    faq: [["What is a contact sheet?", "One image showing frames from across the video in a grid, with times, so you can see what's in it at a glance."]],
  },
  "video-inspector": {
    faq: [["Why won't a video play in my browser?", "The inspector shows the codecs and whether this browser can play them. HEVC, AC3 sound and older formats are the usual reasons."]],
    limits: ["It reads the file's details; it doesn't check every frame for damage."],
  },
};
