import Foundation

/// One second of silence.
enum SilentSound {
    static let wav = SoundFile.wav([Int16](repeating: 0, count: SoundFile.rate))
}

/// Three rising notes, each fading out: heard across a kitchen, and over before it annoys.
enum Chime {
    private static let notes = [784.0, 988.0, 1175.0]
    private static let secondsApart = 0.25
    private static let secondsOfLast = 0.75
    /// How fast a note fades: larger is faster.
    private static let fade = 6.0
    /// Of the loudest a sound file can hold, for each of the notes that sound together.
    private static let loudness = 0.45

    static let wav: Data = {
        let rate = Double(SoundFile.rate)
        let seconds = Double(notes.count - 1) * secondsApart + secondsOfLast
        return SoundFile.wav((0..<Int(seconds * rate)).map { sample(at: Double($0) / rate) })
    }()

    private static func sample(at time: Double) -> Int16 {
        let sum = notes.enumerated().reduce(0.0) { sum, note in
            let since = time - Double(note.offset) * secondsApart
            guard since >= 0 else { return sum }
            return sum + sin(2 * .pi * note.element * since) * exp(-fade * since)
        }
        return Int16(max(-1, min(1, sum * loudness)) * Double(Int16.max))
    }
}

/// Makes a sound file out of samples: 16-bit, one channel.
enum SoundFile {
    static let rate = 22_050
    private static let bytesPerSample = 2

    static func wav(_ samples: [Int16]) -> Data {
        let size = UInt32(samples.count * bytesPerSample)
        var data = Data("RIFF".utf8)
        data.append(littleEndian: 36 + size)
        data.append(Data("WAVEfmt ".utf8))
        data.append(littleEndian: UInt32(16))
        data.append(littleEndian: UInt16(1))
        data.append(littleEndian: UInt16(1))
        data.append(littleEndian: UInt32(rate))
        data.append(littleEndian: UInt32(rate * bytesPerSample))
        data.append(littleEndian: UInt16(bytesPerSample))
        data.append(littleEndian: UInt16(bytesPerSample * 8))
        data.append(Data("data".utf8))
        data.append(littleEndian: size)
        for sample in samples { data.append(littleEndian: sample) }
        return data
    }
}

extension Data {
    fileprivate mutating func append(littleEndian value: some FixedWidthInteger) {
        Swift.withUnsafeBytes(of: value.littleEndian) { append(contentsOf: $0) }
    }
}
