//! Cover art, fetched and decoded away from the window and kept while there is room.

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use rune::Pixels;
use rune::image::{ImageLimits, raster_rgba_cover};

/// Gets the bytes behind a cover's address, or nothing when they cannot be had. Runs on a worker.
pub type Fetch = dyn Fn(&str) -> Option<Vec<u8>> + Send + Sync;

/// Few sizes on purpose, so covers of nearly the same size share one picture.
const PICTURE_SIZES: [u32; 2] = [192, 480];
const LARGEST_SIZE: u32 = 960;
const SIZE_PARAMETERS: [&str; 3] = ["size", "fillWidth", "fillHeight"];
const BYTES_PER_PIXEL: u32 = 4;
/// Room for some six hundred covers in rows, or for twenty-odd as large as they come.
const MOST_BYTES: u64 = 96 * 1024 * 1024;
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
    progress: Progress,
    asked_at: u64,
}

/// Which covers there are, which are wanted, and which was asked for last.
#[derive(Default)]
struct Shelf {
    covers: HashMap<Order, Cover>,
    /// The newest wish is served first: it is what the listener is looking at now.
    wanted: Vec<Order>,
    workers: usize,
    asked: u64,
}

impl Shelf {
    /// The cover's picture, which stays empty until the cover arrives.
    fn ask(&mut self, order: Order) -> Pixels {
        self.asked += 1;
        if let Some(cover) = self.covers.get_mut(&order) {
            cover.asked_at = self.asked;
            return cover.pixels.clone();
        }
        let pixels = Pixels::new();
        let cover = Cover {
            pixels: pixels.clone(),
            progress: Progress::Wanted,
            asked_at: self.asked,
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

    fn put(&mut self, order: &Order, picture: Option<Vec<u8>>) {
        // The shelf may have been cleared while the cover was on its way.
        let Some(cover) = self.covers.get_mut(order) else {
            return;
        };
        cover.progress = Progress::Missing;
        if let Some(rgba) = picture {
            cover.pixels.set(order.size, order.size, rgba);
            cover.progress = Progress::Shown;
        }
        self.make_room(MOST_BYTES);
    }

    /// Lets go of the covers nobody asked for the longest, but never of the last one asked for.
    fn make_room(&mut self, most_bytes: u64) {
        let is_shown = |(_, cover): &(&Order, &Cover)| cover.progress == Progress::Shown;
        let mut shown: Vec<(u64, Order)> = self
            .covers
            .iter()
            .filter(is_shown)
            .map(|(order, cover)| (cover.asked_at, order.clone()))
            .collect();
        shown.sort_unstable_by_key(|(asked_at, _)| *asked_at);
        let mut bytes: u64 = shown.iter().map(|(_, order)| order.bytes()).sum();
        shown.pop();
        for (_, order) in shown {
            if bytes <= most_bytes {
                return;
            }
            bytes -= order.bytes();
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
        let picture = fetch(&order.address).and_then(|bytes| decode(&bytes, order.size));
        open(shelf).put(&order, picture);
    }
}

fn decode(bytes: &[u8], size: u32) -> Option<Vec<u8>> {
    raster_rgba_cover(bytes, size, ImageLimits::new())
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
