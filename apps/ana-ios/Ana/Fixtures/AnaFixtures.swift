import Foundation

enum AnaFixtures {
    static let snapshot = AnaAppSnapshot(
        command: AnaCommand(
            id: "command-1",
            deviceId: "device-iphone",
            text: "Prepare the Ana gateway contract and wait for approval before publishing.",
            inputMode: .text,
            route: .aurelian,
            contextIds: ["context-1", "context-2"],
            idempotencyKey: "fixture-command-1",
            createdAt: "2026-06-29T00:00:01.000Z"
        ),
        contexts: [
            AnaContextItem(
                id: "context-1",
                deviceId: "device-iphone",
                kind: .url,
                title: "Ana app contract",
                preview: "Command, context, source state, synthesis, task ledger, approval, result.",
                sourceUrl: "https://example.test/ana-contract",
                contentType: "text/html",
                byteSize: nil,
                status: .retrieved,
                localOnly: false,
                createdAt: "2026-06-29T00:00:02.000Z",
                updatedAt: "2026-06-29T00:00:04.000Z",
                failureReason: nil
            ),
            AnaContextItem(
                id: "context-2",
                deviceId: "device-iphone",
                kind: .text,
                title: "Chief note",
                preview: "Ana should feel like a calm command-and-approval instrument, not a chat app.",
                sourceUrl: nil,
                contentType: "text/plain",
                byteSize: nil,
                status: .read,
                localOnly: true,
                createdAt: "2026-06-29T00:00:03.000Z",
                updatedAt: "2026-06-29T00:00:05.000Z",
                failureReason: nil
            )
        ],
        synthesis: AnaSynthesis(
            id: "synthesis-1",
            commandId: "command-1",
            route: .aurelian,
            summary: "Ana has enough admitted source context to prepare a ledgered task. Publishing remains gated by approval.",
            claims: [
                AnaSynthesisClaim(
                    id: "claim-1",
                    status: .fact,
                    text: "The contract loop is command to context to source state to synthesis to task ledger to approval to result.",
                    sourceIds: ["context-1"]
                ),
                AnaSynthesisClaim(
                    id: "claim-2",
                    status: .inference,
                    text: "The iPhone client should stay thin: capture, present, approve, and sync.",
                    sourceIds: ["context-1", "context-2"]
                )
            ],
            missingSourceIds: [],
            createdAt: "2026-06-29T00:00:06.000Z"
        ),
        tasks: [
            AnaTask(
                id: "task-1",
                commandId: "command-1",
                synthesisId: "synthesis-1",
                title: "Publish Ana synthesis to workspace",
                route: .aurelian,
                state: .needsApproval,
                risk: .high,
                contextIds: ["context-1", "context-2"],
                approvalId: "approval-1",
                failureReason: nil,
                createdAt: "2026-06-29T00:00:07.000Z",
                updatedAt: "2026-06-29T00:00:07.000Z"
            )
        ],
        approvals: [
            AnaApproval(
                id: "approval-1",
                taskId: "task-1",
                actionTitle: "Write workspace artifact",
                affectedTarget: "Twin-Sparrow workspace",
                risk: .high,
                willDo: ["Write the approved synthesis into the workspace"],
                willNotDo: ["Post externally", "Modify unrelated files", "Run local tools without a separate approval"],
                decision: nil,
                decidedAt: nil,
                createdAt: "2026-06-29T00:00:08.000Z"
            )
        ],
        events: [
            AnaLedgerEvent(
                id: "event-1",
                type: .contextAttached,
                deviceId: "device-iphone",
                commandId: nil,
                taskId: nil,
                contextId: "context-1",
                approvalId: nil,
                createdAt: "2026-06-29T00:00:02.000Z"
            ),
            AnaLedgerEvent(
                id: "event-2",
                type: .commandCreated,
                deviceId: "device-iphone",
                commandId: "command-1",
                taskId: nil,
                contextId: nil,
                approvalId: nil,
                createdAt: "2026-06-29T00:00:03.000Z"
            ),
            AnaLedgerEvent(
                id: "event-3",
                type: .sourceRead,
                deviceId: "device-iphone",
                commandId: nil,
                taskId: nil,
                contextId: "context-1",
                approvalId: nil,
                createdAt: "2026-06-29T00:00:04.000Z"
            ),
            AnaLedgerEvent(
                id: "event-4",
                type: .synthesisCreated,
                deviceId: "device-iphone",
                commandId: "command-1",
                taskId: nil,
                contextId: nil,
                approvalId: nil,
                createdAt: "2026-06-29T00:00:06.000Z"
            ),
            AnaLedgerEvent(
                id: "event-5",
                type: .approvalRequested,
                deviceId: "device-iphone",
                commandId: "command-1",
                taskId: "task-1",
                contextId: nil,
                approvalId: "approval-1",
                createdAt: "2026-06-29T00:00:08.000Z"
            )
        ],
        notifications: [
            AnaNotificationIntent(
                id: "notification-1",
                kind: .approvalRequested,
                deviceId: "device-iphone",
                eventId: "event-5",
                title: "Approval requested",
                body: "Ana needs your approval before continuing.",
                openTarget: .approval,
                commandId: "command-1",
                taskId: "task-1",
                contextId: nil,
                approvalId: "approval-1",
                executesAction: false,
                createdAt: "2026-06-29T00:00:08.000Z",
                deliveredAt: nil,
                readAt: nil
            )
        ]
    )
}
