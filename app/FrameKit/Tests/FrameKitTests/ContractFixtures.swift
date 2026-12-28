import Foundation

@testable import FrameKit

/// The fixtures both sides of a contract are tested against, in tests/contracts.
enum ContractFixtures {
    private static let folder = URL(filePath: #filePath)
        .deletingLastPathComponent().appending(path: "../../../../tests/contracts").standardized

    static func read<Fixture: Decodable>(_ type: Fixture.Type, from path: String) throws -> Fixture {
        try JSONDecoder().decode(type, from: Data(contentsOf: folder.appending(path: path)))
    }

    static func names(in path: String) throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath: folder.appending(path: path).path())
            .filter { $0.hasSuffix(".json") }
    }
}
