import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Sends one request. The app uses URLSession.
@MainActor
public protocol HTTPPort {
    func send(_ request: URLRequest) async throws -> (status: Int, body: Data)
}

/// The two requests the frame makes for itself while no web code is running.
@MainActor
public struct AlertsService {
    public enum Answer: Equatable, Sendable {
        case list(AlertList)
        /// No cook is active, or this device is no longer signed in.
        case nothing
        /// The server could not be reached or made no sense: keep what is already scheduled.
        case unknown
    }

    private struct Spoken: Encodable {
        let alertId: String
        let device: DeviceKind
    }

    private struct Versioned: Decodable {
        let v: Int
    }

    private let base: URL
    private let http: any HTTPPort
    private let session: any SessionPort
    private let device: DeviceKind

    public init(site: URL, http: any HTTPPort, session: any SessionPort, device: DeviceKind) {
        base = site.appending(path: "api/v1")
        self.http = http
        self.session = session
        self.device = device
    }

    public func nextAlerts() async -> Answer {
        guard let request = request("GET", ["cooks", "active", "alerts"]) else { return .nothing }
        guard let reply = try? await http.send(request) else { return .unknown }
        switch reply.status {
        case 204, 401:
            return .nothing
        case 200:
            let decoder = JSONDecoder()
            guard let version = try? decoder.decode(Versioned.self, from: reply.body), version.v == 1,
                let list = try? decoder.decode(AlertList.self, from: reply.body)
            else { return .unknown }
            return .list(list)
        default:
            return .unknown
        }
    }

    /// Tells the server this device said an alert, so the kitchen speaker need not.
    public func reportSpoken(_ alertId: String, cook: String) async {
        guard var request = request("POST", ["cooks", cook, "spoken"]) else { return }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder().encode(Spoken(alertId: alertId, device: device))
        // One attempt: the server waits only seconds, so a late report is no use to it.
        _ = try? await http.send(request)
    }

    /// Nil when this device is not signed in.
    private func request(_ method: String, _ path: [String]) -> URLRequest? {
        guard let token = session.token() else { return nil }
        let url = path.reduce(base) { $0.appending(component: $1) }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        request.httpMethod = method
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return request
    }
}
