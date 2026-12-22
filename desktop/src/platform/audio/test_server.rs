//! A small server on this computer, with the good and bad habits of real ones.

use std::io::{self, BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Behavior {
    /// Starts anywhere, says how long the track is.
    Ranges,
    /// Neither says how long the track is nor starts anywhere but at the beginning.
    Endless,
    /// Hangs up halfway through the first answer.
    DropsWithRanges,
    DropsWithoutRanges,
    PromisesTooMuch,
    NotFound,
    /// Sends half and then nothing, without hanging up.
    Stalls,
}

pub struct TestServer {
    address: SocketAddr,
    requests: Arc<AtomicUsize>,
    is_stopping: Arc<AtomicBool>,
}

impl TestServer {
    pub fn start(track: Vec<u8>, behavior: Behavior) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let server = Self {
            address: listener.local_addr().unwrap(),
            requests: Arc::default(),
            is_stopping: Arc::default(),
        };
        let requests = Arc::clone(&server.requests);
        let host = Host {
            track: track.into(),
            behavior,
            is_stopping: Arc::clone(&server.is_stopping),
        };
        thread::spawn(move || {
            let streams = listener.incoming().map_while(Result::ok);
            for stream in streams.take_while(|_| !host.is_stopping.load(Ordering::Acquire)) {
                let is_first = requests.fetch_add(1, Ordering::AcqRel) == 0;
                let host = host.clone();
                thread::spawn(move || host.serve(stream, is_first));
            }
        });
        server
    }

    pub fn address(&self) -> String {
        format!("http://{}/stream?token=secret", self.address)
    }

    pub fn requests(&self) -> usize {
        self.requests.load(Ordering::Acquire)
    }
}

impl Drop for TestServer {
    fn drop(&mut self) {
        self.is_stopping.store(true, Ordering::Release);
        drop(TcpStream::connect(self.address));
    }
}

fn requested_start(stream: &TcpStream) -> usize {
    BufReader::new(stream)
        .lines()
        .map_while(Result::ok)
        .take_while(|line| !line.is_empty())
        .filter_map(|line| {
            let line = line.to_ascii_lowercase();
            line.strip_prefix("range: bytes=")?
                .strip_suffix('-')?
                .parse()
                .ok()
        })
        .last()
        .unwrap_or(0)
}

#[derive(Clone)]
struct Host {
    track: Arc<[u8]>,
    behavior: Behavior,
    is_stopping: Arc<AtomicBool>,
}

impl Host {
    fn serve(&self, mut stream: TcpStream, is_first: bool) {
        let from = requested_start(&stream);
        // The other side hangs up whenever it has heard enough, so this may fail.
        drop(self.answer(&mut stream, from, is_first));
        while self.behavior == Behavior::Stalls && !self.is_stopping.load(Ordering::Acquire) {
            thread::sleep(Duration::from_millis(10));
        }
    }

    fn answer(&self, stream: &mut TcpStream, from: usize, is_first: bool) -> io::Result<()> {
        let size = self.track.len();
        let has_ranges = matches!(self.behavior, Behavior::Ranges | Behavior::DropsWithRanges);
        let from = if has_ranges { from.min(size) } else { 0 };
        let rest = &self.track[from..];
        let length = rest.len();
        let head = match self.behavior {
            Behavior::NotFound => "404 Not Found\r\nContent-Length: 0".to_owned(),
            Behavior::Endless => "200 OK".to_owned(),
            Behavior::PromisesTooMuch => format!("200 OK\r\nContent-Length: {}", length + 5_000),
            Behavior::Ranges | Behavior::DropsWithRanges => format!(
                "206 Partial Content\r\nContent-Length: {length}\r\n\
                 Content-Range: bytes {from}-{}/{size}",
                size - 1
            ),
            Behavior::DropsWithoutRanges | Behavior::Stalls => {
                format!("200 OK\r\nContent-Length: {length}")
            }
        };
        write!(stream, "HTTP/1.1 {head}\r\nConnection: close\r\n\r\n")?;
        let sent = match self.behavior {
            Behavior::NotFound => 0,
            Behavior::Stalls => length / 2,
            Behavior::DropsWithRanges | Behavior::DropsWithoutRanges if is_first => length / 2,
            _ => length,
        };
        stream.write_all(&rest[..sent])
    }
}
