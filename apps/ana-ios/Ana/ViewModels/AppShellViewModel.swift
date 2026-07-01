import Foundation

@MainActor
final class AppShellViewModel: ObservableObject {
    @Published private(set) var snapshot: AnaAppSnapshot
    @Published private(set) var syncState: AnaSyncState
    @Published var commandText: String
    @Published var selectedApproval: AnaApproval?

    private let apiClient: AnaAPIClient
    private let syncEngine: AnaSyncEngine
    private let captureInbox: AnaNativeCaptureInbox

    init(
        snapshot: AnaAppSnapshot = AnaFixtures.snapshot,
        apiClient: AnaAPIClient = AnaAPIClient(baseURL: URL(string: "https://ana.local")!),
        cache: AnaLocalCache = AnaLocalCache(),
        captureInbox: AnaNativeCaptureInbox = AnaNativeCaptureInbox()
    ) {
        self.snapshot = snapshot
        self.syncState = .offline("Static contract fixture loaded.")
        self.commandText = snapshot.command.text
        self.apiClient = apiClient
        self.syncEngine = AnaSyncEngine(apiClient: apiClient, cache: cache)
        self.captureInbox = captureInbox
    }

    var pendingApproval: AnaApproval? {
        snapshot.approvals.first { $0.decision == nil }
    }

    func launchOffline() async {
        let result = await syncEngine.launchSnapshot()
        snapshot = result.0
        syncState = result.1
        commandText = result.0.command.text
        consumePendingNativeCapture()
    }

    func submitCurrentCommandFlow() async {
        syncState = .syncing
        do {
            var flowEvents: [AnaLedgerEvent] = []
            var admittedContexts: [AnaContextItem] = []

            for context in snapshot.contexts {
                let createdContext = try await apiClient.createContext(
                    CreateAnaContextRequest(
                        kind: context.kind,
                        title: context.title,
                        preview: context.preview,
                        sourceUrl: context.sourceUrl,
                        contentType: context.contentType,
                        localOnly: context.localOnly,
                        idempotencyKey: makeIdempotencyKey("context")
                    )
                )
                flowEvents.append(contentsOf: createdContext.events)

                let readContext = try await apiClient.readContext(
                    id: createdContext.context.id,
                    request: ReadAnaSourceRequest(idempotencyKey: makeIdempotencyKey("read"))
                )
                admittedContexts.append(readContext.context)
                flowEvents.append(contentsOf: readContext.events)
            }

            let command = try await apiClient.createCommand(
                CreateAnaCommandRequest(
                    text: commandText,
                    inputMode: .text,
                    route: .aurelian,
                    contextIds: admittedContexts.map(\.id),
                    idempotencyKey: makeIdempotencyKey("command")
                )
            )
            flowEvents.append(contentsOf: command.events)

            let synthesis = try await apiClient.createSynthesis(
                CreateAnaSynthesisRequest(
                    commandId: command.command.id,
                    route: .aurelian,
                    idempotencyKey: makeIdempotencyKey("synthesis")
                )
            )
            flowEvents.append(contentsOf: synthesis.events)

            let task = try await apiClient.createTask(
                CreateAnaTaskRequest(
                    commandId: command.command.id,
                    synthesisId: synthesis.synthesis.id,
                    title: "Publish Ana synthesis to workspace",
                    route: .aurelian,
                    contextIds: admittedContexts.map(\.id),
                    requestedAction: AnaRequestedAction(
                        kind: .writeWorkspaceArtifact,
                        title: "Write workspace artifact",
                        affectedTarget: "Twin-Sparrow workspace",
                        risk: .high,
                        willDo: ["Write the approved synthesis into the workspace"],
                        willNotDo: ["Post externally", "Modify unrelated files", "Run local tools without a separate approval"]
                    ),
                    idempotencyKey: makeIdempotencyKey("task")
                )
            )
            flowEvents.append(contentsOf: task.events)

            let ledgerEvents = try await apiClient.listEvents()
            let notifications = try await apiClient.listNotifications()
            snapshot = AnaAppSnapshot(
                command: command.command,
                contexts: admittedContexts,
                synthesis: synthesis.synthesis,
                tasks: [task.task],
                approvals: task.approval.map { [$0] } ?? [],
                events: ledgerEvents.isEmpty ? flowEvents : ledgerEvents,
                notifications: notifications
            )
            selectedApproval = task.approval
            syncState = .ready
        } catch {
            syncState = .failed(error.localizedDescription)
        }
    }

    func showPendingApproval() {
        selectedApproval = pendingApproval
    }

    func applyDecision(_ decision: AnaApprovalDecision) async {
        guard let approval = selectedApproval else { return }
        syncState = .syncing
        do {
            let response = try await apiClient.decideApproval(
                id: approval.id,
                request: DecideAnaApprovalRequest(
                    decision: decision,
                    note: nil,
                    idempotencyKey: makeIdempotencyKey("approval")
                )
            )
            let updatedApprovals = snapshot.approvals.map { item -> AnaApproval in
                item.id == response.approval.id ? response.approval : item
            }
            var resolvedTask = response.task
            var flowEvents = response.events
            if decision == .approved {
                let execution = try await apiClient.executeTask(
                    id: response.task.id,
                    request: ExecuteAnaTaskRequest(idempotencyKey: makeIdempotencyKey("execute"))
                )
                resolvedTask = execution.task
                flowEvents.append(contentsOf: execution.events)
            }
            let updatedTasks = snapshot.tasks.map { item -> AnaTask in
                item.id == resolvedTask.id ? resolvedTask : item
            }
            let ledgerEvents = try await apiClient.listEvents()
            let notifications = try await apiClient.listNotifications()
            snapshot = AnaAppSnapshot(
                command: snapshot.command,
                contexts: snapshot.contexts,
                synthesis: snapshot.synthesis,
                tasks: updatedTasks,
                approvals: updatedApprovals,
                events: ledgerEvents.isEmpty ? snapshot.events + flowEvents : ledgerEvents,
                notifications: notifications.isEmpty ? snapshot.notifications : notifications
            )
            selectedApproval = nil
            syncState = .ready
        } catch {
            syncState = .failed(error.localizedDescription)
        }
    }

    func openNotification(_ notification: AnaNotificationIntent) {
        guard notification.executesAction == false else { return }
        switch notification.openTarget {
        case .approval:
            selectedApproval = snapshot.approvals.first { $0.id == notification.approvalId }
        case .task, .context, .ledger:
            selectedApproval = nil
        }
    }

    func receiveNativeCaptureURL(_ url: URL) {
        guard let capture = AnaNativeCaptureURLParser().parse(url) else { return }
        applyNativeCapture(capture)
    }

    func consumePendingNativeCapture() {
        guard let capture = captureInbox.consume() else { return }
        applyNativeCapture(capture)
    }

    private func applyNativeCapture(_ capture: AnaNativeCapturePayload) {
        commandText = capture.commandText
        selectedApproval = nil
        let contexts = contextsForNativeCapture(capture)
        snapshot = AnaAppSnapshot(
            command: snapshot.command,
            contexts: contexts,
            synthesis: snapshot.synthesis,
            tasks: snapshot.tasks,
            approvals: snapshot.approvals,
            events: snapshot.events,
            notifications: snapshot.notifications
        )
        syncState = .offline("Native capture loaded. Review it in Ana before submitting.")
    }

    private func contextsForNativeCapture(_ capture: AnaNativeCapturePayload) -> [AnaContextItem] {
        guard capture.sourceURL != nil || capture.contextKind != nil || capture.attachmentId != nil else { return snapshot.contexts }
        let now = Date().anaIsoTimestamp
        let sourceURLText = capture.sourceURL?.absoluteString
        let kind = capture.contextKind ?? .url
        let attachment = capture.attachmentId.flatMap {
            AnaAttachmentStore().storedAttachment(id: $0, filename: capture.attachmentFilename)
        }
        let hasAttachment = capture.attachmentId == nil || attachment != nil
        let context = AnaContextItem(
            id: "native-context-\(UUID().uuidString)",
            deviceId: "ios-local",
            kind: kind,
            title: capture.sourceTitle ?? attachment?.filename ?? capture.sourceURL?.host() ?? "Shared \(kind.displayTitle.lowercased())",
            preview: capturePreview(capture: capture, attachment: attachment, sourceURLText: sourceURLText),
            sourceUrl: sourceURLText,
            contentType: capture.contentType ?? defaultContentType(for: kind),
            byteSize: capture.byteSize ?? attachment?.byteSize,
            status: contextStatus(kind: kind, sourceURLText: sourceURLText, attachmentId: capture.attachmentId, hasAttachment: hasAttachment),
            localOnly: true,
            createdAt: now,
            updatedAt: now,
            failureReason: hasAttachment ? nil : "Shared attachment was not found in Ana local storage."
        )
        return [context] + snapshot.contexts.filter { existing in
            if let sourceURLText {
                return existing.sourceUrl != sourceURLText
            }
            return existing.title != context.title || existing.kind != context.kind
        }
    }

    private func capturePreview(capture: AnaNativeCapturePayload, attachment: AnaStoredAttachment?, sourceURLText: String?) -> String {
        if let attachment {
            return "Local attachment: \(attachment.filename)"
        }
        return capture.contextPreview ?? sourceURLText ?? capture.commandText
    }

    private func contextStatus(kind: AnaContextKind, sourceURLText: String?, attachmentId: String?, hasAttachment: Bool) -> AnaSourceStatus {
        if attachmentId != nil {
            return hasAttachment ? .attached : .failed
        }
        return kind == .text && sourceURLText == nil ? .attached : .metadataOnly
    }

    private func defaultContentType(for kind: AnaContextKind) -> String? {
        switch kind {
        case .url: "text/html"
        case .text: "text/plain"
        case .pdf: "application/pdf"
        case .image, .screenshot: "image/*"
        case .audio: "audio/*"
        case .document, .workspaceFile: "application/octet-stream"
        }
    }

    private func makeIdempotencyKey(_ prefix: String) -> String {
        "ios-\(prefix)-\(UUID().uuidString)"
    }
}
