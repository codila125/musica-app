import ActivityKit
import AppKit

/// Starts the one activity of the app and keeps it up to date.
@available(macOS 27.3, *)
@MainActor
final class SongActivityKeeper {
  static let shared = SongActivityKeeper()

  private var isStarted = false
  /// Shown once the app comes to the front, because the system refuses to start it before.
  private var waiting: SongAttributes.ContentState?
  /// Read by one task, so that the last change always wins.
  private let changes: AsyncStream<SongAttributes.ContentState>.Continuation

  private init() {
    let (stream, changes) = AsyncStream<SongAttributes.ContentState>.makeStream(
      bufferingPolicy: .bufferingNewest(1))
    self.changes = changes
    Task.detached {
      for await state in stream {
        for activity in Activity<SongAttributes>.activities {
          await activity.update(.init(state: state, staleDate: nil))
        }
      }
    }
    let name = NSApplication.didBecomeActiveNotification
    NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
      MainActor.assumeIsolated { SongActivityKeeper.shared.startWaiting() }
    }
  }

  func show(_ state: SongAttributes.ContentState) {
    // One can be running already when the app did not end well. One that the listener took away
    // stays away until the app starts again.
    if isStarted || !Activity<SongAttributes>.activities.isEmpty {
      isStarted = true
      changes.yield(state)
      return
    }
    waiting = state
    startWaiting()
  }

  private func startWaiting() {
    guard let state = waiting, NSApplication.shared.isActive else { return }
    waiting = nil
    do {
      _ = try Activity.request(
        attributes: SongAttributes(), content: .init(state: state, staleDate: nil), pushType: nil)
      isStarted = true
    } catch {
      NSLog("Musica: the Live Activity did not start: %@", String(describing: error))
    }
  }

  func end() {
    waiting = nil
    isStarted = false
  }
}

@_cdecl("musica_live_activity_available")
public func isAvailable() -> Bool {
  guard #available(macOS 27.3, *) else { return false }
  return ActivityAuthorizationInfo().areActivitiesEnabled
}

@_cdecl("musica_live_activity_show")
public func show(
  _ title: UnsafePointer<CChar>, _ artist: UnsafePointer<CChar>, _ position: Double,
  _ duration: Double, _ isPlaying: Bool
) {
  guard #available(macOS 27.3, *) else { return }
  let state = SongAttributes.ContentState(
    title: String(cString: title), artist: String(cString: artist), isPlaying: isPlaying,
    position: position, duration: duration, date: .now)
  Task { @MainActor in SongActivityKeeper.shared.show(state) }
}

@_cdecl("musica_live_activity_end")
public func end() {
  guard #available(macOS 27.3, *) else { return }
  Task { @MainActor in SongActivityKeeper.shared.end() }
  let isDone = DispatchSemaphore(value: 0)
  Task.detached {
    for activity in Activity<SongAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
    isDone.signal()
  }
  _ = isDone.wait(timeout: .now() + 1)
}
