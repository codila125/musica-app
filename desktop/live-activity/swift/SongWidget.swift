import ActivityKit
import SwiftUI
import WidgetKit

private let sun = Color(red: 1, green: 0.62, blue: 0.24)

/// The sun over the rim of a record, as on the app's icon.
private struct Mark: View {
  var body: some View {
    ZStack(alignment: .bottom) {
      Circle().fill(sun).padding(4)
      Circle().stroke(.primary.opacity(0.7), lineWidth: 1.5).scaleEffect(2).offset(y: 18)
    }
    .frame(width: 24, height: 24)
    .clipShape(Circle())
    .accessibilityHidden(true)
  }
}

private struct SongProgress: View {
  let state: SongAttributes.ContentState

  var body: some View {
    if let span = state.span {
      if state.isPlaying {
        ProgressView(timerInterval: span, countsDown: false).tint(sun)
      } else {
        ProgressView(value: min(state.position, state.duration), total: state.duration).tint(sun)
      }
    }
  }
}

private struct SongView: View {
  let state: SongAttributes.ContentState

  var body: some View {
    HStack(spacing: 12) {
      Mark()
      VStack(alignment: .leading, spacing: 4) {
        Text(state.title).font(.headline).lineLimit(1)
        if !state.artist.isEmpty {
          Text(state.artist).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
        }
        SongProgress(state: state)
      }
      Image(systemName: state.isPlaying ? "waveform" : "pause.fill")
        .accessibilityLabel(state.isPlaying ? "Playing" : "Paused")
    }
  }
}

struct SongActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: SongAttributes.self) { context in
      SongView(state: context.state).padding()
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.center) { SongView(state: context.state) }
      } compactLeading: {
        Mark()
      } compactTrailing: {
        Text(context.state.title).lineLimit(1).frame(maxWidth: 120)
      } minimal: {
        Mark()
      }
    }
  }
}

@main
struct MusicaWidgets: WidgetBundle {
  var body: some Widget { SongActivityWidget() }
}
