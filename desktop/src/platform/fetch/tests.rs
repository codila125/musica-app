use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::thread::{self, JoinHandle};

use super::*;

/// Answers one request on this computer and reports the header lines it saw.
fn serve_once(answer: &'static str) -> (String, JoinHandle<Vec<String>>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let url = format!("http://{}/song", listener.local_addr().expect("bound"));
    let server = thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("one client");
        let lines = BufReader::new(stream.try_clone().expect("cloned"))
            .lines()
            .map(|line| line.expect("readable"))
            .take_while(|line| !line.is_empty())
            .collect();
        stream.write_all(answer.as_bytes()).expect("answered");
        lines
    });
    (url, server)
}

fn request(url: &str) -> HttpRequest<'_> {
    HttpRequest {
        url,
        headers: &[("Lrclib-Client", "Musica")],
        timeout: Timeout::Whole(Duration::from_secs(5)),
    }
}

#[test]
fn reads_status_type_length_and_body() {
    // Given a server with a short answer
    let (url, server) = serve_once(
        "HTTP/1.1 404 Not Found\r\nContent-Type: Text/Plain\r\nContent-Length: 4\r\nConnection: close\r\n\r\ngone",
    );

    // When it is asked
    let mut response = UreqFetch.get(request(&url)).expect("answered");

    // Then the answer arrives whole, whatever its status
    let mut body = String::new();
    response.body.read_to_string(&mut body).expect("readable");
    assert_eq!(
        (
            response.status,
            response.content_type.as_str(),
            response.length
        ),
        (404, "text/plain", Some(4))
    );
    assert_eq!(body, "gone");
    let lines = server.join().expect("served");
    assert!(
        lines
            .iter()
            .any(|line| line.eq_ignore_ascii_case("Lrclib-Client: Musica"))
    );
}

#[test]
fn reports_a_server_that_is_not_there() {
    // Given a port nothing listens on
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let url = format!("http://{}/", listener.local_addr().expect("bound"));
    drop(listener);

    // When it is asked
    let response = UreqFetch.get(request(&url));

    // Then it is unreachable
    assert_eq!(response.err(), Some(Unreachable));
}

#[test]
fn decodes_what_it_encodes() {
    // Given text with spaces, signs and accents
    let text = "Rós & 100% + more";

    // When it is encoded and decoded
    let encoded = percent_encode(text.as_bytes());

    // Then nothing is lost
    assert_eq!(encoded, "R%C3%B3s%20%26%20100%25%20%2B%20more");
    assert_eq!(percent_decode(&encoded), text.as_bytes());
}

#[test]
fn leaves_a_percent_sign_that_starts_no_code() {
    // Given text where the percent sign is only a percent sign
    let texts = ["100%.mp3", "%+1", "50%"];

    // When it is decoded
    let decoded = texts.map(percent_decode);

    // Then nothing changes
    assert_eq!(decoded, texts.map(|text| text.as_bytes().to_vec()));
}
