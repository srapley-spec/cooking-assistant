import SwiftUI

/// All that the share sheet shows: whether it was kept, and where to find it.
struct ShareView: View {
    enum Status {
        case saving, saved, nothingToSave, failed
    }

    let status: Status
    let appName: String
    let done: () -> Void

    var body: some View {
        switch status {
        case .saving:
            ProgressView("Saving")
        case .saved:
            message(
                "Ready to add", symbol: "checkmark.circle",
                text: "Open \(appName) and it will be there to turn into a recipe.")
        case .nothingToSave:
            message(
                "Nothing to add", symbol: "questionmark.circle",
                text: "There is no link, photo or text in what you shared.")
        case .failed:
            message(
                "It was not saved", symbol: "exclamationmark.triangle",
                text: "Copy the link instead, and paste it under Add a recipe in \(appName).")
        }
    }

    private func message(_ title: String, symbol: String, text: String) -> some View {
        ContentUnavailableView {
            Label(title, systemImage: symbol)
        } description: {
            Text(text)
        } actions: {
            Button("Done", action: done)
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
        }
    }
}
