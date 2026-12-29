/// Holds events until the page says it is ready, so a notification tapped from a cold start still
/// reaches the screens.
@MainActor
public final class EventQueue {
    /// Delivers one event to the page. Set by whoever owns the web view.
    public var deliver: ((BridgeEvent) -> Void)?

    private var waiting: [BridgeEvent] = []
    private var pageIsReady = false

    public init() {}

    public func send(_ event: BridgeEvent) {
        if pageIsReady, let deliver {
            deliver(event)
        } else if !waiting.contains(event) {
            waiting.append(event)
        }
    }

    public func pageBecameReady() {
        pageIsReady = true
        let events = waiting
        waiting = []
        events.forEach(send)
    }

    /// A new page is loading; the old one can no longer receive anything.
    public func pageWentAway() {
        pageIsReady = false
    }
}
