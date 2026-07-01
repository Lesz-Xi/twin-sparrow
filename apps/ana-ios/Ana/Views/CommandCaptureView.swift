import SwiftUI

struct CommandCaptureView: View {
    @Binding var text: String
    let route: AnaCompanionRoute
    let syncState: AnaSyncState
    let submit: () -> Void

    var body: some View {
        AnaCard(title: "Command", eyebrow: "Capture") {
            VStack(alignment: .leading, spacing: 14) {
                TextEditor(text: $text)
                    .font(.system(.body, design: .serif))
                    .foregroundStyle(AnaTheme.ink)
                    .scrollContentBackground(.hidden)
                    .frame(minHeight: 118)
                    .padding(14)
                    .background(AnaTheme.paper)
                    .clipShape(RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous)
                            .stroke(AnaTheme.hairline, lineWidth: 1)
                    )
                    .accessibilityLabel("Command text")

                HStack(spacing: 10) {
                    AnaStatusLabel(text: route.displayTitle, tone: .approval)
                    AnaStatusLabel(text: syncState.displayTitle, tone: statusTone)
                }

                Button(action: submit) {
                    Text(submitTitle)
                        .font(.callout.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .foregroundStyle(AnaTheme.paperRaised)
                        .background(canSubmit ? AnaTheme.ink : AnaTheme.inkMuted)
                        .clipShape(RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(!canSubmit)
                .accessibilityHint("Sends command, context, synthesis, task, and approval requests to the Ana Gateway")
            }
        }
    }

    private var canSubmit: Bool {
        if case .syncing = syncState { return false }
        return text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false
    }

    private var submitTitle: String {
        if case .syncing = syncState { return "Sending to gateway" }
        return "Send command flow"
    }

    private var statusTone: AnaStatusLabel.Tone {
        switch syncState {
        case .ready: .grounded
        case .syncing: .approval
        case .offline: .neutral
        case .failed: .warning
        }
    }
}
