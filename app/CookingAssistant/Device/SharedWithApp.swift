import FrameKit

/// What the share extension has left for the app. Empty in a build that cannot share a folder.
struct SharedWithApp: SharesPort {
    let inbox: ShareInbox?

    var count: Int { inbox?.count ?? 0 }
    func take() throws -> SharedItem? { try inbox?.take() }
}
