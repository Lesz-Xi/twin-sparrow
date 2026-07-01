import SwiftUI

struct ContextRailView: View {
    let contexts: [AnaContextItem]

    var body: some View {
        AnaCard(title: "Context", eyebrow: "Sources") {
            VStack(spacing: 12) {
                ForEach(contexts) { context in
                    ContextCardView(context: context)
                }
            }
        }
    }
}

private struct ContextCardView: View {
    let context: AnaContextItem

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(context.title)
                        .font(.headline)
                        .foregroundStyle(AnaTheme.ink)
                    Text(context.kind.displayTitle)
                        .font(.caption)
                        .foregroundStyle(AnaTheme.inkMuted)
                }
                Spacer(minLength: 12)
                AnaStatusLabel(text: context.status.displayTitle, tone: context.status == .failed ? .warning : .grounded)
            }

            Text(context.preview)
                .font(.callout)
                .foregroundStyle(AnaTheme.inkMuted)
                .lineLimit(3)

            if let sourceUrl = context.sourceUrl {
                Text(sourceUrl)
                    .font(.caption.monospaced())
                    .foregroundStyle(AnaTheme.brass)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .accessibilityLabel("Source URL, \(sourceUrl)")
            }
        }
        .padding(16)
        .background(AnaTheme.paper)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}
