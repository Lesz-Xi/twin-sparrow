import Foundation

actor AnaLocalCache {
    private var snapshot: AnaAppSnapshot?

    func loadSnapshot() -> AnaAppSnapshot {
        snapshot ?? AnaFixtures.snapshot
    }

    func saveSnapshot(_ snapshot: AnaAppSnapshot) {
        self.snapshot = snapshot
    }
}
