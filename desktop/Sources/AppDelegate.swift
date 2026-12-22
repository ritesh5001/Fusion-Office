import AppKit
import UserNotifications
import WebKit

/// Fusion Office for Mac: the website's tools, packed inside the app and run
/// offline in macOS's own WebKit. Only server features (Office conversion, AI,
/// server-side video conversion) use the internet.
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate, UNUserNotificationCenterDelegate {
    static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"
    static let website = URL(string: "https://www.fusionoffice.online")!

    private(set) var server: LocalServer!
    private var windows: [WebWindow] = []
    private var main: WebWindow?
    private var ready = false
    private var openedEarly: [URL] = []
    private var routes = Routes()
    private let recentMenu = NSMenu(title: "Open Recent")

    // MARK: - Launch

    func applicationDidFinishLaunching(_ notification: Notification) {
        let site = Bundle.main.resourceURL!.appendingPathComponent("site")
        let remote = URL(string: ProcessInfo.processInfo.environment["FO_REMOTE"] ?? Self.website.absoluteString)!
        server = LocalServer(siteDir: site, remote: remote)
        routes = Routes(json: site.appendingPathComponent("routes.json"))
        do {
            try server.start()
        } catch {
            let alert = NSAlert(error: error)
            alert.runModal()
            NSApp.terminate(nil)
            return
        }
        #if DEBUG
        installDebugHooks()
        #endif
        NSApp.mainMenu = buildMenu()
        UNUserNotificationCenter.current().delegate = self
        ready = true
        if openedEarly.isEmpty {
            mainWindow().load("/")
        } else {
            open(openedEarly)
            openedEarly = []
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { mainWindow().load("/") }
        return true
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // MARK: - Windows

    func mainWindow() -> WebWindow {
        if let main { return main }
        let w = WebWindow(app: self, main: true)
        windows.append(w)
        main = w
        return w
    }

    func newWindow(configuration: WKWebViewConfiguration) -> WebWindow {
        let w = WebWindow(app: self, configuration: configuration, main: false)
        windows.append(w)
        w.showWindow(nil)
        return w
    }

    func windowClosed(_ w: WebWindow) {
        windows.removeAll { $0 === w }
        if main === w { main = nil }
    }

    private var current: WebWindow? {
        windows.first { $0.window?.isKeyWindow == true } ?? main
    }

    // MARK: - Opening files (Finder, the Dock, File > Open)

    func application(_ application: NSApplication, open urls: [URL]) {
        if ready { open(urls) } else { openedEarly += urls }
    }

    func open(_ urls: [URL]) {
        let files = urls.filter { url in
            var isDir: ObjCBool = false
            return FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) && !isDir.boolValue
        }
        guard let first = files.first else { return }
        let items: [[String: Any]] = files.map { url in
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
            let modified = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()
            return [
                "url": server.register(url),
                "name": url.lastPathComponent,
                "type": LocalServer.mime(url.path) == "application/octet-stream" ? "" : LocalServer.mime(url.path),
                "lastModified": modified.timeIntervalSince1970 * 1000,
            ]
        }
        let w = mainWindow()
        w.load(routes.path(for: first.lastPathComponent), handing: items)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func openDocument(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.begin { [weak self] result in
            if result == .OK { self?.open(panel.urls) }
        }
    }

    @objc private func openRecent(_ sender: NSMenuItem) {
        if let url = sender.representedObject as? URL { open([url]) }
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        guard menu === recentMenu else { return }
        menu.removeAllItems()
        for url in NSDocumentController.shared.recentDocumentURLs {
            let item = NSMenuItem(title: url.lastPathComponent, action: #selector(openRecent(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = url
            item.image = NSWorkspace.shared.icon(forFile: url.path)
            item.image?.size = NSSize(width: 16, height: 16)
            menu.addItem(item)
        }
        if !menu.items.isEmpty { menu.addItem(.separator()) }
        menu.addItem(withTitle: "Clear Menu", action: #selector(NSDocumentController.clearRecentDocuments(_:)), keyEquivalent: "")
    }

    // MARK: - Saved files

    func notifySaved(_ file: URL) {
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert]) { granted, _ in
            guard granted else { return }
            let content = UNMutableNotificationContent()
            content.title = "Saved to Downloads"
            content.body = file.lastPathComponent
            content.userInfo = ["path": file.path]
            center.add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil))
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        if let path = response.notification.request.content.userInfo["path"] as? String {
            NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: path)])
        }
        completionHandler()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner])
    }

    // MARK: - Menu

    @objc private func go(_ sender: NSMenuItem) {
        guard let path = sender.representedObject as? String else { return }
        (current ?? mainWindow()).load(path)
    }

    @objc private func back(_ sender: Any?) { current?.webView.goBack() }
    @objc private func forward(_ sender: Any?) { current?.webView.goForward() }
    @objc private func reload(_ sender: Any?) { current?.webView.reload() }
    @objc private func zoomIn(_ sender: Any?) { current.map { $0.webView.pageZoom = min($0.webView.pageZoom + 0.1, 3) } }
    @objc private func zoomOut(_ sender: Any?) { current.map { $0.webView.pageZoom = max($0.webView.pageZoom - 0.1, 0.5) } }
    @objc private func actualSize(_ sender: Any?) { current?.webView.pageZoom = 1 }
    @objc private func openWebsite(_ sender: Any?) { NSWorkspace.shared.open(Self.website) }

    private func buildMenu() -> NSMenu {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let m = NSMenu(title: title)
            items.forEach(m.addItem)
            let holder = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            holder.submenu = m
            bar.addItem(holder)
            return m
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            i.target = target
            return i
        }
        func page(_ title: String, _ path: String, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = item(title, #selector(go(_:)), key, mods, target: self)
            i.representedObject = path
            return i
        }

        _ = menu("Fusion Office", [
            item("About Fusion Office", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Open Website in Browser", #selector(openWebsite(_:)), target: self),
            .separator(),
            item("Hide Fusion Office", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
            .separator(),
            item("Quit Fusion Office", #selector(NSApplication.terminate(_:)), "q"),
        ])

        let recent = NSMenuItem(title: "Open Recent", action: nil, keyEquivalent: "")
        recent.submenu = recentMenu
        recentMenu.delegate = self
        _ = menu("File", [
            item("Open…", #selector(openDocument(_:)), "o", target: self),
            recent,
            .separator(),
            item("Close Window", #selector(NSWindow.performClose(_:)), "w"),
        ])

        _ = menu("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])

        _ = menu("View", [
            item("Reload", #selector(reload(_:)), "r", target: self),
            .separator(),
            item("Actual Size", #selector(actualSize(_:)), "0", target: self),
            item("Zoom In", #selector(zoomIn(_:)), "+", target: self),
            item("Zoom Out", #selector(zoomOut(_:)), "-", target: self),
            .separator(),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])

        _ = menu("Go", [
            item("Back", #selector(back(_:)), "[", target: self),
            item("Forward", #selector(forward(_:)), "]", target: self),
            .separator(),
            page("Home", "/", "h", [.command, .shift]),
            page("All Tools", "/tools", "t", [.command, .shift]),
            .separator(),
            page("PDF Tools", "/pdf-tools"),
            page("Office Tools", "/office-tools"),
            page("Image Tools", "/image-tools"),
            page("Audio & Video Tools", "/audio-video-tools"),
            page("Text Tools", "/text-tools"),
            page("Developer Tools", "/developer-tools"),
            page("Design Tools", "/design-tools"),
            page("Calculators", "/calculators"),
            page("Utilities", "/utilities"),
            .separator(),
            page("PDF Editor", "/editor"),
            page("Word Editor", "/write"),
            page("Excel Editor", "/sheets"),
            page("PowerPoint Editor", "/slides"),
        ])

        let windowMenu = menu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
            .separator(),
            item("Bring All to Front", #selector(NSApplication.arrangeInFront(_:))),
        ])
        NSApp.windowsMenu = windowMenu

        let help = menu("Help", [
            page("Guides", "/guides"),
            page("Privacy", "/privacy"),
            page("Send Feedback", "/contact"),
        ])
        NSApp.helpMenu = help
        return bar
    }
}
