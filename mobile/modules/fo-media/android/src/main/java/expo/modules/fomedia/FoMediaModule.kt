package expo.modules.fomedia

import android.app.Activity
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Phone-native media work the WebView can't do well:
 *  - video trim and compress with Media3 Transformer (hardware encoder, files of any size,
 *    nothing held in memory), with progress events;
 *  - document scanning with Google's ML Kit scanner (finds the page edges, crops,
 *    straightens and cleans up each page).
 */
class FoMediaModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var transformer: Transformer? = null
  private var pendingScan: Promise? = null

  private val context get() = appContext.reactContext ?: throw IllegalStateException("The app isn't ready yet.")

  private fun outDir(): File =
    File(context.cacheDir, "fo-media").apply {
      mkdirs()
      // Results are moved out into the outputs folder; clear anything left over a day.
      listFiles()?.forEach { f -> if (System.currentTimeMillis() - f.lastModified() > 86_400_000L) f.deleteRecursively() }
    }

  /** Duration, size (as shown, after rotation), bitrate and audio of a video. */
  private fun info(uri: String): Map<String, Any?> {
    val r = MediaMetadataRetriever()
    try {
      val u = Uri.parse(uri)
      if (u.scheme == "file") r.setDataSource(u.path) else r.setDataSource(context, u)
      fun num(key: Int) = r.extractMetadata(key)?.toLongOrNull()
      val rotation = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) ?: 0L
      var w = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH) ?: 0L
      var h = num(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT) ?: 0L
      if (rotation == 90L || rotation == 270L) w = h.also { h = w }
      return mapOf(
        "durationMs" to (num(MediaMetadataRetriever.METADATA_KEY_DURATION) ?: 0L).toDouble(),
        "width" to w.toDouble(),
        "height" to h.toDouble(),
        "bitrate" to (num(MediaMetadataRetriever.METADATA_KEY_BITRATE) ?: 0L).toDouble(),
        "hasVideo" to (r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO) == "yes"),
        "hasAudio" to (r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes"),
      )
    } finally {
      r.release()
    }
  }

  override fun definition() = ModuleDefinition {
    Name("FoMedia")
    Events("onVideoProgress")

    AsyncFunction("videoInfo") { uri: String -> info(uri) }

    /**
     * Writes a new MP4 (H.264 + AAC). Options:
     *  startMs / endMs  keep only this part (trim)
     *  shortSide        scale down so the shorter side is at most this many pixels (never up)
     *  bitrate          target video bitrate in bits per second (0 = the encoder's choice)
     *  mute             drop the sound
     */
    AsyncFunction("transformVideo") { uri: String, name: String, opts: Map<String, Any?>, promise: Promise ->
      if (transformer != null) {
        promise.reject("ERR_BUSY", "Another video is still being processed.", null)
        return@AsyncFunction
      }
      val src = try { info(uri) } catch (e: Exception) {
        promise.reject("ERR_READ", "This video couldn't be read.", e)
        return@AsyncFunction
      }
      if (src["hasVideo"] != true) {
        promise.reject("ERR_READ", "This file has no video track.", null)
        return@AsyncFunction
      }
      fun opt(key: String) = (opts[key] as? Number)?.toDouble()
      val startMs = opt("startMs")?.toLong()?.coerceAtLeast(0L) ?: 0L
      val endMs = opt("endMs")?.toLong()
      val mute = opts["mute"] == true

      val clip = MediaItem.ClippingConfiguration.Builder().setStartPositionMs(startMs)
      if (endMs != null && endMs > startMs) clip.setEndPositionMs(endMs)
      val item = MediaItem.Builder().setUri(Uri.parse(uri)).setClippingConfiguration(clip.build()).build()

      val videoEffects = mutableListOf<androidx.media3.common.Effect>()
      val srcShort = minOf((src["width"] as Double), (src["height"] as Double)).toInt()
      opt("shortSide")?.toInt()?.let { if (it in 1 until srcShort) videoEffects.add(Presentation.createForShortSide(it)) }
      val edited = EditedMediaItem.Builder(item)
        .setRemoveAudio(mute)
        .setEffects(Effects(listOf(), videoEffects))
        .build()

      val encoder = DefaultEncoderFactory.Builder(context).setEnableFallback(true)
      opt("bitrate")?.toInt()?.takeIf { it > 0 }?.let { target ->
        // Never ask for more than the source used: that would only make the file bigger.
        val srcRate = (src["bitrate"] as Double).toInt()
        val rate = if (srcRate > 0) minOf(target, (srcRate * 0.85).toInt()) else target
        encoder.setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(rate).build())
      }

      val safe = name.replace(Regex("[\\\\/:*?\"<>|\u0000-\u001f]"), "_").take(120)
      val slot = File(outDir(), System.nanoTime().toString()).apply { mkdirs() }
      val out = File(slot, safe)
      val holder = ProgressHolder()
      lateinit var poll: Runnable

      val t = Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setEncoderFactory(encoder.build())
        .addListener(object : Transformer.Listener {
          override fun onCompleted(composition: Composition, result: ExportResult) {
            main.removeCallbacks(poll)
            transformer = null
            promise.resolve(mapOf(
              "uri" to Uri.fromFile(out).toString(),
              "size" to out.length().toDouble(),
              "durationMs" to result.durationMs.toDouble(),
              "width" to result.width.toDouble(),
              "height" to result.height.toDouble(),
            ))
          }

          override fun onError(composition: Composition, result: ExportResult, exception: ExportException) {
            main.removeCallbacks(poll)
            transformer = null
            slot.deleteRecursively()
            promise.reject("ERR_EXPORT", "The video couldn't be processed (${exception.errorCodeName}).", exception)
          }
        })
        .build()
      transformer = t
      poll = Runnable {
        if (transformer !== t) return@Runnable
        if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) sendEvent("onVideoProgress", mapOf("progress" to holder.progress / 100.0))
        main.postDelayed(poll, 300)
      }
      try {
        t.start(edited, out.absolutePath)
        main.postDelayed(poll, 300)
      } catch (e: Exception) {
        transformer = null
        slot.deleteRecursively()
        promise.reject("ERR_EXPORT", "The video couldn't be processed.", e)
      }
    }.runOnQueue(Queues.MAIN)

    /** Stops the running video job; its promise rejects. */
    AsyncFunction("cancelVideo") {
      transformer?.cancel()
      transformer = null
    }.runOnQueue(Queues.MAIN)

    /** Opens Google's document scanner. Resolves with the pages as JPEGs, or [] if cancelled. */
    AsyncFunction("scanDocument") { pageLimit: Int, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_SCANNER", "The scanner can't open right now.", null)
        return@AsyncFunction
      }
      if (pendingScan != null) {
        promise.reject("ERR_BUSY", "The scanner is already open.", null)
        return@AsyncFunction
      }
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(true)
        .setPageLimit(pageLimit.coerceIn(1, 100))
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
        .build()
      GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          pendingScan = promise
          try {
            @Suppress("DEPRECATION")
            activity.startIntentSenderForResult(sender, SCAN_REQUEST, null, 0, 0, 0)
          } catch (e: Exception) {
            pendingScan = null
            promise.reject("ERR_SCANNER_UNAVAILABLE", "The scanner couldn't open.", e)
          }
        }
        .addOnFailureListener { e -> promise.reject("ERR_SCANNER_UNAVAILABLE", "The scanner isn't available on this phone.", e) }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != SCAN_REQUEST) return@OnActivityResult
      val promise = pendingScan ?: return@OnActivityResult
      pendingScan = null
      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve(emptyList<Map<String, Any?>>())
        return@OnActivityResult
      }
      try {
        val result = GmsDocumentScanningResult.fromActivityResultIntent(payload.data)
        val dir = File(outDir(), System.nanoTime().toString()).apply { mkdirs() }
        val pages = result?.pages.orEmpty().mapIndexed { i, page ->
          // Copy out of the scanner's own cache, which it may clear.
          val out = File(dir, "page-${i + 1}.jpg")
          context.contentResolver.openInputStream(page.imageUri)!!.use { inp -> out.outputStream().use { inp.copyTo(it) } }
          mapOf("uri" to Uri.fromFile(out).toString(), "size" to out.length().toDouble())
        }
        promise.resolve(pages)
      } catch (e: Exception) {
        promise.reject("ERR_SCANNER", "The scanned pages couldn't be read.", e)
      }
    }
  }

  companion object {
    private const val SCAN_REQUEST = 0xF05C
  }
}
