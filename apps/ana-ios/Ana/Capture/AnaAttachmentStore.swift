import Foundation

struct AnaStoredAttachment: Equatable {
    let id: String
    let fileURL: URL
    let filename: String
    let byteSize: Int?
}

struct AnaAttachmentStore {
    static let appGroupIdentifier = "group.com.twin-sparrow.ana"

    private let fileManager: FileManager

    init(fileManager: FileManager = .default) {
        self.fileManager = fileManager
    }

    func attachmentURL(id: String, filename: String?) -> URL? {
        guard let root = rootURL() else { return nil }
        if let filename {
            let candidate = root.appendingPathComponent(filename, isDirectory: false)
            if fileManager.fileExists(atPath: candidate.path) {
                return candidate
            }
        }
        guard let files = try? fileManager.contentsOfDirectory(at: root, includingPropertiesForKeys: nil) else { return nil }
        return files.first { $0.lastPathComponent.hasPrefix("\(id)-") }
    }

    func storedAttachment(id: String, filename: String?) -> AnaStoredAttachment? {
        guard let fileURL = attachmentURL(id: id, filename: filename) else { return nil }
        let byteSize = try? fileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize
        return AnaStoredAttachment(
            id: id,
            fileURL: fileURL,
            filename: fileURL.lastPathComponent,
            byteSize: byteSize
        )
    }

    private func rootURL() -> URL? {
        guard let containerURL = fileManager.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupIdentifier) else {
            return nil
        }
        let root = containerURL.appendingPathComponent("Attachments", isDirectory: true)
        do {
            try fileManager.createDirectory(at: root, withIntermediateDirectories: true)
            return root
        } catch {
            return nil
        }
    }
}
