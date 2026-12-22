import Foundation

/// Which screen of the app a file opened on the Mac goes to. The table comes
/// from scripts/routes.cjs (written to site/routes.json at build time).
struct Routes {
    private var editors: [String: [String]] = ["/write": ["docx", "doc", "odt", "rtf"], "/sheets": ["xlsx", "xlsm", "xls", "ods"], "/slides": ["pptx", "ppt", "odp"]]
    private var media: [String] = ["mp4", "m4v", "mov", "webm", "mkv", "ogv", "mp3", "m4a", "wav", "flac", "ogg", "aac", "opus"]

    init() {}

    init(json url: URL) {
        guard let data = try? Data(contentsOf: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        if let e = obj["editors"] as? [String: [String]] { editors = e }
        if let m = obj["media"] as? [String] { media = m }
    }

    func path(for name: String) -> String {
        let ext = (name as NSString).pathExtension.lowercased()
        for (path, exts) in editors where exts.contains(ext) { return path }
        if media.contains(ext) { return "/tools/video-player" }
        if ext == "pdf" { return "/viewer?v=pdf-viewer" }
        return "/viewer"
    }
}
