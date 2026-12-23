//! How loud the app plays, with a speaker to press for silence.

use rune::{Color, El, LineCap, Path, Shape, Tx, WakeKey, canvas, el, row};

use super::Look;
use crate::state::State;
use crate::ui::palette::Ink;
use crate::ui::slider::{STEP, Share, Slider};
use crate::ui::surface::Availability;
use crate::ui::theme::PRESS_SIZE;

/// The volume is saved once the listener has stopped changing it.
const SAVE_AFTER: f64 = 0.6;
const SAVE_WAKE: WakeKey = WakeKey::new(0x4e50_0010);
/// Unmuting a volume of nothing gets this much instead.
const AUDIBLE: f32 = 0.5;
const SPEAKER_SIZE: f32 = 24.0;

#[derive(Debug, Default)]
pub struct VolumeKeeper {
    /// What to go back to when the speaker is pressed again.
    before_mute: Option<f32>,
    save_at: Option<f64>,
}

impl State {
    fn change_volume(&mut self, volume: f32, tx: &mut Tx) {
        self.set_volume(volume);
        let save_at = tx.clock() + SAVE_AFTER;
        self.now_playing.volume.save_at = Some(save_at);
        tx.wake_at_key(SAVE_WAKE, save_at);
    }

    pub(super) fn step_volume(&mut self, steps: i16, tx: &mut Tx) {
        let volume = Share::new(self.playback.player().volume()).moved_by_steps(steps);
        self.change_volume(volume.get(), tx);
    }

    pub(super) fn toggle_mute(&mut self, tx: &mut Tx) {
        let volume = self.playback.player().volume();
        let before = &mut self.now_playing.volume.before_mute;
        let wanted = if volume > 0.0 {
            *before = Some(volume);
            0.0
        } else {
            before.take().unwrap_or(AUDIBLE)
        };
        self.change_volume(wanted, tx);
    }

    pub(super) fn keep_volume_when_due(&mut self, now: f64, tx: &mut Tx) {
        let Some(save_at) = self.now_playing.volume.save_at else {
            return;
        };
        if now < save_at {
            tx.wake_at_key(SAVE_WAKE, save_at);
            return;
        }
        self.now_playing.volume.save_at = None;
        self.keep_volume();
    }
}

/// The speaker and its slider, as wide as their parent.
pub fn show(state: &State, look: Look<'_>) -> El {
    let theme = look.theme;
    let volume = state.playback.player().volume();
    let label = if volume > 0.0 { "Mute" } else { "Unmute" };
    let speaker = el()
        .size(PRESS_SIZE, PRESS_SIZE)
        .radius(PRESS_SIZE / 2.0)
        .center()
        .child(
            canvas(speaker(volume, theme.color(Ink::TextSecondary)))
                .size(SPEAKER_SIZE, SPEAKER_SIZE),
        );
    let slider = Slider {
        label: "Volume",
        share: Share::new(volume),
    };
    row()
        .w_full()
        .h(PRESS_SIZE)
        .items_center()
        .gap(2.0)
        .child(
            theme
                .pressable(speaker, Availability::Ready, State::toggle_mute)
                .key("mute")
                .label(label)
                .help(label),
        )
        .child(
            el().grow(1.0)
                .shrink()
                .child(slider.show(theme, |state: &mut State, share, tx| {
                    state.change_volume(share.get(), tx);
                })),
        )
}

/// A speaker with a wave for each half of the volume, or crossed out when silent.
fn speaker(volume: f32, color: Color) -> Shape {
    const WIDTH: f32 = 1.9;
    const MOUTH: [f32; 2] = [12.5, 12.0];
    const OPENING: f32 = 0.8;
    let body = vec![
        [3.0, 9.3],
        [6.6, 9.3],
        [11.4, 5.2],
        [11.4, 18.8],
        [6.6, 14.7],
        [3.0, 14.7],
    ];
    let shape = Shape::new().fill(body, color);
    if volume <= 0.0 {
        return shape
            .line([15.2, 9.4], [20.4, 14.6], WIDTH, LineCap::Round, color)
            .line([20.4, 9.4], [15.2, 14.6], WIDTH, LineCap::Round, color);
    }
    let wave = |radius| Path::arc(MOUTH, radius, -OPENING, OPENING);
    let shape = shape.stroke_path(&wave(4.0), WIDTH, LineCap::Round, color);
    if volume > 0.5 + STEP / 2.0 {
        shape.stroke_path(&wave(8.0), WIDTH, LineCap::Round, color)
    } else {
        shape
    }
}

#[cfg(test)]
mod tests {
    use rune::Tx;

    use crate::now_playing::tests::playing;

    #[test]
    fn goes_back_to_the_volume_from_before_it_was_muted() {
        // Given music at a third of its volume
        let mut bench = playing(&["a"]);
        let mut tx = Tx::default();
        bench.state.set_volume(0.3);

        // When the speaker is pressed twice
        let volumes = [(), ()].map(|()| {
            bench.state.toggle_mute(&mut tx);
            bench.state.playback.player().volume()
        });

        // Then it falls silent, and comes back as it was
        assert_eq!(volumes, [0.0, 0.3]);
    }

    #[test]
    fn saves_the_volume_once_it_stops_changing() {
        // Given a volume that is still being changed
        let mut bench = playing(&["a"]);
        let mut tx = Tx::default();
        bench.state.set_volume(0.5);
        bench.state.step_volume(2, &mut tx);
        bench.state.keep_volume_when_due(0.3, &mut tx);
        let while_changing = bench.state.preferences.volume;

        // When nothing has changed for a while
        bench.state.keep_volume_when_due(1.0, &mut tx);

        // Then it is written down
        assert!((while_changing - 1.0).abs() < 0.001);
        assert!((bench.state.preferences.volume - 0.6).abs() < 0.001);
    }
}
