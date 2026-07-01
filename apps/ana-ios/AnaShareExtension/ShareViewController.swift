import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private var hasStartedCapture = false
    private let attachmentStore = ShareAttachmentStore()

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard hasStartedCapture == false else { return }
        hasStartedCapture = true
        captureFirstAttachment()
    }

    private func captureFirstAttachment() {
        guard
            let item = extensionContext?.inputItems.first as? NSExtensionItem,
            let provider = item.attachments?.first
        else {
            finish()
            return
        }

        if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
            loadURL(from: provider)
        } else if provider.hasItemConformingToTypeIdentifier(UTType.text.identifier) {
            loadText(from: provider)
        } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
            loadAttachment(from: provider, type: .image, kind: "image", fallbackTitle: "Shared image")
        } else if provider.hasItemConformingToTypeIdentifier(UTType.pdf.identifier) {
            loadAttachment(from: provider, type: .pdf, kind: "pdf", fallbackTitle: "Shared PDF")
        } else if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
            loadFileURL(from: provider, kind: "document", fallbackTitle: "Shared document")
        } else {
            loadAttachment(from: provider, type: .data, kind: "document", fallbackTitle: "Shared item")
        }
    }

    private func loadURL(from provider: NSItemProvider) {
        provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { [weak self] item, _ in
            let url = (item as? URL) ?? (item as? NSURL).map { $0 as URL }
            self?.openAna(
                text: "Review this shared URL",
                sourceURL: url?.absoluteString,
                title: url?.host ?? provider.suggestedName,
                kind: "url",
                contentType: "text/html",
                attachment: nil
            )
        }
    }

    private func loadText(from provider: NSItemProvider) {
        provider.loadItem(forTypeIdentifier: UTType.text.identifier, options: nil) { [weak self] item, _ in
            let text = (item as? String) ?? (item as? NSString).map(String.init) ?? "Review this shared text"
            let attachment = self?.attachmentStore.storeText(text, suggestedName: provider.suggestedName ?? "Shared text")
            self?.openAna(
                text: text,
                sourceURL: nil,
                title: provider.suggestedName ?? "Shared text",
                kind: "text",
                contentType: "text/plain",
                attachment: attachment
            )
        }
    }

    private func loadAttachment(from provider: NSItemProvider, type: UTType, kind: String, fallbackTitle: String) {
        provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { [weak self] fileURL, _ in
            guard let self else { return }
            let attachment = fileURL.flatMap {
                self.attachmentStore.storeFile(
                    at: $0,
                    suggestedName: provider.suggestedName ?? fallbackTitle,
                    contentType: type.identifier
                )
            }
            self.openAna(
                text: "Review this shared \(kind)",
                sourceURL: nil,
                title: attachment?.filename ?? provider.suggestedName ?? fallbackTitle,
                kind: kind,
                contentType: type.identifier,
                attachment: attachment
            )
        }
    }

    private func loadFileURL(from provider: NSItemProvider, kind: String, fallbackTitle: String) {
        provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { [weak self] item, _ in
            guard let self else { return }
            let url = (item as? URL) ?? (item as? NSURL).map { $0 as URL }
            let attachment = url.flatMap {
                self.attachmentStore.storeFile(
                    at: $0,
                    suggestedName: $0.lastPathComponent.isEmpty ? (provider.suggestedName ?? fallbackTitle) : $0.lastPathComponent,
                    contentType: provider.registeredTypeIdentifiers.first
                )
            }
            self.openAna(
                text: "Review this shared \(kind)",
                sourceURL: nil,
                title: attachment?.filename ?? url?.lastPathComponent ?? provider.suggestedName ?? fallbackTitle,
                kind: kind,
                contentType: provider.registeredTypeIdentifiers.first,
                attachment: attachment
            )
        }
    }

    private func openAna(
        text: String,
        sourceURL: String?,
        title: String?,
        kind: String,
        contentType: String?,
        attachment: ShareStoredAttachment?
    ) {
        var components = URLComponents()
        components.scheme = "ana"
        components.host = "capture"
        components.queryItems = [
            URLQueryItem(name: "text", value: text),
            URLQueryItem(name: "mode", value: "share_extension"),
            URLQueryItem(name: "kind", value: kind),
            URLQueryItem(name: "title", value: title),
            URLQueryItem(name: "url", value: sourceURL),
            URLQueryItem(name: "contentType", value: contentType),
            URLQueryItem(name: "attachmentId", value: attachment?.id),
            URLQueryItem(name: "attachmentFilename", value: attachment?.filename),
            URLQueryItem(name: "byteSize", value: attachment?.byteSize.map(String.init))
        ].filter { $0.value != nil }

        guard let url = components.url else {
            finish()
            return
        }

        extensionContext?.open(url) { [weak self] _ in
            self?.finish()
        }
    }

    private func finish() {
        DispatchQueue.main.async { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: nil)
        }
    }
}

private struct ShareStoredAttachment {
    let id: String
    let filename: String
    let byteSize: Int?
}

private struct ShareAttachmentStore {
    private static let appGroupIdentifier = "group.com.twin-sparrow.ana"
    private let fileManager = FileManager.default

    func storeText(_ text: String, suggestedName: String) -> ShareStoredAttachment? {
        let id = UUID().uuidString
        let filename = sanitizedFilename(id: id, suggestedName: suggestedName, fallbackExtension: "txt")
        guard let destination = attachmentRoot()?.appendingPathComponent(filename, isDirectory: false) else { return nil }
        do {
            try text.data(using: .utf8)?.write(to: destination, options: .atomic)
            return ShareStoredAttachment(id: id, filename: filename, byteSize: byteSize(destination))
        } catch {
            return nil
        }
    }

    func storeFile(at sourceURL: URL, suggestedName: String, contentType: String?) -> ShareStoredAttachment? {
        let id = UUID().uuidString
        let fallbackExtension = contentType.flatMap { UTType($0)?.preferredFilenameExtension } ?? sourceURL.pathExtension
        let filename = sanitizedFilename(id: id, suggestedName: suggestedName, fallbackExtension: fallbackExtension)
        guard let destination = attachmentRoot()?.appendingPathComponent(filename, isDirectory: false) else { return nil }
        do {
            if fileManager.fileExists(atPath: destination.path) {
                try fileManager.removeItem(at: destination)
            }
            try fileManager.copyItem(at: sourceURL, to: destination)
            return ShareStoredAttachment(id: id, filename: filename, byteSize: byteSize(destination))
        } catch {
            return nil
        }
    }

    private func attachmentRoot() -> URL? {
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

    private func sanitizedFilename(id: String, suggestedName: String, fallbackExtension: String?) -> String {
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_ ."))
        let sanitizedBase = suggestedName
            .components(separatedBy: allowed.inverted)
            .joined(separator: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let base = sanitizedBase.isEmpty ? "attachment" : sanitizedBase
        if base.contains(".") || fallbackExtension == nil || fallbackExtension?.isEmpty == true {
            return "\(id)-\(base)"
        }
        return "\(id)-\(base).\(fallbackExtension ?? "dat")"
    }

    private func byteSize(_ url: URL) -> Int? {
        try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize
    }
}
