/// Makes one sound at a time, in the order asked.
@MainActor
final class SpeechQueue {
    private let speech: any SpeechPort
    private var last: Task<Bool, Never>?

    init(speech: any SpeechPort) {
        self.speech = speech
    }

    func say(_ sentence: String) async -> Bool {
        await play { await $0.say(sentence) }
    }

    func chime() async -> Bool {
        await play { await $0.chime() }
    }

    private func play(_ sound: @escaping @MainActor (any SpeechPort) async -> Bool) async -> Bool {
        let previous = last
        let speech = speech
        let task = Task { @MainActor in
            _ = await previous?.value
            return await sound(speech)
        }
        last = task
        return await task.value
    }
}
