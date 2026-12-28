import Foundation
import Network

/// Lightweight loopback-only static HTTP server serving the bundled `web/` folder.
/// Serving over `http://localhost:<port>` ensures Three.js assets, Lua scripts, and
/// Firebase Authentication all run on an authorized HTTP origin instead of `file://`.
final class LocalWebServer {
    let port: UInt16
    private let rootURL: URL
    private let queue = DispatchQueue(label: "com.lwbox.localserver", qos: .userInitiated)
    private var listener: NWListener?
    private var onReady: (() -> Void)?
    private var onError: ((Error) -> Void)?
    private var didNotifyReady = false

    private static let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "htm": "text/html; charset=utf-8",
        "js": "application/javascript; charset=utf-8",
        "mjs": "application/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "map": "application/json; charset=utf-8",
        "txt": "text/plain; charset=utf-8",
        "lua": "text/plain; charset=utf-8",
        "svg": "image/svg+xml",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "gif": "image/gif",
        "webp": "image/webp",
        "ico": "image/x-icon",
        "woff": "font/woff",
        "woff2": "font/woff2",
        "ttf": "font/ttf",
        "otf": "font/otf",
        "wasm": "application/wasm",
        "glb": "model/gltf-binary",
        "gltf": "model/gltf+json",
        "bin": "application/octet-stream",
        "obj": "text/plain; charset=utf-8",
        "mtl": "text/plain; charset=utf-8",
        "mp3": "audio/mpeg",
        "wav": "audio/wav",
        "ogg": "audio/ogg",
        "m4a": "audio/mp4",
        "mp4": "video/mp4",
        "webmanifest": "application/manifest+json",
    ]

    init(rootURL: URL, port: UInt16 = 4173) {
        self.rootURL = rootURL.standardizedFileURL
        self.port = port
    }

    var baseURL: URL {
        URL(string: "http://localhost:\(port)/")!
    }

    func start(onReady: @escaping () -> Void, onError: @escaping (Error) -> Void) {
        stop()
        self.onReady = onReady
        self.onError = onError
        self.didNotifyReady = false

        guard let nwPort = NWEndpoint.Port(rawValue: port) else {
            DispatchQueue.main.async {
                onError(NSError(domain: "LocalWebServer", code: -1, userInfo: [
                    NSLocalizedDescriptionKey: "Invalid port \(self.port)",
                ]))
            }
            return
        }

        let parameters = NWParameters.tcp
        parameters.allowLocalEndpointReuse = true

        do {
            let listener = try NWListener(using: parameters, on: nwPort)
            self.listener = listener

            listener.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    if !self.didNotifyReady {
                        self.didNotifyReady = true
                        let callback = self.onReady
                        DispatchQueue.main.async { callback?() }
                    }
                case .failed(let error):
                    let callback = self.onError
                    DispatchQueue.main.async { callback?(error) }
                default:
                    break
                }
            }

            listener.newConnectionHandler = { [weak self] connection in
                guard let self = self else {
                    connection.cancel()
                    return
                }
                guard Self.isLoopback(connection.endpoint) else {
                    connection.cancel()
                    return
                }
                self.handle(connection: connection)
            }

            listener.start(queue: queue)
        } catch {
            DispatchQueue.main.async { onError(error) }
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil
        didNotifyReady = false
    }

    private static func isLoopback(_ endpoint: NWEndpoint) -> Bool {
        switch endpoint {
        case .hostPort(let host, _):
            switch host {
            case .ipv4(let addr):
                return addr == .loopback || addr.debugDescription.hasPrefix("127.")
            case .ipv6(let addr):
                let desc = addr.debugDescription.lowercased()
                return addr == .loopback || desc == "::1" || desc.hasPrefix("::ffff:127.")
            case .name(let name, _):
                return name == "localhost" || name == "127.0.0.1" || name == "::1"
            @unknown default:
                return false
            }
        default:
            return false
        }
    }

    private func handle(connection: NWConnection) {
        connection.start(queue: queue)
        receiveRequest(on: connection, buffer: Data())
    }

    private func receiveRequest(on connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, isComplete, error in
            guard let self = self else {
                connection.cancel()
                return
            }
            if error != nil {
                connection.cancel()
                return
            }
            var accum = buffer
            if let data = data {
                accum.append(data)
            }
            if accum.range(of: Data("\r\n\r\n".utf8)) != nil || isComplete || accum.count > 65_536 {
                self.respond(to: accum, on: connection)
            } else {
                self.receiveRequest(on: connection, buffer: accum)
            }
        }
    }

    private func respond(to requestData: Data, on connection: NWConnection) {
        guard let requestText = String(data: requestData, encoding: .utf8),
              let firstLine = requestText.components(separatedBy: "\r\n").first else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), headOnly: false, on: connection)
            return
        }

        let parts = firstLine.split(separator: " ")
        guard parts.count >= 2 else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), headOnly: false, on: connection)
            return
        }

        let method = String(parts[0]).uppercased()
        let rawTarget = String(parts[1])
        guard method == "GET" || method == "HEAD" else {
            sendResponse(status: "405 Method Not Allowed", contentType: "text/plain; charset=utf-8", body: Data("Method Not Allowed".utf8), headOnly: false, on: connection)
            return
        }

        let headOnly = (method == "HEAD")
        let cleanTarget = rawTarget
            .components(separatedBy: "#").first?
            .components(separatedBy: "?").first ?? "/"
        let decodedPath = cleanTarget.removingPercentEncoding ?? cleanTarget
        let relative = decodedPath.hasPrefix("/") ? String(decodedPath.dropFirst()) : decodedPath

        let fileURL = resolveFile(relativePath: relative)
        guard let targetURL = fileURL, let body = try? Data(contentsOf: targetURL, options: .mappedIfSafe) else {
            sendResponse(status: "404 Not Found", contentType: "text/plain; charset=utf-8", body: Data("Not Found".utf8), headOnly: headOnly, on: connection)
            return
        }

        let ext = targetURL.pathExtension.lowercased()
        let mime = Self.mimeTypes[ext] ?? "application/octet-stream"
        let cacheHeader = (ext == "html" || ext == "htm" || ext == "json")
            ? "no-cache"
            : "public, max-age=3600"

        sendResponse(status: "200 OK", contentType: mime, cacheControl: cacheHeader, body: body, headOnly: headOnly, on: connection)
    }

    private func resolveFile(relativePath: String) -> URL? {
        let fm = FileManager.default
        let rootPath = rootURL.path

        let candidate: URL
        if relativePath.isEmpty {
            candidate = rootURL.appendingPathComponent("index.html")
        } else {
            candidate = rootURL.appendingPathComponent(relativePath)
        }

        let standardized = candidate.standardizedFileURL
        guard standardized.path == rootPath || standardized.path.hasPrefix(rootPath + "/") else {
            return nil
        }

        var isDir: ObjCBool = false
        if fm.fileExists(atPath: standardized.path, isDirectory: &isDir) {
            if isDir.boolValue {
                let index = standardized.appendingPathComponent("index.html")
                if fm.fileExists(atPath: index.path) {
                    return index
                }
            } else {
                return standardized
            }
        }

        // Support clean Next.js exported routes (e.g., `/shop` -> `/shop.html` or `/shop/index.html`)
        if standardized.pathExtension.isEmpty {
            let htmlSibling = standardized.appendingPathExtension("html")
            if fm.fileExists(atPath: htmlSibling.path) {
                return htmlSibling
            }
            let dirIndex = standardized.appendingPathComponent("index.html")
            if fm.fileExists(atPath: dirIndex.path) {
                return dirIndex
            }
            let fallback = rootURL.appendingPathComponent("index.html")
            if fm.fileExists(atPath: fallback.path) {
                return fallback
            }
        }

        return nil
    }

    private func sendResponse(
        status: String,
        contentType: String,
        cacheControl: String = "no-cache",
        body: Data,
        headOnly: Bool,
        on connection: NWConnection
    ) {
        let headers = [
            "HTTP/1.1 \(status)",
            "Content-Type: \(contentType)",
            "Content-Length: \(body.count)",
            "Cache-Control: \(cacheControl)",
            "X-Content-Type-Options: nosniff",
            "Connection: close",
            "",
            "",
        ].joined(separator: "\r\n")

        var packet = Data(headers.utf8)
        if !headOnly {
            packet.append(body)
        }

        connection.send(content: packet, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }
}
