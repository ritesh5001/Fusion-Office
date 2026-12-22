import AppKit
import UserNotifications
import WebKit

/// One app window showing the packed website in macOS's own WebKit.
final class WebWindow: NSWindowController, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let webView: WKWebView
    private unowned let app: AppDelegate
    /// Files to hand to the page once its next load finishes.
    private var delivery: [[String: Any]]?
    private var downloads: [ObjectIdentifier: URL] = [:]

    static func makeConfiguration() -> WKWebViewConfiguration {
        let c = WKWebViewConfiguration()
        c.websiteDataStore = .default()
        c.applicationNameForUserAgent = "Version/26.0 Safari/605.1.15 FusionOfficeMac/\(AppDelegate.version)"
        c.mediaTypesRequiringUserActionForPlayback = []
        c.allowsAirPlayForMediaPlayback = true
        c.preferences.javaScriptCanOpenWindowsAutomatically = true
        if #available(macOS 12.3, *) { c.preferences.isElementFullscreenEnabled = true }
        return c
    }

    private let human = HumanCheckBridge()

    init(app: AppDelegate, configuration: WKWebViewConfiguration? = nil, main: Bool) {
        self.app = app
        var config = configuration
        if config == nil {
            // Pop-ups reuse their opener's configuration, which already has these.
            let c = Self.makeConfiguration()
            c.userContentController.addUserScript(WKUserScript(source: HumanCheck.pageShim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            c.userContentController.addScriptMessageHandler(human, contentWorld: .page, name: "foHuman")
            config = c
        }
        webView = WKWebView(frame: .zero, configuration: config!)
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1360, height: 880),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = "Fusion Office"
        window.minSize = NSSize(width: 900, height: 600)
        window.backgroundColor = NSColor(srgbRed: 0x0a / 255, green: 0x0c / 255, blue: 0x11 / 255, alpha: 1)
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: .darkAqua)
        window.tabbingMode = .disallowed
        super.init(window: window)
        window.delegate = self
        human.window = window

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsMagnification = true
        webView.setValue(false, forKey: "drawsBackground")
        #if DEBUG
        if #available(macOS 13.3, *) { webView.isInspectable = true }
        #endif
        window.contentView = webView

        if main {
            window.center()
            window.setFrameAutosaveName("FusionOfficeMain")
        } else {
            window.setContentSize(NSSize(width: 1100, height: 780))
            window.cascadeTopLeft(from: NSPoint(x: 40, y: 40))
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    func load(_ path: String) {
        guard let url = URL(string: app.server.origin + path) else { return }
        webView.load(URLRequest(url: url))
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
    }

    /// Opens `path` and gives the page these files once it has loaded.
    func load(_ path: String, handing files: [[String: Any]]) {
        delivery = files
        load(path)
    }

    func windowWillClose(_ notification: Notification) {
        app.windowClosed(self)
    }

    // MARK: - Handing files to the page

    /// The website takes files from window.__foFiles when the "fo-files" event
    /// fires (or on mount): see client/src/lib/tools/handoff.ts.
    private static let deliverScript = """
        const files = await Promise.all(items.map(async (f) => {
          const blob = await (await fetch(f.url)).blob();
          return new File([blob], f.name, { type: f.type, lastModified: f.lastModified });
        }));
        window.__foFiles = files;
        window.dispatchEvent(new Event("fo-files"));
        return files.length;
        """

    private func deliverIfPending() {
        guard let items = delivery else { return }
        delivery = nil
        webView.callAsyncJavaScript(Self.deliverScript, arguments: ["items": items], in: nil, in: .page) { _ in }
    }

    // MARK: - Navigation

    private func isLocal(_ url: URL) -> Bool {
        url.host == "127.0.0.1" && url.port.map(UInt16.init) == app.server.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences,
                 decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
        if action.shouldPerformDownload { return decisionHandler(.download, preferences) }
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.allow, preferences) }
        switch scheme {
        case "mailto", "tel", "sms", "facetime":
            NSWorkspace.shared.open(url)
            return decisionHandler(.cancel, preferences)
        case "http", "https":
            // Other websites open in the default browser; frames (the HTTP client's sender) stay.
            if !isLocal(url), action.targetFrame?.isMainFrame ?? true {
                NSWorkspace.shared.open(url)
                return decisionHandler(.cancel, preferences)
            }
        default:
            break
        }
        decisionHandler(.allow, preferences)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        if !response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") {
            return decisionHandler(.download)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        deliverIfPending()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: - Pop-ups, file pickers and dialogs

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let scheme = url?.scheme?.lowercased() ?? "about"
        if let url, scheme == "http" || scheme == "https", !isLocal(url) {
            NSWorkspace.shared.open(url)
            return nil
        }
        // Results previewed in a new tab (blob:) and the app's own pages open in an app window.
        return app.newWindow(configuration: configuration).webView
    }

    func webViewDidClose(_ webView: WKWebView) {
        close()
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        guard let window else { return completionHandler(nil) }
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? field.stringValue : nil)
    }

    /// Camera and microphone for the recorders and the QR scanner; macOS asks the user once.
    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == "127.0.0.1" ? .grant : .deny)
    }

    // MARK: - Downloads

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        let target = Self.uniqueURL(in: dir, name: suggestedFilename.isEmpty ? "download" : suggestedFilename)
        downloads[ObjectIdentifier(download)] = target
        completionHandler(target)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let target = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        // Bounces the Downloads stack in the Dock, as Safari does.
        DistributedNotificationCenter.default().post(name: .init("com.apple.DownloadFileFinished"), object: target.path)
        app.notifySaved(target)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: ObjectIdentifier(download))
    }

    static func uniqueURL(in dir: URL, name: String) -> URL {
        let safe = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        let ext = (safe as NSString).pathExtension
        let base = (safe as NSString).deletingPathExtension
        var url = dir.appendingPathComponent(safe)
        var i = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = dir.appendingPathComponent(ext.isEmpty ? "\(base) (\(i))" : "\(base) (\(i)).\(ext)")
            i += 1
        }
        return url
    }
}
