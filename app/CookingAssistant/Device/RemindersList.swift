import EventKit
import FrameKit

/// Writes to the Reminders app.
@MainActor
final class RemindersList: RemindersPort {
    private let store = EKEventStore()

    func permission() -> Permission {
        switch EKEventStore.authorizationStatus(for: .reminder) {
        case .notDetermined: .notAsked
        case .fullAccess: .allowed
        default: .denied
        }
    }

    func add(_ items: [String], toList name: String) async throws -> Int {
        guard try await store.requestFullAccessToReminders() else {
            throw BridgeError(.denied, "Reminders is turned off for this app.")
        }
        do {
            let list = try list(named: name)
            for item in items {
                let reminder = EKReminder(eventStore: store)
                reminder.title = item
                reminder.calendar = list
                try store.save(reminder, commit: false)
            }
            try store.commit()
        } catch {
            // Nothing is kept unless every item was, so trying again cannot double the list.
            store.reset()
            throw error
        }
        return items.count
    }

    /// The list with this name, made if there is none.
    private func list(named name: String) throws -> EKCalendar {
        if let existing = store.calendars(for: .reminder).first(where: { list in
            list.title == name && list.allowsContentModifications
        }) {
            return existing
        }
        guard let source = store.defaultCalendarForNewReminders()?.source else {
            throw BridgeError(.failed, "Reminders has nowhere to keep a new list.")
        }
        let list = EKCalendar(for: .reminder, eventStore: store)
        list.title = name
        list.source = source
        try store.saveCalendar(list, commit: false)
        return list
    }
}
