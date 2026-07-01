import SwiftUI

struct ApprovalSheetView: View {
    let approval: AnaApproval
    let decide: (AnaApprovalDecision) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            Capsule()
                .fill(AnaTheme.hairline)
                .frame(width: 44, height: 5)
                .frame(maxWidth: .infinity)
                .padding(.top, 8)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 8) {
                AnaStatusLabel(text: approval.risk.displayTitle, tone: .warning)
                Text(approval.actionTitle)
                    .font(.system(.title2, design: .serif, weight: .semibold))
                    .foregroundStyle(AnaTheme.ink)
                Text(approval.affectedTarget)
                    .font(.callout)
                    .foregroundStyle(AnaTheme.inkMuted)
            }

            ApprovalBoundaryView(title: "Will do", items: approval.willDo)
            ApprovalBoundaryView(title: "Will not do", items: approval.willNotDo)

            Spacer(minLength: 0)

            VStack(spacing: 10) {
                Button("Approve") { decide(.approved) }
                    .buttonStyle(PrimaryApprovalButtonStyle())
                HStack(spacing: 10) {
                    Button("Revise") { decide(.revise) }
                        .buttonStyle(SecondaryApprovalButtonStyle())
                    Button("Deny") { decide(.denied) }
                        .buttonStyle(SecondaryApprovalButtonStyle())
                }
            }
        }
        .padding(22)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(AnaTheme.paper.ignoresSafeArea())
    }
}

private struct ApprovalBoundaryView: View {
    let title: String
    let items: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title.uppercased())
                .font(.caption2.weight(.semibold))
                .tracking(1.6)
                .foregroundStyle(AnaTheme.brass)
            VStack(alignment: .leading, spacing: 8) {
                ForEach(items, id: \.self) { item in
                    Text(item)
                        .font(.callout)
                        .foregroundStyle(AnaTheme.inkMuted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(AnaTheme.paperRaised)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
    }
}

private struct PrimaryApprovalButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.callout.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .foregroundStyle(AnaTheme.paperRaised)
            .background(AnaTheme.ink.opacity(configuration.isPressed ? 0.82 : 1.0))
            .clipShape(RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous))
    }
}

private struct SecondaryApprovalButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.callout.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .foregroundStyle(AnaTheme.ink)
            .background(AnaTheme.paperRaised.opacity(configuration.isPressed ? 0.7 : 1.0))
            .clipShape(RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: AnaTheme.controlRadius, style: .continuous)
                    .stroke(AnaTheme.hairline, lineWidth: 1)
            )
    }
}
