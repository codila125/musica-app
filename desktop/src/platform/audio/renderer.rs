//! The part that runs inside the sound card's callback. It must never wait: it takes finished
//! sound from a ring buffer, and only reads and writes atomic numbers besides.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};

use rtrb::chunks::ChunkError;
use rtrb::{Consumer, Producer, RingBuffer};

use super::units::Frame;

/// Sound fades over this time before it stops, so that stopping makes no click.
const FADES_PER_SECOND: f32 = 200.0;
/// How fast the volume follows: most of the way in this part of a second.
const GLIDES_PER_SECOND: f32 = 50.0;
/// Closer to the wanted volume than anyone can hear.
const CLOSE_ENOUGH: f32 = 1e-4;
/// The largest number below one. Decoders overshoot, and one itself overflows 24-bit sound cards.
const LOUDEST: f32 = 1.0 - f32::EPSILON / 2.0;
/// Sound kept ready between the engine and the sound card: enough for the engine to sleep.
const BUFFERS_PER_SECOND: f32 = 1.0;

/// What the engine asks of the callback, and what it hears back.
#[derive(Debug)]
pub struct Link {
    volume: AtomicU32,
    pub is_playing: AtomicBool,
    /// Nothing follows what is in the ring buffer, so it may run dry.
    pub is_complete: AtomicBool,
    clears_wanted: AtomicU32,
    clears_done: AtomicU32,
    played: AtomicU64,
    is_starved: AtomicBool,
    callbacks: AtomicU64,
}

impl Link {
    pub const fn new() -> Self {
        Self {
            volume: AtomicU32::new(1.0f32.to_bits()),
            is_playing: AtomicBool::new(false),
            is_complete: AtomicBool::new(false),
            clears_wanted: AtomicU32::new(0),
            clears_done: AtomicU32::new(0),
            played: AtomicU64::new(0),
            is_starved: AtomicBool::new(true),
            callbacks: AtomicU64::new(0),
        }
    }

    pub fn set_volume(&self, volume: f32) {
        self.volume
            .store(volume.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
    }

    fn volume(&self) -> f32 {
        f32::from_bits(self.volume.load(Ordering::Relaxed))
    }

    /// Asks the callback to throw away the ring buffer. Nothing may be written until it has.
    pub fn clear(&self) {
        self.clears_wanted.fetch_add(1, Ordering::AcqRel);
    }

    pub fn is_clearing(&self) -> bool {
        self.clears_wanted.load(Ordering::Acquire) != self.clears_done.load(Ordering::Acquire)
    }

    /// A new ring buffer is empty: what the last callback did not do no longer matters.
    pub fn renew(&self) {
        self.played.store(0, Ordering::Release);
        self.is_starved.store(true, Ordering::Release);
        self.clears_done.store(
            self.clears_wanted.load(Ordering::Acquire),
            Ordering::Release,
        );
    }

    /// Frames given to the sound card since the ring buffer was last cleared.
    pub fn played(&self) -> u64 {
        self.played.load(Ordering::Acquire)
    }

    /// Whether the callback waits for sound.
    pub fn is_starved(&self) -> bool {
        self.is_starved.load(Ordering::Acquire)
    }

    /// Goes up with every callback, which shows that the sound card is alive.
    pub fn callbacks(&self) -> u64 {
        self.callbacks.load(Ordering::Relaxed)
    }
}

pub struct Renderer {
    link: Arc<Link>,
    sound: Consumer<Frame>,
    fade_step: f32,
    glide: f32,
    fade: f32,
    volume: f32,
    is_starved: bool,
    played: u64,
}

pub fn new_ring(link: &Arc<Link>, rate: u32) -> (Producer<Frame>, Renderer) {
    let rate = f64::from(rate);
    let frames = super::units::frames_in(rate / f64::from(BUFFERS_PER_SECOND), 1);
    let (producer, sound) = RingBuffer::new(super::units::index(frames));
    let rate = super::units::sample(rate);
    let renderer = Renderer {
        link: Arc::clone(link),
        sound,
        fade_step: FADES_PER_SECOND / rate,
        glide: GLIDES_PER_SECOND / rate,
        fade: 0.0,
        volume: link.volume(),
        is_starved: true,
        played: link.played(),
    };
    (producer, renderer)
}

impl Renderer {
    /// Fills `output`, which has `channels` samples per frame, converting each with `convert`.
    pub fn render<S>(&mut self, output: &mut [S], channels: usize, convert: fn(f32) -> S) {
        let channels = channels.max(1);
        let is_clearing = self.link.is_clearing();
        let wants_sound = self.link.is_playing.load(Ordering::Acquire) && !is_clearing;
        let wanted_volume = self.link.volume();
        if self.fade <= 0.0 {
            self.volume = wanted_volume;
        }
        self.look_ahead(output.len() / channels);
        for frame in output.chunks_mut(channels) {
            let [left, right] = self.next_frame(wants_sound && !self.is_starved, wanted_volume);
            if let [only] = frame {
                *only = convert(f32::midpoint(left, right));
                continue;
            }
            let sides = [left, right].into_iter().chain(std::iter::repeat(0.0));
            for (sample, level) in frame.iter_mut().zip(sides) {
                *sample = convert(level);
            }
        }
        if is_clearing && self.fade <= 0.0 {
            self.throw_away();
        }
        self.link.played.store(self.played, Ordering::Release);
        self.link
            .is_starved
            .store(self.is_starved, Ordering::Release);
        self.link.callbacks.fetch_add(1, Ordering::Relaxed);
    }

    /// Stops before the buffer runs dry, while there is still enough sound to fade out with, and
    /// starts again only when there is plenty.
    fn look_ahead(&mut self, wanted: usize) {
        let ready = self.sound.slots();
        let least = wanted + super::units::index(super::units::frames_in(1.0, self.fade_length()));
        if self.link.is_complete.load(Ordering::Acquire) {
            self.is_starved = false;
        } else if self.is_starved {
            self.is_starved = ready < (2 * least).min(self.sound.buffer().capacity());
        } else {
            self.is_starved = ready < least;
        }
    }

    #[expect(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "a few hundred frames, never negative"
    )]
    fn fade_length(&self) -> u32 {
        (1.0 / self.fade_step).ceil() as u32
    }

    fn next_frame(&mut self, wants_sound: bool, wanted_volume: f32) -> Frame {
        let step = if wants_sound {
            self.fade_step
        } else {
            -self.fade_step
        };
        self.fade = (self.fade + step).clamp(0.0, 1.0);
        if self.fade <= 0.0 {
            return [0.0, 0.0];
        }
        let Ok(frame) = self.sound.pop() else {
            self.fade = 0.0;
            return [0.0, 0.0];
        };
        self.played += 1;
        let distance = wanted_volume - self.volume;
        self.volume = if distance.abs() < CLOSE_ENOUGH {
            wanted_volume
        } else {
            distance.mul_add(self.glide, self.volume)
        };
        frame.map(|sample| (sample * self.fade * self.volume).clamp(-1.0, LOUDEST))
    }

    fn throw_away(&mut self) {
        let wanted = self.link.clears_wanted.load(Ordering::Acquire);
        match self.sound.read_chunk(self.sound.slots()) {
            Ok(rest) => rest.commit_all(),
            Err(ChunkError::TooFewSlots(_)) => {}
        }
        self.played = 0;
        self.is_starved = true;
        self.link.played.store(0, Ordering::Release);
        self.link.clears_done.store(wanted, Ordering::Release);
    }

    /// Whether `frames` can be asked for without the engine falling behind. A real sound card does
    /// not wait; a test has to, as its time runs much faster.
    #[cfg(test)]
    pub fn can_give(&self, frames: usize) -> bool {
        let is_playing = self.link.is_playing.load(Ordering::Acquire);
        let is_complete = self.link.is_complete.load(Ordering::Acquire);
        let is_ready = self.sound.slots() >= frames;
        is_ready || is_complete || !is_playing || self.link.is_clearing()
    }
}

/// Copies as much of `frames` as fits, and says how much that was.
pub fn write(ring: &mut Producer<Frame>, frames: &[Frame]) -> usize {
    let (written, _) = ring.push_partial_slice(frames);
    written.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 48_000;

    fn started() -> (Arc<Link>, Producer<Frame>, Renderer) {
        let link = Arc::new(Link::new());
        link.is_playing.store(true, Ordering::Release);
        let (producer, renderer) = new_ring(&link, RATE);
        (link, producer, renderer)
    }

    fn pull(renderer: &mut Renderer, frames: usize) -> Vec<f32> {
        let mut output = vec![9.0; frames * 2];
        renderer.render(&mut output, 2, |sample| sample);
        output.iter().step_by(2).copied().collect()
    }

    fn largest_step(levels: &[f32]) -> f32 {
        levels
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).abs())
            .fold(0.0, f32::max)
    }

    #[test]
    fn plays_what_it_is_given_without_changing_it() {
        // Given steady sound in the ring buffer
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[0.5, -0.5]; 10_000]);

        // When it has faded in
        pull(&mut renderer, 480);
        let mut output = [0.0; 8];
        renderer.render(&mut output, 4, |sample| sample);

        // Then the sound is untouched, other loudspeakers stay silent, and progress is reported
        assert_eq!(output, [0.5, -0.5, 0.0, 0.0, 0.5, -0.5, 0.0, 0.0]);
        assert_eq!(link.played(), 482);
    }

    #[test]
    fn pauses_and_continues_without_a_click() {
        // Given loud, steady sound
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[1.0, 1.0]; 19_000]);
        let mut heard = pull(&mut renderer, 1_000);

        // When it pauses and plays again
        link.is_playing.store(false, Ordering::Release);
        heard.extend(pull(&mut renderer, 1_000));
        let paused_at = link.played();
        heard.extend(pull(&mut renderer, 1_000));
        let still_at = link.played();
        link.is_playing.store(true, Ordering::Release);
        heard.extend(pull(&mut renderer, 1_000));

        // Then it is silent in between, stays where it was, and never jumps
        assert!(heard[2_990].abs() < f32::EPSILON);
        assert_eq!(paused_at, still_at);
        assert!((heard[3_999] - 1.0).abs() < f32::EPSILON);
        assert!(largest_step(&heard) < 0.005, "{}", largest_step(&heard));
    }

    #[test]
    fn glides_to_another_volume() {
        // Given loud sound
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[1.0, 1.0]; 19_000]);
        let mut heard = pull(&mut renderer, 1_000);

        // When the volume is turned to a quarter
        link.set_volume(0.25);
        heard.extend(pull(&mut renderer, 9_600));

        // Then it arrives there in small steps
        assert!((heard[10_599] - 0.25).abs() < 0.001);
        assert!(largest_step(&heard) < 0.005);
    }

    #[test]
    fn throws_away_old_sound_without_a_click() {
        // Given loud sound that is no longer wanted
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[1.0, 1.0]; 10_000]);
        let mut heard = pull(&mut renderer, 1_000);

        // When the ring buffer is cleared
        link.clear();
        heard.extend(pull(&mut renderer, 1_000));

        // Then the sound faded out, and counting starts again
        assert!(!link.is_clearing());
        assert_eq!((renderer.sound.slots(), link.played()), (0, 0));
        assert!(largest_step(&heard) < 0.005);
    }

    #[test]
    fn fades_out_before_it_runs_dry_and_waits_for_plenty() {
        // Given a ring buffer that nobody fills any more
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[1.0, 1.0]; 2_000]);

        // When it is played to its end
        let heard: Vec<f32> = (0..10).flat_map(|_| pull(&mut renderer, 256)).collect();
        let was_starved = link.is_starved();
        write(&mut ring, &vec![[1.0, 1.0]; 100]);
        let after_little = pull(&mut renderer, 256);

        // Then it fades out rather than stops, and a little sound does not start it again
        assert!(was_starved);
        assert!(largest_step(&heard) < 0.005);
        assert!(after_little.iter().all(|level| level.abs() < f32::EPSILON));
    }

    #[test]
    fn plays_the_last_frame_when_nothing_follows() {
        // Given the end of the last track
        let (link, mut ring, mut renderer) = started();
        write(&mut ring, &vec![[1.0, 1.0]; 700]);
        link.is_complete.store(true, Ordering::Release);

        // When more is asked for than there is
        let heard = pull(&mut renderer, 1_000);

        // Then every frame is heard
        assert_eq!(link.played(), 700);
        assert!((heard[699] - 1.0).abs() < f32::EPSILON);
        assert!(heard[700].abs() < f32::EPSILON);
    }
}
