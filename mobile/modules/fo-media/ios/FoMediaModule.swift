import AVFoundation
import ExpoModulesCore
import UIKit
import VisionKit

/**
 * iOS side of FoMedia, matching the Android module's JS API:
 *  - video trim, resize, compress and mute with AVFoundation (AVAssetExportSession,
 *    hardware encoder, written straight to disk), with progress events;
 *  - document scanning with VisionKit's document camera (edge detection, crop,
 *    perspective fix, many pages in one go).
 *
 * Differences from Android: iOS export presets pick the bitrate themselves, so
 * `bitrate` is not used; `pageLimit` trims the pages after scanning.
 */
public class FoMediaModule: Module {
  private var export: AVAssetExportSession?
  private var progressTimer: Timer?
  private var scanDelegate: ScanDelegate?

  public func definition() -> ModuleDefinition {
    Name("FoMedia")
    Events("onVideoProgress")

    AsyncFunction("videoInfo") { (uri: String, promise: Promise) in
      guard let url = URL(string: uri) else {
        return promise.reject("ERR_READ", "This video couldn't be read.")
      }
      Task {
        do {
          promise.resolve(try await Self.info(AVURLAsset(url: url)))
        } catch {
          promise.reject("ERR_READ", "This video couldn't be read.")
        }
      }
    }

    AsyncFunction("transformVideo") { (uri: String, name: String, opts: [String: Any], promise: Promise) in
      if self.export != nil {
        return promise.reject("ERR_BUSY", "Another video is still being processed.")
      }
      guard let url = URL(string: uri) else {
        return promise.reject("ERR_READ", "This video couldn't be read.")
      }
      Task { @MainActor in
        do {
          try await self.transform(url: url, name: name, opts: opts, promise: promise)
        } catch {
          self.finish()
          promise.reject("ERR_EXPORT", "The video couldn't be processed (\(error.localizedDescription)).")
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("cancelVideo") {
      self.export?.cancelExport()
    }.runOnQueue(.main)

    AsyncFunction("scanDocument") { (pageLimit: Int, promise: Promise) in
      guard VNDocumentCameraViewController.isSupported else {
        return promise.reject("ERR_SCANNER_UNAVAILABLE", "The scanner isn't available on this device.")
      }
      if self.scanDelegate != nil {
        return promise.reject("ERR_BUSY", "The scanner is already open.")
      }
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCANNER", "The scanner can't open right now.")
      }
      let scanner = VNDocumentCameraViewController()
      let delegate = ScanDelegate(limit: max(1, min(pageLimit, 100))) { [weak self] result in
        scanner.dismiss(animated: true)
        self?.scanDelegate = nil
        switch result {
        case .success(let pages): promise.resolve(pages)
        case .failure: promise.reject("ERR_SCANNER", "The scanned pages couldn't be read.")
        }
      }
      self.scanDelegate = delegate
      scanner.delegate = delegate
      presenter.present(scanner, animated: true)
    }.runOnQueue(.main)
  }

  // MARK: - Video

  /** Duration, size as shown (after rotation), bitrate and tracks. */
  private static func info(_ asset: AVURLAsset) async throws -> [String: Any] {
    let duration = try await asset.load(.duration)
    let video = try await asset.loadTracks(withMediaType: .video).first
    let audio = try await asset.loadTracks(withMediaType: .audio).first
    var width = 0.0, height = 0.0, bitrate = 0.0
    if let video {
      let (size, transform, rate) = try await video.load(.naturalSize, .preferredTransform, .estimatedDataRate)
      let shown = size.applying(transform)
      width = abs(shown.width)
      height = abs(shown.height)
      bitrate = Double(rate)
    }
    return [
      "durationMs": duration.seconds.isFinite ? duration.seconds * 1000 : 0,
      "width": width,
      "height": height,
      "bitrate": bitrate,
      "hasVideo": video != nil,
      "hasAudio": audio != nil,
    ]
  }

  /** The export preset for a short side: never larger than the source. */
  private static func preset(shortSide: Int?, sourceShort: Double) -> String {
    guard let side = shortSide, Double(side) < sourceShort else { return AVAssetExportPresetHighestQuality }
    switch side {
    case ..<540: return AVAssetExportPreset640x480
    case ..<900: return AVAssetExportPreset1280x720
    default: return AVAssetExportPreset1920x1080
    }
  }

  @MainActor
  private func transform(url: URL, name: String, opts: [String: Any], promise: Promise) async throws {
    let asset = AVURLAsset(url: url)
    let src = try await Self.info(asset)
    guard src["hasVideo"] as? Bool == true, let videoTrack = try await asset.loadTracks(withMediaType: .video).first else {
      return promise.reject("ERR_READ", "This file has no video track.")
    }
    let duration = try await asset.load(.duration)
    let startMs = max(0, (opts["startMs"] as? Double) ?? 0)
    let endMs = (opts["endMs"] as? Double).map { min($0, duration.seconds * 1000) } ?? duration.seconds * 1000
    guard endMs > startMs else {
      return promise.reject("ERR_EXPORT", "The end must be after the start.")
    }
    let range = CMTimeRange(
      start: CMTime(seconds: startMs / 1000, preferredTimescale: 600),
      end: CMTime(seconds: endMs / 1000, preferredTimescale: 600)
    )
    let mute = opts["mute"] as? Bool == true

    // A composition holding the chosen part: video, plus sound unless muted.
    let composition = AVMutableComposition()
    guard let videoOut = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      return promise.reject("ERR_EXPORT", "The video couldn't be processed.")
    }
    try videoOut.insertTimeRange(range, of: videoTrack, at: .zero)
    videoOut.preferredTransform = try await videoTrack.load(.preferredTransform)
    if !mute, let audioTrack = try await asset.loadTracks(withMediaType: .audio).first,
       let audioOut = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
      try audioOut.insertTimeRange(range, of: audioTrack, at: .zero)
    }

    let sourceShort = min(src["width"] as? Double ?? 0, src["height"] as? Double ?? 0)
    let presetName = Self.preset(shortSide: (opts["shortSide"] as? Double).map { Int($0) }, sourceShort: sourceShort)
    guard let session = AVAssetExportSession(asset: composition, presetName: presetName) else {
      return promise.reject("ERR_EXPORT", "This phone can't export that video.")
    }

    let dir = FileManager.default.temporaryDirectory
      .appendingPathComponent("fo-media", isDirectory: true)
      .appendingPathComponent(UUID().uuidString, isDirectory: true)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let safe = String(name.map { "/\\:*?\"<>|".contains($0) ? "_" : $0 }.prefix(120))
    let out = dir.appendingPathComponent(safe)

    session.outputURL = out
    session.outputFileType = .mp4
    session.shouldOptimizeForNetworkUse = true
    export = session
    progressTimer = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { [weak self, weak session] _ in
      guard let session else { return }
      self?.sendEvent("onVideoProgress", ["progress": Double(session.progress)])
    }

    session.exportAsynchronously { [weak self] in
      DispatchQueue.main.async {
        self?.finish()
        switch session.status {
        case .completed:
          let size = (try? FileManager.default.attributesOfItem(atPath: out.path)[.size] as? NSNumber)?.doubleValue ?? 0
          let shown = videoOut.naturalSize.applying(videoOut.preferredTransform)
          promise.resolve([
            "uri": out.absoluteString,
            "size": size,
            "durationMs": range.duration.seconds * 1000,
            "width": abs(shown.width),
            "height": abs(shown.height),
          ])
        case .cancelled:
          try? FileManager.default.removeItem(at: dir)
          promise.reject("ERR_CANCELLED", "Stopped.")
        default:
          try? FileManager.default.removeItem(at: dir)
          promise.reject("ERR_EXPORT", "The video couldn't be processed (\(session.error?.localizedDescription ?? "unknown error")).")
        }
      }
    }
  }

  private func finish() {
    progressTimer?.invalidate()
    progressTimer = nil
    export = nil
  }
}

// MARK: - Scanner

private final class ScanDelegate: NSObject, VNDocumentCameraViewControllerDelegate {
  private let limit: Int
  private let done: (Result<[[String: Any]], Error>) -> Void

  init(limit: Int, done: @escaping (Result<[[String: Any]], Error>) -> Void) {
    self.limit = limit
    self.done = done
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
    do {
      let dir = FileManager.default.temporaryDirectory
        .appendingPathComponent("fo-media", isDirectory: true)
        .appendingPathComponent(UUID().uuidString, isDirectory: true)
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      var pages: [[String: Any]] = []
      for i in 0..<min(scan.pageCount, limit) {
        guard let data = scan.imageOfPage(at: i).jpegData(compressionQuality: 0.9) else { continue }
        let file = dir.appendingPathComponent("page-\(i + 1).jpg")
        try data.write(to: file)
        pages.append(["uri": file.absoluteString, "size": Double(data.count)])
      }
      done(.success(pages))
    } catch {
      done(.failure(error))
    }
  }

  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    done(.success([]))
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
    done(.failure(error))
  }
}
