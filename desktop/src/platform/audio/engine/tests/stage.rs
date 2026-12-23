//! An engine with a sound card that plays into memory, as fast as it can.

use std::cell::RefCell;
use std::io::Write;
use std::path::PathBuf;
use std::rc::Rc;
use std::sync::atomic::AtomicU32;
use std::thread;

use super::super::super::renderer::{Renderer, new_ring};
use super::super::super::test_server::TestServer;
use super::*;

const BLOCK: usize = 256;
const PATIENCE: Duration = Duration::from_secs(20);

/// A file in the temporary folder, removed with this value.
pub struct TemporaryFile {
    track_id: String,
    path: PathBuf,
}

pub fn file(track_id: &str, content: &[u8]) -> TemporaryFile {
    static NUMBER: AtomicU32 = AtomicU32::new(0);
    let number = NUMBER.fetch_add(1, Ordering::Relaxed);
    let name = format!("musica engine {} {number}", std::process::id());
    let path = std::env::temp_dir().join(name);
    std::fs::File::create(&path)
        .unwrap()
        .write_all(content)
        .unwrap();
    TemporaryFile {
        track_id: track_id.to_owned(),
        path,
    }
}

impl TemporaryFile {
    pub fn item(&self) -> AudioItem {
        let uri = format!("file://{}", self.path.display()).replace(' ', "%20");
        AudioItem {
            track_id: self.track_id.clone(),
            uri,
        }
    }
}

impl Drop for TemporaryFile {
    fn drop(&mut self) {
        std::fs::remove_file(&self.path).unwrap();
    }
}

pub fn server_item(server: &TestServer) -> AudioItem {
    AudioItem {
        track_id: "a".to_owned(),
        uri: server.address(),
    }
}

#[derive(Default)]
struct Card {
    rate: u32,
    is_plugged: bool,
    is_awake: bool,
    is_restless: bool,
    opened: usize,
    refusals: usize,
    renderer: Option<Renderer>,
    is_lost: Arc<AtomicBool>,
    played: u64,
    heard: Vec<Frame>,
}

struct TestSpeaker(Rc<RefCell<Card>>);

impl Speaker for TestSpeaker {
    fn open(&self, link: &Arc<Link>, is_lost: Arc<AtomicBool>) -> Result<Opened, NoOutput> {
        let mut card = self.0.borrow_mut();
        if !card.is_plugged {
            return Err(NoOutput("unplugged".to_owned()));
        }
        let (ring, renderer) = new_ring(link, card.rate);
        card.renderer = Some(renderer);
        card.is_awake = true;
        card.opened += 1;
        card.is_lost = is_lost;
        card.played = 0;
        let output = Box::new(Self(Rc::clone(&self.0)));
        Ok(Opened {
            output,
            ring,
            rate: card.rate,
        })
    }
}

impl Output for TestSpeaker {
    fn set_awake(&self, is_awake: bool) -> Result<(), NoOutput> {
        let mut card = self.0.borrow_mut();
        if card.is_restless && !is_awake {
            card.refusals += 1;
            return Err(NoOutput("cannot pause".to_owned()));
        }
        card.is_awake = is_awake;
        drop(card);
        Ok(())
    }
}

pub struct Stage {
    pub engine: Engine,
    card: Rc<RefCell<Card>>,
    events: Rc<RefCell<Vec<AudioEvent>>>,
}

impl Stage {
    pub fn new(rate: u32) -> Self {
        let card = Rc::new(RefCell::new(Card {
            rate,
            is_plugged: true,
            ..Card::default()
        }));
        let events = Rc::new(RefCell::new(Vec::new()));
        let log = Rc::clone(&events);
        let engine = Engine::new(
            Box::new(TestSpeaker(Rc::clone(&card))),
            Box::new(move |event| log.borrow_mut().push(event)),
        );
        Self {
            engine,
            card,
            events,
        }
    }

    /// One round of the engine and, when there is sound, one callback of the sound card.
    pub fn step(&mut self) {
        self.engine.tick();
        if !self.play_block() {
            thread::sleep(Duration::from_millis(1));
        }
    }

    fn play_block(&self) -> bool {
        let mut card = self.card.borrow_mut();
        let is_awake = card.is_awake;
        let Some(renderer) = card.renderer.as_mut().filter(|_| is_awake) else {
            return false;
        };
        let can_play = renderer.can_give(8 * BLOCK);
        if can_play {
            let mut block = [0.0; 2 * BLOCK];
            renderer.render(&mut block, 2, |sample| sample);
            let played = self.engine.link.played();
            let new = played.saturating_sub(card.played);
            card.played = played;
            // A fade out stops at the start of a block, so silence only ever comes after sound.
            let frames = block.as_chunks::<2>().0;
            card.heard
                .extend(frames.iter().take(super::super::super::units::index(new)));
        }
        can_play && !self.engine.link.is_starved()
    }

    pub fn play_until(&mut self, event: &AudioEvent) {
        let start = Instant::now();
        while !self.events.borrow().contains(event) {
            assert!(
                start.elapsed() < PATIENCE,
                "still no {event:?} in {:?}",
                self.events
            );
            self.step();
        }
    }

    pub fn play_seconds(&mut self, seconds: f64) {
        let start = Instant::now();
        let rate = self.card.borrow().rate;
        let enough = super::super::super::units::frames_in(seconds, rate);
        while self.engine.link.played() < enough && start.elapsed() < Duration::from_secs(1) {
            self.step();
        }
    }

    /// The old sound card disappears, and the next one runs at `rate`.
    pub fn unplug(&self, rate: u32) {
        let mut card = self.card.borrow_mut();
        card.rate = rate;
        card.is_lost.store(true, Ordering::Release);
    }

    pub fn set_plugged(&self, is_plugged: bool) {
        self.card.borrow_mut().is_plugged = is_plugged;
    }

    /// The sound card cannot be paused, as some on Linux.
    pub fn make_restless(&self) {
        self.card.borrow_mut().is_restless = true;
    }

    /// How often the sound card refused to rest, and how often it was opened.
    pub fn refusals_and_openings(&self) -> (usize, usize) {
        let card = self.card.borrow();
        (card.refusals, card.opened)
    }

    pub fn is_awake(&self) -> bool {
        self.card.borrow().is_awake
    }

    pub fn heard(&self) -> Vec<Frame> {
        self.card.borrow().heard.clone()
    }

    /// What was reported about tracks, without positions and buffering.
    pub fn changes(&self) -> Vec<AudioEvent> {
        let is_change = |event: &&AudioEvent| {
            !matches!(
                event,
                AudioEvent::Position { .. } | AudioEvent::Buffering(_)
            )
        };
        self.events
            .borrow()
            .iter()
            .filter(is_change)
            .cloned()
            .collect()
    }

    /// Forgets what was reported so far.
    pub fn forget_events(&self) {
        self.events.borrow_mut().clear();
    }

    pub fn last_position(&self) -> Option<(f64, Option<f64>)> {
        self.events
            .borrow()
            .iter()
            .rev()
            .find_map(|event| match event {
                AudioEvent::Position { seconds, duration } => Some((*seconds, *duration)),
                _ => None,
            })
    }
}
