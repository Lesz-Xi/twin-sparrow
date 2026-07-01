import SwiftUI

struct AppShellView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var viewModel: AppShellViewModel

    @MainActor
    init() {
        _viewModel = StateObject(wrappedValue: AppShellViewModel())
    }

    @MainActor
    init(viewModel: AppShellViewModel) {
        _viewModel = StateObject(wrappedValue: viewModel)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    AppHeaderView(syncState: viewModel.syncState)
                    CommandCaptureView(
                        text: $viewModel.commandText,
                        route: viewModel.snapshot.command.route,
                        syncState: viewModel.syncState,
                        submit: {
                            Task { await viewModel.submitCurrentCommandFlow() }
                        }
                    )
                    ContextRailView(contexts: viewModel.snapshot.contexts)
                    SynthesisPreviewView(synthesis: viewModel.snapshot.synthesis)
                    LedgerView(
                        events: viewModel.snapshot.events,
                        notifications: viewModel.snapshot.notifications,
                        task: viewModel.snapshot.tasks.first,
                        approval: viewModel.pendingApproval,
                        openApproval: viewModel.showPendingApproval,
                        openNotification: viewModel.openNotification
                    )
                }
                .padding(AnaTheme.pagePadding)
            }
            .background(AnaTheme.paper.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .task { await viewModel.launchOffline() }
            .onOpenURL { url in
                viewModel.receiveNativeCaptureURL(url)
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active {
                    viewModel.consumePendingNativeCapture()
                }
            }
            .sheet(item: $viewModel.selectedApproval) { approval in
                ApprovalSheetView(
                    approval: approval,
                    decide: { decision in
                        Task { await viewModel.applyDecision(decision) }
                    }
                )
                .presentationDetents([.medium, .large])
            }
        }
    }
}

private struct AppHeaderView: View {
    let syncState: AnaSyncState

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .center) {
                AnaMarkView()
                Spacer()
                AnaStatusLabel(text: syncState.displayTitle, tone: .neutral)
            }

            VStack(alignment: .leading, spacing: 8) {
                Text("Command. Source. Ledger. Approval.")
                    .font(.system(.largeTitle, design: .serif, weight: .semibold))
                    .foregroundStyle(AnaTheme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(syncState.message)
                    .font(.callout)
                    .foregroundStyle(AnaTheme.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.top, 6)
        .accessibilityElement(children: .combine)
    }
}

struct AnaMarkView: View {
    var body: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(AnaTheme.ink)
                .frame(width: 42, height: 42)
                .overlay(
                    Text("安")
                        .font(.system(size: 21, weight: .semibold, design: .serif))
                        .foregroundStyle(AnaTheme.paper)
                )
            VStack(alignment: .leading, spacing: 1) {
                Text("Ana")
                    .font(.system(.title3, design: .serif, weight: .semibold))
                    .foregroundStyle(AnaTheme.ink)
                Text("Aurelian mobile edge")
                    .font(.caption)
                    .foregroundStyle(AnaTheme.inkMuted)
            }
        }
        .accessibilityLabel("Ana, Aurelian mobile edge")
    }
}

#Preview {
    AppShellView()
}
