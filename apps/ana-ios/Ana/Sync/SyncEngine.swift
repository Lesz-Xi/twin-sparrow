import Foundation

enum AnaSyncState: Equatable {
    case offline(String)
    case ready
    case syncing
    case failed(String)

    var displayTitle: String {
        switch self {
        case .offline: "Offline shell"
        case .ready: "Ready"
        case .syncing: "Syncing"
        case .failed: "Sync failed"
        }
    }

    var message: String {
        switch self {
        case .offline(let message): message
        case .ready: "Gateway connection is ready."
        case .syncing: "Synchronizing with Aurelian Gateway."
        case .failed(let message): message
        }
    }
}

struct AnaSyncEngine {
    let apiClient: AnaAPIClient
    let cache: AnaLocalCache

    func launchSnapshot() async -> (AnaAppSnapshot, AnaSyncState) {
        let cached = await cache.loadSnapshot()
        do {
            let events = try await apiClient.listEvents()
            let notifications = try await apiClient.listNotifications()
            let refreshed = AnaAppSnapshot(
                command: cached.command,
                contexts: cached.contexts,
                synthesis: cached.synthesis,
                tasks: cached.tasks,
                approvals: cached.approvals,
                events: events.isEmpty ? cached.events : events,
                notifications: notifications.isEmpty ? cached.notifications : notifications
            )
            await cache.saveSnapshot(refreshed)
            return (refreshed, .ready)
        } catch {
            return (cached, .offline(error.localizedDescription))
        }
    }
}
