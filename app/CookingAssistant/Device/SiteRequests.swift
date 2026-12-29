import FrameKit
import Foundation

/// The frame's own requests to the site. Nothing is cached or kept, and a redirect is not followed,
/// so the sign-in token cannot be carried to another address.
@MainActor
final class SiteRequests: HTTPPort {
    /// Short, because iOS gives a woken app only about 30 seconds.
    private static let longestWait: TimeInterval = 15

    private let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = longestWait
        configuration.timeoutIntervalForResource = longestWait
        return URLSession(configuration: configuration, delegate: RedirectRefuser(), delegateQueue: nil)
    }()

    func send(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        let (body, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        return (response.statusCode, body)
    }
}

private final class RedirectRefuser: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest
    ) async -> URLRequest? {
        nil
    }
}
