import SwiftUI

enum AnaTheme {
    static let paper = Color(hex: 0xF4F0E7)
    static let paperRaised = Color(hex: 0xFBF8EF)
    static let ink = Color(hex: 0x201D19)
    static let inkMuted = Color(hex: 0x756E63)
    static let hairline = Color(hex: 0xD8CFC0)
    static let brass = Color(hex: 0xA87A3D)
    static let moss = Color(hex: 0x60715B)
    static let persimmon = Color(hex: 0xA95536)

    static let cardRadius: CGFloat = 28
    static let controlRadius: CGFloat = 18
    static let pagePadding: CGFloat = 20
}

extension Color {
    init(hex: UInt32) {
        let red = Double((hex >> 16) & 0xFF) / 255.0
        let green = Double((hex >> 8) & 0xFF) / 255.0
        let blue = Double(hex & 0xFF) / 255.0
        self.init(red: red, green: green, blue: blue)
    }
}

struct AnaCard<Content: View>: View {
    let title: String
    let eyebrow: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 5) {
                Text(eyebrow.uppercased())
                    .font(.caption2.weight(.semibold))
                    .tracking(1.8)
                    .foregroundStyle(AnaTheme.brass)
                Text(title)
                    .font(.system(.title3, design: .serif, weight: .semibold))
                    .foregroundStyle(AnaTheme.ink)
            }

            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(AnaTheme.paperRaised)
        .clipShape(RoundedRectangle(cornerRadius: AnaTheme.cardRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: AnaTheme.cardRadius, style: .continuous)
                .stroke(AnaTheme.hairline, lineWidth: 1)
        )
    }
}

struct AnaStatusLabel: View {
    let text: String
    let tone: Tone

    enum Tone {
        case neutral
        case grounded
        case warning
        case approval

        var foreground: Color {
            switch self {
            case .neutral: AnaTheme.inkMuted
            case .grounded: AnaTheme.moss
            case .warning: AnaTheme.persimmon
            case .approval: AnaTheme.brass
            }
        }
    }

    var body: some View {
        Text(text.uppercased())
            .font(.caption2.weight(.semibold))
            .tracking(1.3)
            .foregroundStyle(tone.foreground)
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(tone.foreground.opacity(0.09))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
