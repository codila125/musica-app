//! A network that answers from a list, for tests of everything that reads it.

use std::collections::VecDeque;
use std::io::Cursor;
use std::sync::{Mutex, MutexGuard, PoisonError};

use super::{Fetch, HttpRequest, HttpResponse, Unreachable};

#[derive(Clone, Debug)]
pub struct Answer {
    pub status: u16,
    pub content_type: &'static str,
    pub body: Vec<u8>,
    /// What the server claims the body's size is.
    pub length: Option<u64>,
}

impl Answer {
    pub fn audio(body: &[u8]) -> Self {
        Self {
            status: 200,
            content_type: "audio/mpeg",
            body: body.to_vec(),
            length: Some(body.len() as u64),
        }
    }

    pub fn json(body: &str) -> Self {
        Self {
            content_type: "application/json",
            ..Self::audio(body.as_bytes())
        }
    }

    pub fn text(body: &str) -> Self {
        Self {
            content_type: "text/plain",
            ..Self::audio(body.as_bytes())
        }
    }

    pub fn status(status: u16) -> Self {
        Self {
            status,
            ..Self::audio(b"")
        }
    }
}

/// An address and the headers sent to it.
type Sent = (String, Vec<(String, String)>);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Gives its answers in order; with none left, nothing answers.
#[derive(Debug, Default)]
pub struct FakeFetch {
    answers: Mutex<VecDeque<Answer>>,
    requests: Mutex<Vec<Sent>>,
}

impl FakeFetch {
    pub fn new(answers: impl IntoIterator<Item = Answer>) -> Self {
        Self {
            answers: Mutex::new(answers.into_iter().collect()),
            requests: Mutex::default(),
        }
    }

    pub fn answer_next(&self, answer: Answer) {
        lock(&self.answers).push_back(answer);
    }

    pub fn urls(&self) -> Vec<String> {
        let requests = lock(&self.requests);
        requests.iter().map(|(url, _)| url.clone()).collect()
    }

    pub fn headers(&self) -> Vec<(String, String)> {
        let requests = lock(&self.requests);
        requests
            .iter()
            .flat_map(|(_, headers)| headers.clone())
            .collect()
    }
}

impl Fetch for FakeFetch {
    fn get(&self, request: HttpRequest<'_>) -> Result<HttpResponse, Unreachable> {
        let headers = request
            .headers
            .iter()
            .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
            .collect();
        lock(&self.requests).push((request.url.to_owned(), headers));
        let answer = lock(&self.answers).pop_front();
        let answer = answer.ok_or(Unreachable)?;
        Ok(HttpResponse {
            status: answer.status,
            content_type: answer.content_type.to_owned(),
            length: answer.length,
            body: Box::new(Cursor::new(answer.body)),
        })
    }
}
