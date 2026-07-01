import SwiftUI

struct LedgerView: View {
    let events: [AnaLedgerEvent]
    let notifications: [AnaNotificationIntent]
    let task: AnaTask?
    let approval: AnaApproval?
    let openApproval: () -> Void
    let openNotification: (AnaNotificationIntent) -> Void

    var body: some View {
        AnaCard(title: "Ledger", eyebrow: "Trace") {
            VStack(alignment: .leading, spacing: 14) {
                if let task {
                    TaskSummaryView(task: task, approval: approval, openApproval: openApproval)
                }

                if notifications.isEmpty == false {
                    NotificationQueueView(notifications: notifications, openNotification: openNotification)
                }

                VStack(spacing: 0) {
                    ForEach(events) { event in
                        EventRowView(event: event)
                        if event.id != events.last?.id {
                            Rectangle()
                                .fill(AnaTheme.hairline)
                                .frame(height: 1)
                                .padding(.leading, 92)
                        }
                    }
                }
                .background(AnaTheme.paper)
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            }
        }
    }
}

private struct TaskSummaryView: View {
    let task: AnaTask
    let approval: AnaApproval?
    let openApproval: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(task.title)
                        .font(.headline)
                        .foregroundStyle(AnaTheme.ink)
                    Text("Risk: \(task.risk.displayTitle)")
                        .font(.caption)
                        .foregroundStyle(AnaTheme.inkMuted)
                }
                Spacer(minLength: 12)
                AnaStatusLabel(text: task.state.displayTitle, tone: task.state == .needsApproval ? .warning : .neutral)
            }

            if approval != nil {
                Button(action: openApproval) {
                    Text("Review approval")
                        .font(.callout.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .foregroundStyle(AnaTheme.paperRaised)
                        .background(AnaTheme.ink)
                        .clipShape(RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous))
                }
                .buttonStyle(.plain)
                .accessibilityHint("Opens the approval sheet for the pending task")
            }
        }
        .padding(16)
        .background(AnaTheme.paper)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

private struct NotificationQueueView: View {
    let notifications: [AnaNotificationIntent]
    let openNotification: (AnaNotificationIntent) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Wake queue".uppercased())
                .font(.caption2.weight(.semibold))
                .tracking(1.6)
                .foregroundStyle(AnaTheme.brass)

            VStack(spacing: 8) {
                ForEach(notifications) { notification in
                    Button {
                        openNotification(notification)
                    } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(notification.title)
                                    .font(.callout.weight(.semibold))
                                    .foregroundStyle(AnaTheme.ink)
                                Text(notification.body)
                                    .font(.caption)
                                    .foregroundStyle(AnaTheme.inkMuted)
                            }
                            Spacer(minLength: 8)
                            AnaStatusLabel(text: notification.kind.displayTitle, tone: .approval)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .background(AnaTheme.paper)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("Opens the related Ana surface. It does not execute the action.")
                    .disabled(notification.executesAction)
                }
            }
        }
    }
}

private struct EventRowView: View {
    let event: AnaLedgerEvent

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text(event.createdAt.suffix(13).prefix(8))
                .font(.caption.monospacedDigit())
                .foregroundStyle(AnaTheme.inkMuted)
                .frame(width: 78, alignment: .leading)
            Text(event.type.displayTitle)
                .font(.callout)
                .foregroundStyle(AnaTheme.ink)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 13)
        .accessibilityElement(children: .combine)
    }
}
