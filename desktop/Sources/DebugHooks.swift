#if DEBUG
import AppKit
import WebKit

/// Development builds only (`scripts/build-app.sh --debug`): lets a test script
/// drive the main window through the built-in server. Release builds leave this out.
///   POST /__fo/debug/eval   body: JavaScript (async function body); returns its JSON result
///   GET  /__fo/debug/shot   PNG of the window's page
///   POST /__fo/debug/open   body: file paths, one per line; opens them as Finder would
extension AppDelegate {
    func installDebugHooks() {
        server.debugHandler = { [weak self] req, reply in
            DispatchQueue.main.async {
                guard let self else { return }
                let json = { (s: Int, v: Any) in
                    let data = (try? JSONSerialization.data(withJSONObject: ["result": v], options: [.fragmentsAllowed])) ?? Data()
                    reply(LocalServer.Response(status: s, headers: ["Content-Type": "application/json"], body: data))
                }
                let w = self.mainWindow()
                switch req.path {
                case "/__fo/debug/eval":
                    let script = String(decoding: req.body, as: UTF8.self)
                    w.webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                        switch result {
                        case .success(let value): json(200, value)
                        case .failure(let error): json(500, "\(error)")
                        }
                    }
                case "/__fo/debug/shot":
                    w.webView.takeSnapshot(with: nil) { image, _ in
                        guard let image, let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                              let png = rep.representation(using: .png, properties: [:]) else { return json(500, "no snapshot") }
                        reply(LocalServer.Response(status: 200, headers: ["Content-Type": "image/png"], body: png))
                    }
                case "/__fo/debug/human":
                    guard let web = HumanCheck.activeWeb else { return json(404, "no check running") }
                    let script = String(decoding: req.body, as: UTF8.self)
                    web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                        switch result {
                        case .success(let value): json(200, value)
                        case .failure(let error): json(500, "\(error)")
                        }
                    }
                case "/__fo/debug/open":
                    let paths = String(decoding: req.body, as: UTF8.self).split(separator: "\n").map { URL(fileURLWithPath: String($0)) }
                    self.open(paths)
                    json(200, paths.count)
                default:
                    json(404, "unknown")
                }
            }
        }
    }
}
#endif
