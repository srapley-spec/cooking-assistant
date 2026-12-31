import Foundation

/// Keeps the device's notifications in step with the cook, and while a cook is active says each
/// alert at its time, or only makes a sound where the person has turned the voice off. It never decides what an alert says or when it is due.
@MainActor
public final class AlertCoordinator {
    private let notifications: any NotificationsPort
    private let presence: any CookPresencePort
    private let speech: any SpeechPort
    private let voice: any VoiceSettingPort
    private let service: AlertsService
    private let time: any TimeSource
    private let rules: AlertRules
    private let queue: SpeechQueue

    private var list: AlertList?
    private var history = AlertHistory()
    private var cookIsActive = false
    /// The alert whose sound the running app has taken over from its notification.
    private var claimed: Alert?
    private var speaking: Task<Void, Never>?
    private var preparing: Task<Void, Never>?
    private var lastAsked = 0
    private var lastApplied = 0

    public init(
        device: DevicePorts, service: AlertsService, time: any TimeSource = SystemTime(),
        rules: AlertRules = AlertRules()
    ) {
        notifications = device.notifications
        presence = device.presence
        speech = device.speech
        voice = device.voice
        queue = SpeechQueue(speech: device.speech)
        self.service = service
        self.time = time
        self.rules = rules
    }

    // MARK: What the screens ask for

    /// Replaces every pending alert and answers how many are now scheduled.
    @discardableResult
    public func replace(with newList: AlertList) -> Int {
        apply(newList, askedAt: nextTurn())
    }

    public func clear() {
        apply(nil, askedAt: nextTurn())
    }

    /// Throws when the device cannot stay running for the cook. The alerts are still set up, so
    /// it speaks while it is open and the notifications do the rest.
    public func setCookActive(_ active: Bool) throws {
        cookIsActive = active
        defer { alertsFollowCook() }
        try presence.setActive(active)
    }

    private func alertsFollowCook() {
        if cookIsActive {
            // An older answer that says "no cook" must not end the one that has just started.
            lastApplied = nextTurn()
            speakOnTime()
        } else {
            clear()
        }
    }

    /// Whether alerts are said in words from now on, including those already scheduled.
    public func setAloud(_ aloud: Bool) {
        voice.setAloud(aloud)
        _ = schedule()
        prepareSounds()
    }

    public func say(_ sentence: String) async -> Bool {
        await queue.say(sentence)
    }

    // MARK: What arrives from outside

    /// Fetches the alerts from the server. Used when a push arrives and no web code can run.
    public func refresh() async {
        let turn = nextTurn()
        switch await service.nextAlerts() {
        case .list(let newList): apply(newList, askedAt: turn)
        case .nothing: endCook(askedAt: turn)
        case .unknown: break
        }
    }

    /// Announces a pushed alert, if a cook is active here, and brings the schedule up to date.
    public func received(_ push: PushPayload) async {
        if cookIsActive, let alertId = push.alertId, let sentence = push.speak {
            deliver(alertId, sentence, cook: push.cook) {}
        }
        await refresh()
    }

    /// Whether a notification arriving while the app is open should appear.
    public func shouldShow(_ alertId: String) -> Bool {
        history.markShown(alertId)
    }

    // MARK: Scheduling

    /// The server says there is no cook here, so stop holding the phone awake for one.
    private func endCook(askedAt turn: Int) {
        guard turn > lastApplied else { return }
        cookIsActive = false
        try? presence.setActive(false)
        apply(nil, askedAt: turn)
    }

    /// Two answers can arrive out of order; the one asked for last wins.
    private func nextTurn() -> Int {
        lastAsked += 1
        return lastAsked
    }

    @discardableResult
    private func apply(_ newList: AlertList?, askedAt turn: Int) -> Int {
        guard turn > lastApplied else { return 0 }
        lastApplied = turn
        list = newList
        let count = schedule()
        prepareSounds()
        speakOnTime()
        return count
    }

    private func schedule() -> Int {
        let pending = upcoming().map { alert in
            ScheduledAlert(alert: alert, cook: list?.cook ?? "", sound: sound(for: alert))
        }
        notifications.replacePending(with: pending)
        return pending.count
    }

    /// The next alerts by time, each once, leaving out what this device has already said.
    private func upcoming() -> [Alert] {
        var seen = Set<String>()
        let now = time.now
        let due = (list?.alerts ?? [])
            .filter { $0.at > now && !history.hasSpoken($0.alertId) && seen.insert($0.alertId).inserted }
            .sorted { $0.at < $1.at }
        return Array(due.prefix(rules.maximumPending))
    }

    private func sound(for alert: Alert) -> ScheduledAlert.Sound {
        guard let sentence = alert.speak, alert != claimed else { return .none }
        guard voice.isAloud() else { return .standard }
        return speech.soundFile(for: sentence).map { .file($0) } ?? .standard
    }

    /// Records each sentence, so that a notification can say it even if iOS has stopped the app.
    private func prepareSounds() {
        preparing?.cancel()
        let sentences = voice.isAloud() ? upcoming().compactMap(\.speak) : []
        preparing = Task { [weak self] in
            await self?.speech.prepareSoundFiles(for: sentences)
            guard !Task.isCancelled, !sentences.isEmpty else { return }
            _ = self?.schedule()
        }
    }

    // MARK: Speaking

    private func speakOnTime() {
        speaking?.cancel()
        guard cookIsActive else { return }
        speaking = Task { [weak self] in
            while let self, let alert = self.nextToSay(), await self.sayWhenDue(alert) {}
        }
    }

    private func nextToSay() -> Alert? {
        let earliest = time.now.addingTimeInterval(-rules.latestSpeech)
        return (list?.alerts ?? [])
            .filter { $0.speak != nil && $0.at >= earliest && !history.hasSpoken($0.alertId) }
            .min { $0.at < $1.at }
    }

    /// False when the wait was cancelled, because the list changed or the cook ended.
    private func sayWhenDue(_ alert: Alert) async -> Bool {
        do {
            try await time.wait(until: alert.at.addingTimeInterval(-rules.claimLead))
            if alert.at > time.now {
                claimed = alert
                _ = schedule()
            }
            try await time.wait(until: alert.at)
        } catch {
            return false
        }
        // The phone may have slept through the time, so check it is not too late to say.
        if time.now <= alert.at.addingTimeInterval(rules.latestSpeech),
            let sentence = alert.speak, let cook = list?.cook {
            deliver(alert.alertId, sentence, cook: cook) { [weak self] in
                self?.soundInstead(alert, cook: cook)
            }
        }
        return true
    }

    private func deliver(
        _ alertId: String, _ sentence: String, cook: String, ifNotSaid: @escaping () -> Void
    ) {
        guard history.markSpoken(alertId) else { return }
        let aloud = voice.isAloud()
        Task {
            guard await aloud ? queue.say(sentence) : queue.chime() else { return ifNotSaid() }
            // A sound has told nobody what to do, so only words are reported as spoken.
            if aloud { await service.reportSpoken(alertId, cook: cook) }
        }
    }

    /// The notification was silenced because the app was going to speak. It could not, so sound it.
    private func soundInstead(_ alert: Alert, cook: String) {
        history.forgetShown(alert.alertId)
        notifications.showNow(ScheduledAlert(alert: alert, cook: cook, sound: .standard))
    }
}
