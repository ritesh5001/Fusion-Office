import AppKit
import WebKit

/// Cloudflare's "are you a person" check (Turnstile) for server features.
///
/// The widget only runs on the website's own address, not on the app's local
/// one, so the app runs it in a small sheet that presents itself as
/// www.fusionoffice.online and hands the token back to the page. The page
/// sees an ordinary `window.turnstile` (installed by `pageShim`), so the
/// website's own check code (client/src/lib/human.ts) is unchanged.
final class HumanCheck: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    /// Installed in the app's pages: a stand-in for Cloudflare's script that asks the app.
    static let pageShim = """
        (() => {
          if (location.hostname !== "127.0.0.1" || !window.webkit?.messageHandlers?.foHuman) return;
          let n = 0;
          window.turnstile = {
            render(el, o) {
              const id = "fo-human-" + ++n;
              window.webkit.messageHandlers.foHuman.postMessage({ sitekey: o.sitekey, action: o.action || "" }).then(
                (token) => o.callback && o.callback(token),
                () => { for (let i = 0; i < 3; i++) o["error-callback"]?.("app"); });
              return id;
            },
            reset() {},
            remove() {},
          };
        })();
        """

    private let sheet: NSWindow
    private let web: WKWebView
    private var completion: ((Result<String, Error>) -> Void)?

    private init(sitekey: String, action: String) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 400, height: 150), configuration: config)
        sheet = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 400, height: 210), styleMask: [.titled], backing: .buffered, defer: false)
        super.init()
        config.userContentController.add(self, name: "done")
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")

        let content = NSView(frame: sheet.contentRect(forFrameRect: sheet.frame))
        sheet.contentView = content
        sheet.appearance = NSAppearance(named: .darkAqua)
        let title = NSTextField(labelWithString: "Quick security check")
        title.font = .boldSystemFont(ofSize: 15)
        title.frame = NSRect(x: 20, y: 172, width: 360, height: 22)
        let note = NSTextField(labelWithString: "This feature runs on our server, so Cloudflare checks you're a person.")
        note.font = .systemFont(ofSize: 11.5)
        note.textColor = .secondaryLabelColor
        note.frame = NSRect(x: 20, y: 152, width: 370, height: 18)
        web.frame = NSRect(x: 0, y: 48, width: 400, height: 100)
        let cancel = NSButton(title: "Cancel", target: self, action: #selector(cancelled))
        cancel.keyEquivalent = "\u{1b}"
        cancel.frame = NSRect(x: 296, y: 12, width: 88, height: 30)
        [title, note, web, cancel].forEach(content.addSubview)

        let key = sitekey.replacingOccurrences(of: "\"", with: "")
        let act = action.replacingOccurrences(of: "\"", with: "")
        let html = """
            <!DOCTYPE html><html><head><meta name="viewport" content="width=device-width">
            <style>html,body{margin:0;background:transparent}body{display:flex;justify-content:center;padding-top:14px}</style>
            <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onload="go()" onerror="fail('script')"></script>
            <script>
              let fails = 0;
              function fail(code) { window.webkit.messageHandlers.done.postMessage({ error: String(code) }); }
              function go() {
                turnstile.render(document.getElementById("w"), {
                  sitekey: "\(key)", action: "\(act)", theme: "dark", appearance: "always",
                  callback: (t) => window.webkit.messageHandlers.done.postMessage({ token: t }),
                  "error-callback": (c) => { if (++fails >= 3) fail(c); return true; },
                });
              }
            </script></head><body><div id="w"></div></body></html>
            """
        // Loaded as the website's own address, which is where the widget is allowed to run.
        web.loadHTMLString(html, baseURL: AppDelegate.website)
    }

    private static var active: HumanCheck?
    #if DEBUG
    /// Development builds: the check's web view, for the test hooks.
    static var activeWeb: WKWebView? { active?.web }
    #endif

    static func run(sitekey: String, action: String, over window: NSWindow?, completion: @escaping (Result<String, Error>) -> Void) {
        active?.finish(.failure(CheckError.cancelled))
        let check = HumanCheck(sitekey: sitekey, action: action)
        check.completion = completion
        active = check
        if let window { window.beginSheet(check.sheet) } else { check.sheet.center(); check.sheet.makeKeyAndOrderFront(nil) }
        // Give up after two minutes rather than leave the page waiting.
        DispatchQueue.main.asyncAfter(deadline: .now() + 120) { [weak check] in check?.finish(.failure(CheckError.timedOut)) }
    }

    enum CheckError: Error { case cancelled, timedOut, failed(String) }

    @objc private func cancelled() { finish(.failure(CheckError.cancelled)) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body as? [String: Any] ?? [:]
        if let token = body["token"] as? String {
            finish(.success(token))
        } else {
            finish(.failure(CheckError.failed(body["error"] as? String ?? "unknown")))
        }
    }

    private func finish(_ result: Result<String, Error>) {
        guard let completion else { return }
        self.completion = nil
        web.configuration.userContentController.removeScriptMessageHandler(forName: "done")
        if let parent = sheet.sheetParent { parent.endSheet(sheet) } else { sheet.orderOut(nil) }
        if Self.active === self { Self.active = nil }
        completion(result)
    }
}

/// Receives the page's request for a check (from `HumanCheck.pageShim`).
final class HumanCheckBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var window: NSWindow?

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.securityOrigin.host == "127.0.0.1",
              let body = message.body as? [String: Any], let sitekey = body["sitekey"] as? String else {
            return replyHandler(nil, "refused")
        }
        HumanCheck.run(sitekey: sitekey, action: body["action"] as? String ?? "", over: window) { result in
            switch result {
            case .success(let token): replyHandler(token, nil)
            case .failure(let error): replyHandler(nil, "\(error)")
            }
        }
    }
}
