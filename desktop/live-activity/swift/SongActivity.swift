import ActivityKit
import Foundation

/// What the app tells the widget. Both sides compile this file, so they always agree.
@available(macOS 27.3, *)
struct SongAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var artist: String
    var isPlaying: Bool
    var position: Double
    var duration: Double
    /// When `position` was true.
    var date: Date

    /// The time the song spans, so the system moves the bar by itself without any updates.
    var span: ClosedRange<Date>? {
      guard duration > 0 else { return nil }
      let start = date.addingTimeInterval(-position)
      return start...start.addingTimeInterval(duration)
    }
  }
}
