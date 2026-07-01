import AppIntents
import Foundation

@available(iOS 17.0, *)
struct CaptureAnaCommandIntent: AppIntent {
    static var title: LocalizedStringResource = "Capture in Ana"
    static var description = IntentDescription("Open Ana with a reviewed command draft. Ana will not execute the command until you submit or approve it inside the app.")
    static var openAppWhenRun = true

    @Parameter(title: "Command")
    var command: String

    @Parameter(title: "Source URL")
    var sourceURL: URL?

    init() {
        self.command = ""
        self.sourceURL = nil
    }

    init(command: String, sourceURL: URL? = nil) {
        self.command = command
        self.sourceURL = sourceURL
    }

    func perform() async throws -> some IntentResult {
        try saveCapture(inputMode: .shortcut)
        return .result()
    }

    private func saveCapture(inputMode: AnaInputMode) throws {
        let trimmedCommand = command.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmedCommand.isEmpty == false else { return }
        try AnaNativeCaptureInbox().save(
            AnaNativeCapturePayload(
                commandText: trimmedCommand,
                inputMode: inputMode,
                sourceURL: sourceURL,
                sourceTitle: sourceURL?.host(),
                contextKind: sourceURL == nil ? nil : .url,
                contextPreview: sourceURL?.absoluteString,
                contentType: sourceURL == nil ? nil : "text/html",
                byteSize: nil,
                attachmentId: nil,
                attachmentFilename: nil,
                receivedAt: Date().anaIsoTimestamp
            )
        )
    }
}

@available(iOS 17.0, *)
struct DictateAnaCommandIntent: AppIntent {
    static var title: LocalizedStringResource = "Dictate to Ana"
    static var description = IntentDescription("Open Ana with a voice-originated command draft for review before submission.")
    static var openAppWhenRun = true

    @Parameter(title: "Command")
    var command: String

    init() {
        self.command = ""
    }

    init(command: String) {
        self.command = command
    }

    func perform() async throws -> some IntentResult {
        let trimmedCommand = command.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmedCommand.isEmpty == false else { return .result() }
        try AnaNativeCaptureInbox().save(
            AnaNativeCapturePayload(
                commandText: trimmedCommand,
                inputMode: .voice,
                sourceURL: nil,
                sourceTitle: nil,
                contextKind: nil,
                contextPreview: nil,
                contentType: nil,
                byteSize: nil,
                attachmentId: nil,
                attachmentFilename: nil,
                receivedAt: Date().anaIsoTimestamp
            )
        )
        return .result()
    }
}

@available(iOS 17.0, *)
struct AnaAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: CaptureAnaCommandIntent(),
            phrases: [
                "Capture in \(.applicationName)",
                "Send to \(.applicationName)"
            ],
            shortTitle: "Capture",
            systemImageName: "tray.and.arrow.down"
        )
        AppShortcut(
            intent: DictateAnaCommandIntent(),
            phrases: [
                "Dictate to \(.applicationName)",
                "Tell \(.applicationName)"
            ],
            shortTitle: "Dictate",
            systemImageName: "waveform"
        )
    }
}
