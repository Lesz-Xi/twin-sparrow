import Foundation

enum AnaAPIClientError: Error, LocalizedError, Equatable {
    case invalidBaseURL
    case invalidResponse
    case insecureTransport
    case missingDeviceCredential
    case gatewayStatus(Int, String)
    case decodingFailed(String)

    var errorDescription: String? {
        switch self {
        case .invalidBaseURL: "Gateway base URL is invalid."
        case .invalidResponse: "Gateway response could not be read."
        case .insecureTransport: "Ana Gateway requires HTTPS."
        case .missingDeviceCredential: "Ana device credential is missing."
        case .gatewayStatus(let status, let message): "Gateway returned \(status): \(message)"
        case .decodingFailed(let message): "Gateway response could not be decoded: \(message)"
        }
    }
}

struct AnaAPIClient {
    let baseURL: URL
    var urlSession: URLSession = .shared
    var authStore: AnaAuthStore? = KeychainAnaAuthStore()

    private let apiBase = "/v1/mobile"
    private let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.keyEncodingStrategy = .useDefaultKeys
        return encoder
    }()
    private let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .useDefaultKeys
        return decoder
    }()

    func registerDevice(_ request: RegisterAnaDeviceRequest) async throws -> RegisterAnaDeviceResponse {
        let response: RegisterAnaDeviceResponse = try await send(
            method: "POST",
            path: "\(apiBase)/devices/register",
            body: request,
            authenticated: false
        )
        try authStore?.saveDeviceCredential(AnaDeviceCredential(deviceId: response.device.id, token: response.deviceToken))
        return response
    }

    func revokeDevice(id: AnaId, request: RevokeAnaDeviceRequest) async throws -> RevokeAnaDeviceResponse {
        let response: RevokeAnaDeviceResponse = try await send(
            method: "POST",
            path: "\(apiBase)/devices/\(urlEncoded(id))/revoke",
            body: request
        )
        try authStore?.deleteDeviceCredential()
        return response
    }

    func createCommand(_ request: CreateAnaCommandRequest) async throws -> CreateAnaCommandResponse {
        try await send(method: "POST", path: "\(apiBase)/commands", body: request)
    }

    func getCommand(id: AnaId) async throws -> AnaCommand {
        try await send(method: "GET", path: "\(apiBase)/commands/\(urlEncoded(id))", body: EmptyRequest?.none)
    }

    func createContext(_ request: CreateAnaContextRequest) async throws -> CreateAnaContextResponse {
        try await send(method: "POST", path: "\(apiBase)/context", body: request)
    }

    func getContext(id: AnaId) async throws -> AnaContextItem {
        try await send(method: "GET", path: "\(apiBase)/context/\(urlEncoded(id))", body: EmptyRequest?.none)
    }

    func readContext(id: AnaId, request: ReadAnaSourceRequest) async throws -> ReadAnaSourceResponse {
        try await send(method: "POST", path: "\(apiBase)/context/\(urlEncoded(id))/read", body: request)
    }

    func createSynthesis(_ request: CreateAnaSynthesisRequest) async throws -> CreateAnaSynthesisResponse {
        try await send(method: "POST", path: "\(apiBase)/synthesis", body: request)
    }

    func getSynthesis(id: AnaId) async throws -> AnaSynthesis {
        try await send(method: "GET", path: "\(apiBase)/synthesis/\(urlEncoded(id))", body: EmptyRequest?.none)
    }

    func createTask(_ request: CreateAnaTaskRequest) async throws -> CreateAnaTaskResponse {
        try await send(method: "POST", path: "\(apiBase)/tasks", body: request)
    }

    func listTasks() async throws -> [AnaTask] {
        try await send(method: "GET", path: "\(apiBase)/tasks", body: EmptyRequest?.none)
    }

    func getTask(id: AnaId) async throws -> AnaTask {
        try await send(method: "GET", path: "\(apiBase)/tasks/\(urlEncoded(id))", body: EmptyRequest?.none)
    }

    func executeTask(id: AnaId, request: ExecuteAnaTaskRequest) async throws -> ExecuteAnaTaskResponse {
        try await send(method: "POST", path: "\(apiBase)/tasks/\(urlEncoded(id))/execute", body: request)
    }

    func getApproval(id: AnaId) async throws -> AnaApproval {
        try await send(method: "GET", path: "\(apiBase)/approvals/\(urlEncoded(id))", body: EmptyRequest?.none)
    }

    func decideApproval(id: AnaId, request: DecideAnaApprovalRequest) async throws -> DecideAnaApprovalResponse {
        try await send(method: "POST", path: "\(apiBase)/approvals/\(urlEncoded(id))/decision", body: request)
    }

    func listEvents(after: AnaId? = nil, limit: Int = 100) async throws -> [AnaLedgerEvent] {
        var queryItems = [URLQueryItem(name: "limit", value: String(limit))]
        if let after {
            queryItems.append(URLQueryItem(name: "after", value: after))
        }
        return try await send(method: "GET", path: "\(apiBase)/events", queryItems: queryItems, body: EmptyRequest?.none)
    }

    func listNotifications(after: AnaId? = nil, limit: Int = 100) async throws -> [AnaNotificationIntent] {
        var queryItems = [URLQueryItem(name: "limit", value: String(limit))]
        if let after {
            queryItems.append(URLQueryItem(name: "after", value: after))
        }
        return try await send(method: "GET", path: "\(apiBase)/notifications", queryItems: queryItems, body: EmptyRequest?.none)
    }

    private func send<RequestBody: Encodable, ResponseBody: Decodable>(
        method: String,
        path: String,
        queryItems: [URLQueryItem] = [],
        body: RequestBody?,
        authenticated: Bool = true
    ) async throws -> ResponseBody {
        guard baseURL.scheme == "https" else { throw AnaAPIClientError.insecureTransport }
        guard var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
            throw AnaAPIClientError.invalidBaseURL
        }
        components.path = path
        components.queryItems = queryItems.isEmpty ? nil : queryItems
        guard let url = components.url else { throw AnaAPIClientError.invalidBaseURL }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if authenticated {
            guard let credential = try authStore?.loadDeviceCredential() else {
                throw AnaAPIClientError.missingDeviceCredential
            }
            request.setValue("Bearer \(credential.token)", forHTTPHeaderField: "Authorization")
            request.setValue(credential.deviceId, forHTTPHeaderField: "X-Ana-Device-ID")
        }
        if let body {
            request.httpBody = try encoder.encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await urlSession.data(for: request)
        } catch {
            throw AnaAPIClientError.gatewayStatus(-1, error.localizedDescription)
        }

        guard let httpResponse = response as? HTTPURLResponse else {
            throw AnaAPIClientError.invalidResponse
        }
        guard (200..<300).contains(httpResponse.statusCode) else {
            let message = decodeGatewayError(from: data) ?? HTTPURLResponse.localizedString(forStatusCode: httpResponse.statusCode)
            throw AnaAPIClientError.gatewayStatus(httpResponse.statusCode, message)
        }

        do {
            return try decoder.decode(ResponseBody.self, from: data)
        } catch {
            throw AnaAPIClientError.decodingFailed(error.localizedDescription)
        }
    }

    private func decodeGatewayError(from data: Data) -> String? {
        guard let response = try? decoder.decode(AnaErrorResponse.self, from: data) else { return nil }
        return response.error.message
    }

    private func urlEncoded(_ value: String) -> String {
        value.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? value
    }
}

private struct EmptyRequest: Encodable {}
