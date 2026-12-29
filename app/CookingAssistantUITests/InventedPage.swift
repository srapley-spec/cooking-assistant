import Foundation
import Network

/// A web page on this machine for Safari to open, so that the test needs no network.
final class InventedPage: @unchecked Sendable {
    private let listener: NWListener
    private let queue = DispatchQueue(label: "invented-page")

    init(title: String) throws {
        listener = try NWListener(using: .tcp, on: .any)
        let body = "<!doctype html><title>\(title)</title><h1>\(title)</h1>"
        let reply = """
            HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: \(body.utf8.count)\r
            Connection: close\r\n\r\n\(body)
            """
        listener.newConnectionHandler = { [queue] connection in
            connection.start(queue: queue)
            connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { _, _, _, _ in
                connection.send(
                    content: Data(reply.utf8),
                    completion: .contentProcessed { _ in connection.cancel() })
            }
        }
    }

    /// Answers with the page's address once it can be opened.
    func start() async -> URL? {
        await withCheckedContinuation { answer in
            listener.stateUpdateHandler = { [listener] state in
                switch state {
                case .ready:
                    listener.stateUpdateHandler = nil
                    answer.resume(returning: listener.port.flatMap { URL(string: "http://localhost:\($0)/") })
                case .failed, .cancelled:
                    listener.stateUpdateHandler = nil
                    answer.resume(returning: nil)
                default: break
                }
            }
            listener.start(queue: queue)
        }
    }

    func stop() { listener.cancel() }
}
