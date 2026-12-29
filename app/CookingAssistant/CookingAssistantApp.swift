import SwiftUI

@main
struct CookingAssistantApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            FrameView(page: delegate.frame.page)
        }
        .onChange(of: phase) { _, phase in
            if phase == .active { delegate.frame.cameToForeground() }
        }
    }
}
