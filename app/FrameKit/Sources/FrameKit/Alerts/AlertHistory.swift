/// Which alerts this device has already shown or spoken, so that one arriving by two routes
/// happens once.
struct AlertHistory {
    private var spoken = RecentIds()
    private var shown = RecentIds()

    func hasSpoken(_ alertId: String) -> Bool { spoken.contains(alertId) }

    /// True the first time only.
    mutating func markSpoken(_ alertId: String) -> Bool { spoken.insert(alertId) }

    /// True the first time only.
    mutating func markShown(_ alertId: String) -> Bool { shown.insert(alertId) }

    mutating func forgetShown(_ alertId: String) { shown.remove(alertId) }
}

/// A set that forgets its oldest entries, so it cannot grow for ever.
private struct RecentIds {
    private static let capacity = 500
    private var order: [String] = []

    func contains(_ id: String) -> Bool { order.contains(id) }

    mutating func remove(_ id: String) { order.removeAll { $0 == id } }

    mutating func insert(_ id: String) -> Bool {
        guard !order.contains(id) else { return false }
        order.append(id)
        if order.count > Self.capacity { order.removeFirst() }
        return true
    }
}
