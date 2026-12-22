import Foundation
import Network

/// The app's built-in web server, on 127.0.0.1 only.
///
/// It serves the copy of the website packed inside the app (so every tool that
/// runs on the device works offline), files the user opened on the Mac, and
/// forwards `/api/*` to the live server for the few features that need it
/// (Office conversion, AI, server-side video conversion).
final class LocalServer {
    struct Request {
        let method: String
        let target: String  // path and query, as sent
        let path: String  // decoded path, no query
        let query: String
        let headers: [String: String]  // lower-cased names
        var body = Data()
        var keepAlive: Bool { headers["connection"]?.lowercased() != "close" }
    }

    struct Response {
        var status: Int
        var headers: [String: String] = [:]
        var body = Data()
    }

    let siteDir: URL
    let remote: URL
    private(set) var port: UInt16 = 0
    var origin: String { "http://127.0.0.1:\(port)" }

    private var listener: NWListener?
    private let queue = DispatchQueue(label: "fusionoffice.server", qos: .userInitiated, attributes: .concurrent)
    private var rules: [(NSRegularExpression, [String: String])] = []
    private var bodyTypes: [String: String] = [:]
    private var opened: [String: URL] = [:]
    private let lock = NSLock()
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.default
        c.httpCookieStorage = .shared
        c.httpShouldSetCookies = true
        c.timeoutIntervalForRequest = 300
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    #if DEBUG
    /// Development only: lets tests drive the window (see build-app.sh --debug).
    var debugHandler: ((Request, @escaping (Response) -> Void) -> Void)?
    #endif

    init(siteDir: URL, remote: URL) {
        self.siteDir = siteDir
        self.remote = remote
        loadHeaderRules()
    }

    // MARK: - Starting

    /// Binds to a fixed port so the page's origin, and with it saved settings and
    /// signatures in localStorage, stay the same from launch to launch.
    func start(preferred: UInt16 = 47821) throws {
        for p in preferred..<(preferred + 20) {
            if try listen(on: p) {
                port = p
                return
            }
        }
        throw NSError(domain: "FusionOffice", code: 1, userInfo: [NSLocalizedDescriptionKey: "No free local port for the built-in server."])
    }

    private func listen(on p: UInt16) throws -> Bool {
        let params = NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: NWEndpoint.Port(rawValue: p)!)
        params.allowLocalEndpointReuse = true
        let l = try NWListener(using: params)
        let ready = DispatchSemaphore(value: 0)
        var ok = false
        l.stateUpdateHandler = { state in
            switch state {
            case .ready: ok = true; ready.signal()
            case .failed, .cancelled: ready.signal()
            default: break
            }
        }
        l.newConnectionHandler = { [weak self] c in self?.accept(c) }
        l.start(queue: queue)
        _ = ready.wait(timeout: .now() + 2)
        if ok {
            listener = l
            l.stateUpdateHandler = nil
        } else {
            l.cancel()
        }
        return ok
    }

    // MARK: - Files opened on the Mac

    /// Makes a file on disk fetchable by the page, at a path only the app knows.
    func register(_ file: URL) -> String {
        let token = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        lock.lock()
        opened[token] = file
        lock.unlock()
        return "/__fo/file/\(token)"
    }

    // MARK: - HTTP

    private func accept(_ c: NWConnection) {
        c.start(queue: queue)
        readHead(c, Data())
    }

    private func readHead(_ c: NWConnection, _ buffer: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 256 * 1024) { [weak self] data, _, done, error in
            guard let self else { return }
            var buf = buffer
            if let data { buf.append(data) }
            if let end = buf.range(of: Data("\r\n\r\n".utf8)) {
                guard var req = Self.parse(buf.subdata(in: buf.startIndex..<end.lowerBound)) else { return c.cancel() }
                let rest = buf.subdata(in: end.upperBound..<buf.endIndex)
                let length = Int(req.headers["content-length"] ?? "") ?? 0
                if rest.count >= length {
                    req.body = rest.prefix(length)
                    self.route(req, on: c)
                } else {
                    self.readBody(c, req, rest, length)
                }
            } else if done || error != nil || buf.count > 1_000_000 {
                c.cancel()
            } else {
                self.readHead(c, buf)
            }
        }
    }

    private func readBody(_ c: NWConnection, _ req: Request, _ have: Data, _ length: Int) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 4 * 1024 * 1024) { [weak self] data, _, done, error in
            guard let self else { return }
            var buf = have
            if let data { buf.append(data) }
            if buf.count >= length {
                var r = req
                r.body = buf.prefix(length)
                self.route(r, on: c)
            } else if done || error != nil {
                c.cancel()
            } else {
                self.readBody(c, req, buf, length)
            }
        }
    }

    private static func parse(_ head: Data) -> Request? {
        let lines = String(decoding: head, as: UTF8.self).components(separatedBy: "\r\n")
        let first = lines.first?.split(separator: " ") ?? []
        guard first.count >= 2 else { return nil }
        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let i = line.firstIndex(of: ":") else { continue }
            headers[line[..<i].lowercased()] = line[line.index(after: i)...].trimmingCharacters(in: .whitespaces)
        }
        let target = String(first[1])
        let parts = target.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        let rawPath = String(parts.first ?? "/")
        let path = rawPath.removingPercentEncoding ?? rawPath
        return Request(method: String(first[0]).uppercased(), target: target, path: path, query: parts.count > 1 ? String(parts[1]) : "", headers: headers)
    }

    private func route(_ req: Request, on c: NWConnection) {
        let reply: (Response) -> Void = { [weak self] res in self?.send(res, for: req, on: c) }
        #if DEBUG
        if req.path.hasPrefix("/__fo/debug/"), let debugHandler {
            return debugHandler(req, reply)
        }
        #endif
        if req.path.hasPrefix("/api/") {
            return proxy(req, reply)
        }
        reply(serve(req))
    }

    private func send(_ res: Response, for req: Request, on c: NWConnection) {
        var head = "HTTP/1.1 \(res.status) \(Self.reason(res.status))\r\n"
        var headers = res.headers
        headers["Content-Length"] = String(res.body.count)
        headers["Connection"] = req.keepAlive ? "keep-alive" : "close"
        for (k, v) in headers { head += "\(k): \(v)\r\n" }
        head += "\r\n"
        var out = Data(head.utf8)
        if req.method != "HEAD" { out.append(res.body) }
        c.send(content: out, completion: .contentProcessed { [weak self] error in
            if error == nil, req.keepAlive { self?.readHead(c, Data()) } else { c.cancel() }
        })
    }

    private static func reason(_ s: Int) -> String {
        switch s {
        case 200: return "OK"
        case 204: return "No Content"
        case 304: return "Not Modified"
        case 400: return "Bad Request"
        case 403: return "Forbidden"
        case 404: return "Not Found"
        case 405: return "Method Not Allowed"
        case 503: return "Service Unavailable"
        default: return "Status"
        }
    }

    // MARK: - The packed website

    private func loadHeaderRules() {
        guard let data = try? Data(contentsOf: siteDir.appendingPathComponent("headers.json")),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        for rule in json["rules"] as? [[String: Any]] ?? [] {
            if let pattern = rule["regex"] as? String, let re = try? NSRegularExpression(pattern: pattern),
               let headers = rule["headers"] as? [String: String] {
                rules.append((re, headers))
            }
        }
        bodyTypes = json["types"] as? [String: String] ?? [:]
    }

    private func serve(_ req: Request) -> Response {
        guard req.method == "GET" || req.method == "HEAD" else { return Response(status: 405) }
        if req.path.hasPrefix("/__fo/file/") { return serveOpened(String(req.path.dropFirst("/__fo/file/".count))) }
        if req.path.contains("..") || req.path.contains("\0") { return Response(status: 400) }

        var path = req.path
        if path.count > 1, path.hasSuffix("/") { path.removeLast() }
        // Client-side navigation asks for the page's React payload instead of its HTML.
        let wantsRSC = req.headers["rsc"] == "1" || req.query.contains("_rsc=")
        let page = path == "/" ? "/index" : path

        var candidates: [(String, String)] = []  // (file, content type)
        if wantsRSC {
            candidates.append((page + ".rsc", "text/x-component"))
        } else {
            candidates.append((path, bodyTypes[path] ?? Self.mime(path)))
            candidates.append((page + ".html", "text/html; charset=utf-8"))
        }
        for (file, type) in candidates where file != "/" {
            if var res = readPacked(file, type: type) {
                applyHeaders(&res, path: path)
                res.headers["Cache-Control"] = path.hasPrefix("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache"
                if wantsRSC { res.headers["Vary"] = "rsc, next-router-state-tree, next-router-prefetch" }
                return res
            }
        }
        var missing = readPacked(wantsRSC ? "/_not-found.rsc" : "/_not-found.html", type: wantsRSC ? "text/x-component" : "text/html; charset=utf-8") ?? Response(status: 404)
        missing.status = 404
        applyHeaders(&missing, path: path)
        return missing
    }

    /// A packed file, sent gzip-encoded when it was stored compressed.
    private func readPacked(_ rel: String, type: String) -> Response? {
        let plain = siteDir.appendingPathComponent(String(rel.dropFirst()))
        let gz = plain.appendingPathExtension("gz")
        if let data = try? Data(contentsOf: gz, options: .mappedIfSafe) {
            return Response(status: 200, headers: ["Content-Type": type, "Content-Encoding": "gzip", "Vary": "Accept-Encoding"], body: data)
        }
        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: plain.path, isDirectory: &isDir), !isDir.boolValue,
           let data = try? Data(contentsOf: plain, options: .mappedIfSafe) {
            return Response(status: 200, headers: ["Content-Type": type], body: data)
        }
        return nil
    }

    private func applyHeaders(_ res: inout Response, path: String) {
        let range = NSRange(path.startIndex..., in: path)
        for (re, headers) in rules where re.firstMatch(in: path, range: range) != nil {
            for (k, v) in headers { res.headers[k] = v }
        }
    }

    private func serveOpened(_ token: String) -> Response {
        lock.lock()
        let file = opened[token]
        lock.unlock()
        guard let file, let data = try? Data(contentsOf: file, options: .mappedIfSafe) else { return Response(status: 404) }
        return Response(status: 200, headers: ["Content-Type": Self.mime(file.path), "Cache-Control": "no-store"], body: data)
    }

    // MARK: - Online features

    private static let dropRequest: Set<String> = ["host", "origin", "referer", "connection", "keep-alive", "accept-encoding", "content-length", "cookie", "transfer-encoding"]
    private static let dropResponse: Set<String> = ["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive", "set-cookie", "strict-transport-security", "alt-svc", "report-to", "nel"]

    /// Sends /api/* to the live server. Its cookies (sign-in, the human check)
    /// stay in the app's own cookie store.
    private func proxy(_ req: Request, _ reply: @escaping (Response) -> Void) {
        guard let url = URL(string: remote.absoluteString + req.target) else { return reply(Response(status: 400)) }
        var r = URLRequest(url: url)
        r.httpMethod = req.method
        for (k, v) in req.headers where !Self.dropRequest.contains(k) { r.setValue(v, forHTTPHeaderField: k) }
        let remoteOrigin = "\(remote.scheme ?? "https")://\(remote.host ?? "")"
        r.setValue(remoteOrigin, forHTTPHeaderField: "Origin")
        r.setValue(remoteOrigin + "/", forHTTPHeaderField: "Referer")
        if !req.body.isEmpty { r.httpBody = req.body }
        session.dataTask(with: r) { data, response, _ in
            guard let http = response as? HTTPURLResponse else {
                let body = #"{"error":"You're offline. This feature needs the internet; every other tool keeps working.","code":"offline"}"#
                return reply(Response(status: 503, headers: ["Content-Type": "application/json", "Cache-Control": "no-store"], body: Data(body.utf8)))
            }
            var headers: [String: String] = [:]
            for (k, v) in http.allHeaderFields {
                guard let key = k as? String, !Self.dropResponse.contains(key.lowercased()) else { continue }
                headers[key] = "\(v)"
            }
            reply(Response(status: http.statusCode, headers: headers, body: data ?? Data()))
        }.resume()
    }

    // MARK: - Content types

    static func mime(_ path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "geojson": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "avif": return "image/avif"
        case "ico": return "image/x-icon"
        case "heic": return "image/heic"
        case "heif": return "image/heif"
        case "tif", "tiff": return "image/tiff"
        case "bmp": return "image/bmp"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "wasm": return "application/wasm"
        case "txt", "log": return "text/plain; charset=utf-8"
        case "md", "markdown": return "text/markdown; charset=utf-8"
        case "csv": return "text/csv"
        case "xml": return "application/xml"
        case "pdf": return "application/pdf"
        case "zip": return "application/zip"
        case "epub": return "application/epub+zip"
        case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        case "pptx": return "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        case "doc": return "application/msword"
        case "xls": return "application/vnd.ms-excel"
        case "ppt": return "application/vnd.ms-powerpoint"
        case "mp4", "m4v": return "video/mp4"
        case "mov": return "video/quicktime"
        case "webm": return "video/webm"
        case "mkv": return "video/x-matroska"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "wav": return "audio/wav"
        case "flac": return "audio/flac"
        case "ogg", "opus": return "audio/ogg"
        case "aac": return "audio/aac"
        default: return "application/octet-stream"
        }
    }
}
