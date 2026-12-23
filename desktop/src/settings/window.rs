//! Remembers where the window was and how large, for the next launch.

use rune::{Tx, WindowPlacement};

use crate::preferences::SavedWindow;
use crate::state::State;

/// Dragging reports many places; only one the window rests in is written.
const STILL_SECONDS: f64 = 0.5;

#[derive(Debug, Default)]
pub struct PendingWindow(Option<(SavedWindow, f64)>);

/// The window to open with, from what was saved.
pub fn placement(saved: SavedWindow) -> WindowPlacement {
    WindowPlacement {
        position: saved.position,
        content_position: saved.position,
        content_size: saved.size,
        scale: saved.scale,
        maximized: saved.is_maximized,
        full_screen: saved.is_full_screen,
        display: saved.display,
        ..WindowPlacement::default()
    }
}

/// What to keep of `now`. A window filling the screen keeps the frame it had before, so that
/// leaving full screen after a relaunch still works.
fn saved(now: WindowPlacement, before: Option<SavedWindow>) -> SavedWindow {
    let fills_the_screen = now.maximized || now.full_screen;
    let frame = before
        .filter(|_| fills_the_screen)
        .map_or((now.position, now.content_size), |before| {
            (before.position, before.size)
        });
    SavedWindow {
        position: frame.0,
        size: frame.1,
        scale: now.scale,
        is_maximized: now.maximized,
        is_full_screen: now.full_screen,
        display: now.display,
    }
}

impl State {
    /// For `App::on_placement`. Never asks for a new frame by itself.
    pub fn window_moved(&mut self, now: WindowPlacement, tx: &mut Tx) -> bool {
        if !now.minimized {
            let before = self.settings.window.0.map(|(window, _)| window);
            let window = saved(now, before.or(self.preferences.window));
            let due = tx.clock() + STILL_SECONDS;
            self.settings.window.0 = Some((window, due));
            tx.wake_at(due);
        }
        false
    }

    pub fn save_window_when_still(&mut self, now: f64) {
        if let Some((window, _)) = self.settings.window.0.take_if(|(_, due)| *due <= now) {
            self.prefer(|preferences| preferences.window = Some(window));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::testing::Bench;

    fn at(position: (i32, i32)) -> WindowPlacement {
        WindowPlacement {
            position,
            content_size: (900, 700),
            scale: 2.0,
            ..WindowPlacement::default()
        }
    }

    #[test]
    fn saves_where_the_window_came_to_rest() {
        // Given a window dragged across the screen
        let mut bench = Bench::new();
        bench.state.window_moved(at((10, 10)), &mut Tx::at(0.0));
        bench.state.window_moved(at((40, 60)), &mut Tx::at(0.2));

        // When it has been still for a while
        bench.state.save_window_when_still(0.6);
        let early = bench.state.preferences.window;
        bench.state.save_window_when_still(0.7);
        let bench = bench.relaunch();

        // Then the last place is the one remembered
        assert_eq!(early, None);
        let window = bench.state.preferences.window.expect("saved");
        assert_eq!(placement(window).position, (40, 60));
    }

    #[test]
    fn keeps_the_smaller_frame_of_a_maximized_window() {
        // Given a saved frame
        let before = saved(at((10, 10)), None);

        // When the window is maximized
        let maximized = WindowPlacement {
            maximized: true,
            content_size: (3000, 2000),
            ..at((0, 0))
        };
        let now = saved(maximized, Some(before));

        // Then the frame to go back to is kept
        assert_eq!((now.position, now.size), ((10, 10), (900, 700)));
        assert!(now.is_maximized);
    }
}
