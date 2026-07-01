import Foundation

public typealias AnaId = String
public typealias AnaIsoTimestamp = String

enum AnaCompanionRoute: String, Codable, CaseIterable, Identifiable {
    case auto
    case solaris
    case atoman
    case aurelian

    var id: String { rawValue }

    var displayTitle: String {
        switch self {
        case .auto: "Auto"
        case .solaris: "Solaris"
        case .atoman: "Atoman"
        case .aurelian: "Aurelian"
        }
    }
}

enum AnaInputMode: String, Codable {
    case voice
    case text
    case shortcut
    case shareExtension = "share_extension"
}

enum AnaContextKind: String, Codable {
    case image
    case text
    case url
    case pdf
    case document
    case audio
    case screenshot
    case workspaceFile = "workspace_file"

    var displayTitle: String {
        switch self {
        case .image: "Image"
        case .text: "Text"
        case .url: "URL"
        case .pdf: "PDF"
        case .document: "Document"
        case .audio: "Audio"
        case .screenshot: "Screenshot"
        case .workspaceFile: "Workspace file"
        }
    }
}

enum AnaSourceStatus: String, Codable {
    case metadataOnly = "metadata_only"
    case attached
    case retrieved
    case read
    case unverified
    case failed

    var displayTitle: String {
        switch self {
        case .metadataOnly: "Metadata only"
        case .attached: "Attached"
        case .retrieved: "Retrieved"
        case .read: "Read"
        case .unverified: "Unverified"
        case .failed: "Failed"
        }
    }
}

enum AnaClaimStatus: String, Codable {
    case fact
    case inference
    case imagination
    case uncertain

    var displayTitle: String {
        switch self {
        case .fact: "Fact"
        case .inference: "Inference"
        case .imagination: "Imagination"
        case .uncertain: "Uncertain"
        }
    }
}

enum AnaTaskState: String, Codable {
    case captured
    case clarifying
    case queued
    case running
    case needsApproval = "needs_approval"
    case blocked
    case complete
    case failed

    var displayTitle: String {
        switch self {
        case .captured: "Captured"
        case .clarifying: "Clarifying"
        case .queued: "Queued"
        case .running: "Running"
        case .needsApproval: "Needs approval"
        case .blocked: "Blocked"
        case .complete: "Complete"
        case .failed: "Failed"
        }
    }
}

enum AnaRiskLevel: String, Codable {
    case low
    case medium
    case high

    var displayTitle: String { rawValue.capitalized }
}

enum AnaApprovalDecision: String, Codable {
    case approved
    case denied
    case revise

    var displayTitle: String {
        switch self {
        case .approved: "Approve"
        case .denied: "Deny"
        case .revise: "Revise"
        }
    }
}

enum AnaNotificationKind: String, Codable {
    case approvalRequested = "approval_requested"
    case taskCompleted = "task_completed"
    case taskFailed = "task_failed"
    case clarificationRequired = "clarification_required"
    case sourceReadFailed = "source_read_failed"

    var displayTitle: String {
        switch self {
        case .approvalRequested: "Approval requested"
        case .taskCompleted: "Task complete"
        case .taskFailed: "Task failed"
        case .clarificationRequired: "Clarification required"
        case .sourceReadFailed: "Source read failed"
        }
    }
}

enum AnaNotificationOpenTarget: String, Codable {
    case approval
    case task
    case context
    case ledger
}

struct AnaDevice: Identifiable, Codable, Equatable {
    let id: AnaId
    let name: String
    let platform: String
    let pushToken: String?
    let registeredAt: AnaIsoTimestamp
    let revokedAt: AnaIsoTimestamp?
}

struct RegisterAnaDeviceRequest: Encodable, Equatable {
    let name: String
    let platform: String
    let pushToken: String?
    let idempotencyKey: String
}

struct RegisterAnaDeviceResponse: Decodable, Equatable {
    let device: AnaDevice
    let deviceToken: String
}

struct RevokeAnaDeviceRequest: Encodable, Equatable {
    let reason: String?
    let idempotencyKey: String
}

struct RevokeAnaDeviceResponse: Decodable, Equatable {
    let device: AnaDevice
}

struct AnaCommand: Identifiable, Codable, Equatable {
    let id: AnaId
    let deviceId: AnaId
    let text: String
    let inputMode: AnaInputMode
    let route: AnaCompanionRoute
    let contextIds: [AnaId]
    let idempotencyKey: String
    let createdAt: AnaIsoTimestamp
}

struct AnaContextItem: Identifiable, Codable, Equatable {
    let id: AnaId
    let deviceId: AnaId
    let kind: AnaContextKind
    let title: String
    let preview: String
    let sourceUrl: String?
    let contentType: String?
    let byteSize: Int?
    let status: AnaSourceStatus
    let localOnly: Bool
    let createdAt: AnaIsoTimestamp
    let updatedAt: AnaIsoTimestamp
    let failureReason: String?
}

struct AnaSynthesisClaim: Identifiable, Codable, Equatable {
    let id: AnaId
    let status: AnaClaimStatus
    let text: String
    let sourceIds: [AnaId]
}

struct AnaSynthesis: Identifiable, Codable, Equatable {
    let id: AnaId
    let commandId: AnaId
    let route: AnaCompanionRoute
    let summary: String
    let claims: [AnaSynthesisClaim]
    let missingSourceIds: [AnaId]
    let createdAt: AnaIsoTimestamp
}

struct AnaTask: Identifiable, Codable, Equatable {
    let id: AnaId
    let commandId: AnaId
    let synthesisId: AnaId?
    let title: String
    let route: AnaCompanionRoute
    let state: AnaTaskState
    let risk: AnaRiskLevel
    let contextIds: [AnaId]
    let approvalId: AnaId?
    let failureReason: String?
    let createdAt: AnaIsoTimestamp
    let updatedAt: AnaIsoTimestamp
}

struct AnaApproval: Identifiable, Codable, Equatable {
    let id: AnaId
    let taskId: AnaId
    let actionTitle: String
    let affectedTarget: String
    let risk: AnaRiskLevel
    let willDo: [String]
    let willNotDo: [String]
    var decision: AnaApprovalDecision?
    var decidedAt: AnaIsoTimestamp?
    let createdAt: AnaIsoTimestamp
}

enum AnaLedgerEventType: String, Codable {
    case commandCreated = "command.created"
    case contextAttached = "context.attached"
    case sourceRead = "source.read"
    case synthesisCreated = "synthesis.created"
    case taskCreated = "task.created"
    case taskUpdated = "task.updated"
    case approvalRequested = "approval.requested"
    case approvalDecided = "approval.decided"
    case taskCompleted = "task.completed"
    case taskFailed = "task.failed"

    var displayTitle: String {
        switch self {
        case .commandCreated: "Command created"
        case .contextAttached: "Context attached"
        case .sourceRead: "Source read"
        case .synthesisCreated: "Synthesis created"
        case .taskCreated: "Task created"
        case .taskUpdated: "Task updated"
        case .approvalRequested: "Approval requested"
        case .approvalDecided: "Approval decided"
        case .taskCompleted: "Task completed"
        case .taskFailed: "Task failed"
        }
    }
}

struct AnaLedgerEvent: Identifiable, Codable, Equatable {
    let id: AnaId
    let type: AnaLedgerEventType
    let deviceId: AnaId
    let commandId: AnaId?
    let taskId: AnaId?
    let contextId: AnaId?
    let approvalId: AnaId?
    let createdAt: AnaIsoTimestamp
}

struct AnaAppSnapshot: Codable, Equatable {
    let command: AnaCommand
    let contexts: [AnaContextItem]
    let synthesis: AnaSynthesis
    let tasks: [AnaTask]
    let approvals: [AnaApproval]
    let events: [AnaLedgerEvent]
    let notifications: [AnaNotificationIntent]
}

struct AnaNotificationIntent: Identifiable, Codable, Equatable {
    let id: AnaId
    let kind: AnaNotificationKind
    let deviceId: AnaId
    let eventId: AnaId
    let title: String
    let body: String
    let openTarget: AnaNotificationOpenTarget
    let commandId: AnaId?
    let taskId: AnaId?
    let contextId: AnaId?
    let approvalId: AnaId?
    let executesAction: Bool
    let createdAt: AnaIsoTimestamp
    let deliveredAt: AnaIsoTimestamp?
    let readAt: AnaIsoTimestamp?
}

struct AnaSourceRead: Codable, Equatable {
    let contextId: AnaId
    let status: AnaSourceStatus
    let extractedText: String?
    let sourceTitle: String?
    let sourceAuthor: String?
    let sourcePublishedAt: AnaIsoTimestamp?
    let failureReason: String?
    let readAt: AnaIsoTimestamp
}

enum AnaRequestedActionKind: String, Codable {
    case synthesizeOnly = "synthesize_only"
    case writeWorkspaceArtifact = "write_workspace_artifact"
    case modifyFile = "modify_file"
    case runLocalTool = "run_local_tool"
    case postExternal = "post_external"
    case sendMessage = "send_message"
    case deleteOrOverwrite = "delete_or_overwrite"
    case purchaseOrPayment = "purchase_or_payment"
}

struct AnaRequestedAction: Codable, Equatable {
    let kind: AnaRequestedActionKind
    let title: String
    let affectedTarget: String
    let risk: AnaRiskLevel
    let willDo: [String]
    let willNotDo: [String]
}

struct CreateAnaCommandRequest: Encodable, Equatable {
    let text: String
    let inputMode: AnaInputMode
    let route: AnaCompanionRoute
    let contextIds: [AnaId]
    let idempotencyKey: String
}

struct CreateAnaCommandResponse: Decodable, Equatable {
    let command: AnaCommand
    let events: [AnaLedgerEvent]
}

struct CreateAnaContextRequest: Encodable, Equatable {
    let kind: AnaContextKind
    let title: String
    let preview: String
    let sourceUrl: String?
    let contentType: String?
    let localOnly: Bool?
    let idempotencyKey: String
}

struct CreateAnaContextResponse: Decodable, Equatable {
    let context: AnaContextItem
    let events: [AnaLedgerEvent]
}

struct ReadAnaSourceRequest: Encodable, Equatable {
    let idempotencyKey: String
}

struct ReadAnaSourceResponse: Decodable, Equatable {
    let context: AnaContextItem
    let read: AnaSourceRead
    let events: [AnaLedgerEvent]
}

struct CreateAnaSynthesisRequest: Encodable, Equatable {
    let commandId: AnaId
    let route: AnaCompanionRoute?
    let idempotencyKey: String
}

struct CreateAnaSynthesisResponse: Decodable, Equatable {
    let synthesis: AnaSynthesis
    let events: [AnaLedgerEvent]
}

struct CreateAnaTaskRequest: Encodable, Equatable {
    let commandId: AnaId
    let synthesisId: AnaId?
    let title: String
    let route: AnaCompanionRoute
    let contextIds: [AnaId]
    let requestedAction: AnaRequestedAction?
    let idempotencyKey: String
}

struct CreateAnaTaskResponse: Decodable, Equatable {
    let task: AnaTask
    let approval: AnaApproval?
    let events: [AnaLedgerEvent]
}

struct DecideAnaApprovalRequest: Encodable, Equatable {
    let decision: AnaApprovalDecision
    let note: String?
    let idempotencyKey: String
}

struct DecideAnaApprovalResponse: Decodable, Equatable {
    let approval: AnaApproval
    let task: AnaTask
    let events: [AnaLedgerEvent]
}

struct ExecuteAnaTaskRequest: Encodable, Equatable {
    let idempotencyKey: String
}

struct ExecuteAnaTaskResponse: Decodable, Equatable {
    let task: AnaTask
    let events: [AnaLedgerEvent]
}

struct AnaErrorResponse: Decodable, Equatable {
    let error: AnaErrorBody
}

struct AnaErrorBody: Decodable, Equatable {
    let code: String
    let message: String
}
