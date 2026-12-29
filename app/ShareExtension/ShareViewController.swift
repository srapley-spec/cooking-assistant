import FrameKit
import SwiftUI
import UIKit

/// Keeps what was shared for the app to open next. Apple gives an extension no supported way to
/// open its own app (D88), so it says what to do instead.
final class ShareViewController: UIViewController {
    // The site makes a photo smaller again before it sends it. This keeps small print readable.
    private let reader = SharedItemReader(photo: SharedPhoto(longestSide: 2400, quality: 0.85))

    override func viewDidLoad() {
        super.viewDidLoad()
        show(.saving)
        Task { show(await save()) }
    }

    private func save() async -> ShareView.Status {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        guard let item = await reader.read(items.flatMap { $0.attachments ?? [] }) else {
            return .nothingToSave
        }
        do {
            guard let inbox = ShareSettings(bundle: .main).inbox else { return .failed }
            try inbox.add(item)
            return .saved
        } catch {
            return .failed
        }
    }

    private func show(_ status: ShareView.Status) {
        children.forEach { child in
            child.willMove(toParent: nil)
            child.view.removeFromSuperview()
            child.removeFromParent()
        }
        let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? ""
        let host = UIHostingController(
            rootView: ShareView(status: status, appName: appName) { [weak self] in
                self?.extensionContext?.completeRequest(returningItems: nil)
            })
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
    }
}
