import SwiftUI

struct SynthesisPreviewView: View {
    let synthesis: AnaSynthesis

    var body: some View {
        AnaCard(title: "Synthesis", eyebrow: "Grounding") {
            VStack(alignment: .leading, spacing: 15) {
                Text(synthesis.summary)
                    .font(.system(.body, design: .serif))
                    .foregroundStyle(AnaTheme.ink)
                    .fixedSize(horizontal: false, vertical: true)

                VStack(spacing: 10) {
                    ForEach(synthesis.claims) { claim in
                        ClaimRowView(claim: claim)
                    }
                }
            }
        }
    }
}

private struct ClaimRowView: View {
    let claim: AnaSynthesisClaim

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            AnaStatusLabel(text: claim.status.displayTitle, tone: tone)
            Text(claim.text)
                .font(.callout)
                .foregroundStyle(AnaTheme.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(AnaTheme.paper)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private var tone: AnaStatusLabel.Tone {
        switch claim.status {
        case .fact: .grounded
        case .inference: .approval
        case .imagination: .neutral
        case .uncertain: .warning
        }
    }
}
