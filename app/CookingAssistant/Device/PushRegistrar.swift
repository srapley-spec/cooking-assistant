import FrameKit
import UIKit

/// Asks Apple for this device's push token. The answer arrives through the app delegate.
@MainActor
final class PushRegistrar: PushRegistrationPort {
    /// Without a network Apple may never answer.
    private static let longestWait = Duration.seconds(20)

    private let environment: PushRegistration.Environment
    private var waiting: [CheckedContinuation<Data, Error>] = []

    init(environment: PushRegistration.Environment) {
        self.environment = environment
    }

    func register() async throws -> PushRegistration {
        let giveUp = Task {
            try await Task.sleep(for: Self.longestWait)
            finished(with: .failure(BridgeError(.unavailable, "Apple did not answer.")))
        }
        defer { giveUp.cancel() }
        let token = try await withCheckedThrowingContinuation { answer in
            waiting.append(answer)
            UIApplication.shared.registerForRemoteNotifications()
        }
        return PushRegistration(
            deviceToken: token.map { String(format: "%02x", $0) }.joined(), environment: environment)
    }

    func finished(with result: Result<Data, Error>) {
        let answers = waiting
        waiting = []
        let outcome = result.mapError { error in
            error as? BridgeError ?? BridgeError(.unavailable, error.localizedDescription)
        }
        answers.forEach { $0.resume(with: outcome) }
    }
}
