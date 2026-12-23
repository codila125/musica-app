//! A canned-reply HTTP listener on this computer, for tests only.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

/// What the server answers with.
#[derive(Debug)]
pub struct Canned {
    status: u16,
    body: String,
    delay: Duration,
    location: Option<&'static str>,
}

impl Canned {
    pub fn new(status: u16, body: impl Into<String>) -> Self {
        Self {
            status,
            body: body.into(),
            delay: Duration::ZERO,
            location: None,
        }
    }

    pub const fn leading_to(mut self, location: &'static str) -> Self {
        self.location = Some(location);
        self
    }

    pub fn after(mut self, delay: Duration) -> Self {
        self.delay = delay;
        self
    }
}

/// A request as the server received it.
#[derive(Clone, Debug, Default)]
pub struct Seen {
    pub method: String,
    /// The path and query.
    pub target: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
}

impl Seen {
    pub fn path(&self) -> &str {
        self.target.split('?').next().unwrap_or_default()
    }

    pub fn query(&self, name: &str) -> Option<String> {
        let (_, query) = self.target.split_once('?')?;
        url::form_urlencoded::parse(query.as_bytes())
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
    }

    pub fn header(&self, name: &str) -> Option<&str> {
        let found = self
            .headers
            .iter()
            .find(|(key, _)| key.eq_ignore_ascii_case(name));
        found.map(|(_, value)| value.as_str())
    }
}

type Answer = dyn Fn(&Seen) -> Canned + Send + Sync;

#[derive(Debug)]
pub struct TestServer {
    address: SocketAddr,
    requests: Arc<Mutex<Vec<Seen>>>,
    is_closing: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl TestServer {
    pub fn answering(answer: impl Fn(&Seen) -> Canned + Send + Sync + 'static) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let requests = Arc::new(Mutex::new(Vec::new()));
        let is_closing = Arc::new(AtomicBool::new(false));
        let (seen, closing) = (Arc::clone(&requests), Arc::clone(&is_closing));
        let answer: Arc<Answer> = Arc::new(answer);
        let worker = thread::spawn(move || serve(&listener, &closing, &(answer, seen)));
        Self {
            address,
            requests,
            is_closing,
            worker: Some(worker),
        }
    }

    pub fn url(&self) -> String {
        format!("http://{}", self.address)
    }

    pub fn requests(&self) -> Vec<Seen> {
        self.requests.lock().unwrap().clone()
    }
}

impl Drop for TestServer {
    fn drop(&mut self) {
        self.is_closing.store(true, Ordering::SeqCst);
        // Wakes the listener so that it notices.
        drop(TcpStream::connect(self.address));
        if let Some(worker) = self.worker.take() {
            worker.join().unwrap();
        }
    }
}

type Shared = (Arc<Answer>, Arc<Mutex<Vec<Seen>>>);

fn serve(listener: &TcpListener, closing: &AtomicBool, shared: &Shared) {
    for stream in listener.incoming() {
        if closing.load(Ordering::SeqCst) {
            return;
        }
        let (answer, seen) = (Arc::clone(&shared.0), Arc::clone(&shared.1));
        thread::spawn(move || reply(stream.unwrap(), &(answer, seen)));
    }
}

fn reply(stream: TcpStream, (answer, seen): &Shared) {
    let mut reader = BufReader::new(stream);
    let request = read_request(&mut reader);
    let canned = answer(&request);
    seen.lock().unwrap().push(request);
    thread::sleep(canned.delay);
    let location = canned
        .location
        .map_or_else(String::new, |location| format!("Location: {location}\r\n"));
    let response = format!(
        "HTTP/1.1 {} Canned\r\n{location}Content-Length: {}\r\nConnection: close\r\n\r\n{}",
        canned.status,
        canned.body.len(),
        canned.body
    );
    // A client that gave up, or stopped at its size cap, is not the test failing.
    if let Err(error) = reader.get_mut().write_all(response.as_bytes()) {
        log::debug!("the client left early: {error}");
    }
}

fn read_line(reader: &mut BufReader<TcpStream>) -> String {
    let mut line = String::new();
    reader.read_line(&mut line).unwrap();
    line.trim_end().to_owned()
}

fn read_request(reader: &mut BufReader<TcpStream>) -> Seen {
    let first = read_line(reader);
    let mut words = first.split(' ').map(str::to_owned);
    let mut request = Seen {
        method: words.next().unwrap_or_default(),
        target: words.next().unwrap_or_default(),
        ..Seen::default()
    };
    while let Some((name, value)) = read_line(reader).split_once(':') {
        request
            .headers
            .push((name.to_owned(), value.trim().to_owned()));
    }
    let length = request
        .header("content-length")
        .and_then(|n| n.parse().ok());
    let mut body = vec![0; length.unwrap_or(0)];
    reader.read_exact(&mut body).unwrap();
    request.body = String::from_utf8(body).unwrap();
    request
}
