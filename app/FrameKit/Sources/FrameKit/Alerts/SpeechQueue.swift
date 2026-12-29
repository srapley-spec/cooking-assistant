/// Says one sentence at a time, in the order asked.
@MainActor
final class SpeechQueue {
    private let speech: any SpeechPort
    private var last: Task<Bool, Never>?

    init(speech: any SpeechPort) {
        self.speech = speech
    }

    func say(_ sentence: String) async -> Bool {
        let previous = last
        let speech = speech
        let task = Task { @MainActor in
            _ = await previous?.value
            return await speech.say(sentence)
        }
        last = task
        return await task.value
    }
}
