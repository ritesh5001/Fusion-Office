# Google Play listing (1.4.0)

Copy each block into Play Console → Grow → Store presence → Main store listing.

## App name (30 characters max)

```
Fusion Office: PDF & Files
```

## Short description (80 characters max)

```
645 tools for PDF, docs, images, audio and video. Most run right on your phone.
```

## Full description (4,000 characters max)

```
Fusion Office puts 645 file tools in one app. Compress a PDF, merge scans, convert a photo, trim a voice note or lock a file with a password, without signing up and without ads.

MOST TOOLS RUN ON YOUR PHONE
Your files are opened, changed and saved on the device. Nothing is uploaded for PDF, image, audio, video, text or data tools. Word, Excel and PowerPoint to PDF are converted on our server and deleted straight after; the app tells you before any file leaves the phone.

PDF
Compress, merge, split, rotate, reorder, crop, sign, watermark, add page numbers, add or remove passwords, and convert to and from Word, images and text. Check page counts, page sizes, fonts and PDF version in seconds.

DOCUMENTS AND BUSINESS
View Word, Excel, PowerPoint and CSV files. Make invoices, quotes, receipts, purchase orders, packing slips and expense reports as PDFs. Check a resume or cover letter.

IMAGES
Resize, crop, compress and convert (JPG, PNG, WebP, HEIC). Remove backgrounds and photo metadata, add filters, make memes, collages, GIFs, favicons and app icons.

AUDIO AND VIDEO
Trim, compress, convert, crop and speed up video. Turn video into GIF or MP3. Cut, fade, normalise and convert audio. Record your voice, even with the screen off.

PRIVACY TOOLS
Encrypt and decrypt any file or text with a password (AES-256). Find duplicate files, compare files byte by byte, and see what a file really is.

DATA, TEXT AND DEVELOPER TOOLS
Format and convert JSON, CSV, XML and YAML. Count words, change case, compare text, make QR codes and barcodes, generate passwords, and test APIs.

DESIGN AND CALCULATORS
Colour palettes, contrast checker, CSS generators, social media image templates, plus calculators for loans, GST, percentages, dates and units.

WORKS WITH YOUR OTHER APPS
Share a file to Fusion Office from WhatsApp, Gmail or Files, or use "Open with", and it suggests the right tools. Results are saved to Recent so you can open, share or download them again.

Free, with no account needed.
```

## What's new in 1.4.0 (500 characters max)

```
• 645 tools, now including audio, video, design and developer tools
• Faster video: compress, trim, resize and mute videos right on your phone
• Smarter scanning: pages are found, cropped and cleaned up automatically
• Lock any file with a password, and quick PDF reports
• Voice recorder that keeps going with the screen off
• Share any file from another app straight into a tool
• Crash reports (you can turn them off in Settings) and faster fixes
```

## Graphics

| Asset | File | Size |
| --- | --- | --- |
| Feature graphic | `feature-graphic.png` | 1024 × 500 |
| Phone screenshots | `screenshots/01-home.png` … `06-settings.png` | 1080 × 1920 |

Screenshots in order: Home, all tools, search ("video"), Encrypt file, Voice recorder, Settings. They were taken from the app's web build, so the status bar is missing; retake on a phone if you want the status bar shown.

## Data safety form

Crash reporting (new in 1.3.0) changes the answers. In Play Console → App content → Data safety:

- **Data collected:** App info and performance → **Crash logs** and **Diagnostics**.
  - Collected, not shared with third parties.
  - Processed ephemerally: **No** (kept in server logs).
  - Optional: **Yes**, users can turn it off in Settings → Send crash reports.
  - Purpose: **App functionality** (fixing crashes).
- **Device or other IDs:** not collected. A report holds the error message and stack, the screen name, app version, update ID, Android version and phone model. No file names, file contents, account or location.
- **Files and docs:** collected only for Word, Excel and PowerPoint to PDF conversion and AI tools, which were already declared. Deleted after processing.
- **Encrypted in transit:** Yes (HTTPS).
- **Data deletion request:** not applicable (no account), but say reports are deleted when logs rotate.

The app has no privacy policy page of its own. Play requires a privacy policy URL; if the current one doesn't mention crash reports, add a line like: "If the app crashes, it may send the error, screen name, app version and phone model to our server so we can fix it. You can turn this off in Settings."
