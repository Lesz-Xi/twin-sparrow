import Foundation

struct AnaNativeCapturePayload: Codable, Equatable {
    let commandText: String
    let inputMode: AnaInputMode
    let sourceURL: URL?
    let sourceTitle: String?
    let contextKind: AnaContextKind?
    let contextPreview: String?
    let contentType: String?
    let byteSize: Int?
    let attachmentId: String?
    let attachmentFilename: String?
    let receivedAt: AnaIsoTimestamp
}

struct AnaNativeCaptureInbox {
    private let storageKey = "ana.nativeCapture.pending"
    var userDefaults: UserDefaults = .standard

    func save(_ payload: AnaNativeCapturePayload) throws {
        let data = try JSONEncoder().encode(payload)
        userDefaults.set(data, forKey: storageKey)
    }

    func load() -> AnaNativeCapturePayload? {
        guard let data = userDefaults.data(forKey: storageKey) else { return nil }
        return try? JSONDecoder().decode(AnaNativeCapturePayload.self, from: data)
    }

    func consume() -> AnaNativeCapturePayload? {
        let payload = load()
        userDefaults.removeObject(forKey: storageKey)
        return payload
    }
}

struct AnaNativeCaptureURLParser {
    func parse(_ url: URL) -> AnaNativeCapturePayload? {
        guard url.scheme == "ana" else { return nil }
        let isCaptureRoute = url.host == "capture" || url.path == "/capture"
        guard isCaptureRoute else { return nil }
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }

        let items = components.queryItems ?? []
        let sourceURL = value(for: "url", in: items).flatMap(URL.init(string:))
        let sourceTitle = value(for: "title", in: items)
        let contextKind = value(for: "kind", in: items).flatMap(AnaContextKind.init(rawValue:))
        let contentType = value(for: "contentType", in: items)
        let byteSize = value(for: "byteSize", in: items).flatMap(Int.init)
        let attachmentId = value(for: "attachmentId", in: items)
        let attachmentFilename = value(for: "attachmentFilename", in: items)
        let mode = value(for: "mode", in: items).flatMap(AnaInputMode.init(rawValue:)) ?? .shareExtension
        let explicitCommand = value(for: "text", in: items) ?? value(for: "command", in: items)
        let fallbackCommand = sourceTitle.map { "Review shared \($0)" } ?? contextKind.map { "Review shared \($0.displayTitle.lowercased())" }
        let trimmedCommand = (explicitCommand ?? fallbackCommand ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmedCommand.isEmpty == false else { return nil }

        return AnaNativeCapturePayload(
            commandText: trimmedCommand,
            inputMode: mode,
            sourceURL: sourceURL,
            sourceTitle: sourceTitle,
            contextKind: contextKind,
            contextPreview: value(for: "preview", in: items) ?? sourceURL?.absoluteString ?? attachmentFilename,
            contentType: contentType,
            byteSize: byteSize,
            attachmentId: attachmentId,
            attachmentFilename: attachmentFilename,
            receivedAt: Date().anaIsoTimestamp
        )
    }

    private func value(for name: String, in items: [URLQueryItem]) -> String? {
        items.first { $0.name == name }?.value
    }
}

extension Date {
    var anaIsoTimestamp: AnaIsoTimestamp {
        ISO8601DateFormatter().string(from: self)
    }
}
