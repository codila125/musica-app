//! Cover art, fetched and decoded away from the window and kept while there is room.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use rune::Pixels;
use rune::image::{ImageLimits, raster_rgba_cover};

use super::card_picture::{Raster, give};
use crate::music::cover_address::{LARGEST_COVER, sized_address};

/// Gets the bytes behind a cover's address, or nothing when they cannot be had. Runs on a worker.
pub type Fetch = dyn Fn(&str) -> Option<Vec<u8>> + Send + Sync;

/// Few sizes on purpose, so covers of nearly the same size share one picture. The smaller ones fit
/// rows and tiles closely: a list shows dozens.
const PICTURE_SIZES: [u32; 5] = [128, 256, 352, 480, 640];
const BYTES_PER_PIXEL: u32 = 4;
/// Room for over two hundred covers in rows, or for sixty in tiles. The graphics card holds a copy.
const MOST_BYTES: u64 = 16 * 1024 * 1024;
/// Covers on screen may need more than that, but never more than this.
const MOST_BYTES_ON_SCREEN: u64 = 96 * 1024 * 1024;
/// A larger file takes too long to decode while a frame waits. Its picture stays in memory instead.
const LARGEST_KEPT_FILE: usize = 96 * 1024;
const MOST_WORKERS: usize = 4;

/// The smallest prepared size that fills `pixels`.
fn picture_size(pixels: f32) -> u32 {
    PICTURE_SIZES
        .into_iter()
        .find(|size| f64::from(*size) >= f64::from(pixels))
        .unwrap_or(LARGEST_COVER)
}

#[derive(Clone, PartialEq, Eq, Hash)]
struct Order {
    address: String,
    size: u32,
}

impl Order {
    fn bytes(&self) -> u64 {
        u64::from(self.size) * u64::from(self.size) * u64::from(BYTES_PER_PIXEL)
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Progress {
    Wanted,
    Shown,
    Missing,
}

struct Cover {
    pixels: Pixels,
    progress: Progress,
    asked_at: u64,
    /// The round it was asked for in: in the latest one, it is on screen.
    round: u64,
}

/// Which covers there are, which are wanted, and which was asked for last.
#[derive(Default)]
struct Shelf {
    covers: HashMap<Order, Cover>,
    /// The newest wish is served first: it is what the listener is looking at now.
    wanted: Vec<Order>,
    workers: usize,
    asked: u64,
    /// Goes up each time the window is built.
    round: u64,
}

impl Shelf {
    const fn start_round(&mut self) {
        self.round += 1;
    }

    /// The cover's picture, which stays empty until the cover arrives.
    fn ask(&mut self, order: Order) -> Pixels {
        self.asked += 1;
        if let Some(cover) = self.covers.get_mut(&order) {
            cover.asked_at = self.asked;
            cover.round = self.round;
            return cover.pixels.clone();
        }
        let pixels = Pixels::new();
        let cover = Cover {
            pixels: pixels.clone(),
            progress: Progress::Wanted,
            asked_at: self.asked,
            round: self.round,
        };
        self.wanted.push(order.clone());
        self.covers.insert(order, cover);
        pixels
    }

    /// Takes on one more worker when there is something for it to do.
    fn hire(&mut self) -> bool {
        let is_needed = self.workers < MOST_WORKERS.min(self.wanted.len() + self.workers);
        self.workers += usize::from(is_needed);
        is_needed
    }

    /// The next cover to get, or nothing: then the worker goes home.
    fn next_wanted(&mut self) -> Option<Order> {
        let next = self.wanted.pop();
        self.workers -= usize::from(next.is_none());
        next
    }

    fn put(&mut self, order: &Order, art: Option<Art>) {
        // The shelf may have been cleared while the cover was on its way.
        let Some(cover) = self.covers.get_mut(order) else {
            return;
        };
        cover.progress = Progress::Missing;
        if let Some(art) = art {
            art.show(&cover.pixels, order.size);
            cover.progress = Progress::Shown;
        }
        self.make_room(MOST_BYTES);
    }

    /// Lets go of the covers nobody asked for the longest, but not of those on screen: they would
    /// only be fetched again. The last one asked for always stays.
    fn make_room(&mut self, most_bytes: u64) {
        let is_shown = |(_, cover): &(&Order, &Cover)| cover.progress == Progress::Shown;
        let mut shown: Vec<(&Order, &Cover)> = self.covers.iter().filter(is_shown).collect();
        shown.sort_unstable_by_key(|(_, cover)| cover.asked_at);
        let mut bytes: u64 = shown.iter().map(|(order, _)| order.bytes()).sum();
        shown.pop();
        let mut unneeded: Vec<Order> = Vec::new();
        for entry in shown {
            let is_on_screen = entry.1.round == self.round;
            let most = if is_on_screen {
                most_bytes.max(MOST_BYTES_ON_SCREEN)
            } else {
                most_bytes
            };
            if bytes <= most {
                break;
            }
            bytes -= entry.0.bytes();
            unneeded.push(entry.0.clone());
        }
        for order in unneeded {
            self.covers.remove(&order);
        }
    }

    fn clear(&mut self) {
        self.covers.clear();
        self.wanted.clear();
    }

    fn forget_missing(&mut self) {
        self.covers
            .retain(|_, cover| cover.progress != Progress::Missing);
    }
}

fn open(shelf: &Mutex<Shelf>) -> MutexGuard<'_, Shelf> {
    shelf.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A cover that has arrived.
struct Art {
    rgba: Vec<u8>,
    /// What it can be decoded from again, when that is quick.
    file: Option<Vec<u8>>,
}

impl Art {
    fn new(file: Vec<u8>, size: u32) -> Option<Self> {
        let rgba = decode(&file, size)?;
        let file = (file.len() <= LARGEST_KEPT_FILE).then_some(file);
        Some(Self { rgba, file })
    }

    fn show(self, pixels: &Pixels, size: u32) {
        let raster = move |rgba| Raster {
            width: size,
            height: size,
            rgba,
        };
        if let Some(file) = self.file {
            let make_again = move || decode(&file, size).map(raster);
            give(pixels, raster(self.rgba), make_again);
        } else {
            pixels.set(size, size, self.rgba);
        }
    }
}

/// Gets covers until none is wanted any more.
fn work(shelf: &Mutex<Shelf>, fetch: &Fetch) {
    loop {
        let Some(order) = open(shelf).next_wanted() else {
            return;
        };
        let art = fetch(&order.address).and_then(|file| Art::new(file, order.size));
        open(shelf).put(&order, art);
    }
}

fn decode(file: &[u8], size: u32) -> Option<Vec<u8>> {
    raster_rgba_cover(file, size, ImageLimits::new())
        // Without the address: it can carry a login.
        .inspect_err(|error| log::warn!("a cover could not be decoded: {error}"))
        .ok()
}

/// All cover art. Without a way to fetch, as in pictures of the app, every cover stays empty and
/// a small record is shown in its place.
#[derive(Clone, Default)]
pub struct Covers {
    shelf: Arc<Mutex<Shelf>>,
    fetch: Option<Arc<Fetch>>,
}

impl fmt::Debug for Covers {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Covers")
            .field("covers", &open(&self.shelf).covers.len())
            .finish_non_exhaustive()
    }
}

impl Covers {
    pub fn new(fetch: Arc<Fetch>) -> Self {
        Self {
            shelf: Arc::default(),
            fetch: Some(fetch),
        }
    }

    /// The picture for a cover shown `size` wide on a screen of this scale. It is empty at first
    /// and draws itself when the cover arrives; hand it to `Theme::artwork`.
    pub fn cover(&self, address: &str, size: f32, scale: f32) -> Pixels {
        let Some(fetch) = &self.fetch else {
            return Pixels::new();
        };
        let size = picture_size(size * scale);
        let address = sized_address(address, size);
        let mut covers = open(&self.shelf);
        let pixels = covers.ask(Order { address, size });
        let is_hiring = covers.hire();
        drop(covers);
        if is_hiring {
            self.start_worker(Arc::clone(fetch));
        }
        pixels
    }

    /// The window is built anew: the covers asked for from here on are those on screen.
    pub fn start_round(&self) {
        open(&self.shelf).start_round();
    }

    /// Keeps only the covers on screen, for while nobody sees the window.
    pub fn let_go_of_unseen(&self) {
        open(&self.shelf).make_room(0);
    }

    /// Lets go of every cover, for when the music source changes.
    pub fn clear(&self) {
        open(&self.shelf).clear();
    }

    /// Tries the covers that could not be fetched again, for when the server is back.
    pub fn forget_missing(&self) {
        open(&self.shelf).forget_missing();
    }

    fn start_worker(&self, fetch: Arc<Fetch>) {
        let shared = Arc::clone(&self.shelf);
        if let Err(error) = rune::task::spawn("musica covers", move || work(&shared, &*fetch)) {
            log::error!("could not start fetching covers: {error}");
            open(&self.shelf).workers -= 1;
        }
    }
}

#[cfg(test)]
mod tests;
