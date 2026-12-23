//! Cover art, fetched and decoded away from the window and kept while there is room.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use rune::Pixels;
use rune::image::{ImageLimits, raster_rgba_cover};

use super::graphics_memory::{GraphicsMemory, Raster};

/// Gets the bytes behind a cover's address, or nothing when they cannot be had. Runs on a worker.
pub type Fetch = dyn Fn(&str) -> Option<Vec<u8>> + Send + Sync;

/// Few sizes on purpose, so covers of nearly the same size share one picture.
const PICTURE_SIZES: [u32; 3] = [192, 480, 640];
const LARGEST_SIZE: u32 = 960;
const SIZE_PARAMETERS: [&str; 3] = ["size", "fillWidth", "fillHeight"];
const BYTES_PER_PIXEL: u32 = 4;
/// Room for over two hundred covers in rows, or for eight as large as they come.
const MOST_BYTES: u64 = 32 * 1024 * 1024;
/// Covers on screen may need more than that, but never more than this.
const MOST_BYTES_ON_SCREEN: u64 = 96 * 1024 * 1024;
/// Files up to this size are kept, so a cover that comes back does not use the network again.
const LARGEST_KEPT_FILE: usize = 256 * 1024;
const MOST_WORKERS: usize = 4;

/// The smallest prepared size that fills `pixels`.
fn picture_size(pixels: f32) -> u32 {
    PICTURE_SIZES
        .into_iter()
        .find(|size| f64::from(*size) >= f64::from(pixels))
        .unwrap_or(LARGEST_SIZE)
}

/// Asks the server for a cover of a size; addresses that name no size stay as they are.
fn sized_address(address: &str, size: u32) -> String {
    let Some((path, query)) = address.split_once('?') else {
        return address.to_owned();
    };
    let parameters: Vec<String> = query
        .split('&')
        .map(|parameter| match parameter.split_once('=') {
            Some((name, _)) if SIZE_PARAMETERS.contains(&name) => format!("{name}={size}"),
            _ => parameter.to_owned(),
        })
        .collect();
    format!("{path}?{}", parameters.join("&"))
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
    /// The picture as it was sent, a small part of its size on screen.
    file: Option<Arc<[u8]>>,
    progress: Progress,
    asked_at: u64,
    /// The round it was asked for in: in the latest one, it is on screen.
    round: u64,
}

impl Cover {
    fn file_bytes(&self) -> u64 {
        let length = self.file.as_ref().map_or(0, |file| file.len());
        u64::try_from(length).unwrap_or(u64::MAX)
    }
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
    memory: GraphicsMemory,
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
            if cover.pixels.take_reload_requested() {
                cover.progress = Progress::Wanted;
                self.wanted.push(order);
            }
            return cover.pixels.clone();
        }
        let pixels = Pixels::new();
        let cover = Cover {
            pixels: pixels.clone(),
            file: None,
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

    /// What was kept of a cover that is wanted again.
    fn file(&self, order: &Order) -> Option<Arc<[u8]>> {
        self.covers.get(order)?.file.clone()
    }

    fn put(&mut self, order: &Order, picture: Option<Picture>) {
        // The shelf may have been cleared while the cover was on its way.
        let Some(cover) = self.covers.get_mut(order) else {
            return;
        };
        cover.progress = Progress::Missing;
        if let Some(Picture { file, raster }) = picture {
            self.memory.hold(&cover.pixels, raster);
            let is_on_this_computer = order.address.starts_with("file:");
            cover.file =
                Some(file).filter(|file| !is_on_this_computer && file.len() <= LARGEST_KEPT_FILE);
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
        let size = |(order, cover): &(&Order, &Cover)| order.bytes() + cover.file_bytes();
        let mut bytes: u64 = shown.iter().map(size).sum();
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
            bytes -= size(&entry);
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

/// Gets covers until none is wanted any more.
fn work(shelf: &Mutex<Shelf>, fetch: &Fetch) {
    loop {
        let Some(order) = open(shelf).next_wanted() else {
            return;
        };
        let kept = open(shelf).file(&order);
        let file = kept.or_else(|| fetch(&order.address).map(Arc::from));
        let picture = file.and_then(|file| decode(file, order.size));
        open(shelf).put(&order, picture);
    }
}

/// A cover's file, and what is in it.
struct Picture {
    file: Arc<[u8]>,
    raster: Raster,
}

fn decode(file: Arc<[u8]>, size: u32) -> Option<Picture> {
    raster_rgba_cover(&file, size, ImageLimits::new())
        // Without the address: it can carry a login.
        .inspect_err(|error| log::warn!("a cover could not be decoded: {error}"))
        .ok()
        .map(|rgba| Picture {
            file,
            raster: Raster {
                width: size,
                height: size,
                rgba,
            },
        })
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

    /// Lets go of every cover, for when the music source changes.
    pub fn clear(&self) {
        open(&self.shelf).clear();
    }

    /// Tries the covers that could not be fetched again, for when the server is back.
    pub fn forget_missing(&self) {
        open(&self.shelf).forget_missing();
    }

    /// Whether covers were lost while nobody looked, and drawing again would bring them back.
    pub fn has_lost_some(&self) -> bool {
        open(&self.shelf).memory.has_lost_some()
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
