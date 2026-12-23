//! When Musica stops unexpectedly it writes down why, and offers that the next time it starts.

pub mod redact;
pub mod view;

use std::backtrace::Backtrace;
use std::io;
use std::panic::PanicHookInfo;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use rune::Tx;

use crate::platform::fetch::percent_encode;
use crate::platform::paths::{remove_if_present, write_atomic};
use crate::state::State;
use redact::{Person, redact};

const FILE_NAME: &str = "crash-report.txt";
const ISSUE_PAGE: &str = "https://github.com/codila125/musica-app/issues/new";
/// GitHub refuses longer addresses.
const LONGEST_ISSUE_ADDRESS: usize = 7000;
const SHORTENED: &str = "\n(shortened: copy the whole report from Musica)";
const VERSION: &str = env!("CARGO_PKG_VERSION");

/// The report of the run before, while the listener decides what to do with it.
#[derive(Debug, Default)]
pub struct CrashReport {
    pub found: Option<String>,
    pub is_text_shown: bool,
}

/// What a report says.
#[derive(Debug)]
pub struct Details<'a> {
    pub error: &'a str,
    pub at_seconds: u64,
    pub system: &'a str,
    pub stack: &'a str,
}

pub fn build_report(details: &Details<'_>, person: &Person) -> String {
    let Details {
        error,
        at_seconds,
        system,
        stack,
    } = details;
    let report = format!(
        "Musica error report\n\nError: {error}\nTime: {}\nApp version: {VERSION}\nOS: {system}\n\n\
         Stack:\n{stack}",
        utc_time(*at_seconds)
    );
    redact(&person.anonymise(&report))
}

/// `seconds` since 1970 as a date and time, after Howard Hinnant's `civil_from_days`.
fn utc_time(seconds: u64) -> String {
    let (days, of_day) = (seconds / 86_400, seconds % 86_400);
    let days = days + 719_468;
    let era = days / 146_097;
    let of_era = days % 146_097;
    let year_of_era = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted_month = (5 * of_year + 2) / 153;
    let day = of_year - (153 * shifted_month + 2) / 5 + 1;
    let month = if shifted_month < 10 {
        shifted_month + 3
    } else {
        shifted_month - 9
    };
    let year = year_of_era + era * 400 + u64::from(month <= 2);
    let (hour, minute, second) = (of_day / 3600, of_day / 60 % 60, of_day % 60);
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

/// The system's name and version, as far as it says.
fn system_name() -> String {
    let release = std::fs::read_to_string("/System/Library/CoreServices/SystemVersion.plist")
        .ok()
        .and_then(|text| {
            let after = text.split_once("<key>ProductVersion</key>")?.1;
            let value = after.split_once("<string>")?.1.split_once("</string>")?.0;
            Some(format!("macOS {value}"))
        })
        .or_else(|| {
            let text = std::fs::read_to_string("/etc/os-release").ok()?;
            let name = text
                .lines()
                .find_map(|line| line.strip_prefix("PRETTY_NAME="))?;
            Some(name.trim_matches('"').to_owned())
        })
        .unwrap_or_else(|| std::env::consts::OS.to_owned());
    format!("{release} {}", std::env::consts::ARCH)
}

fn describe(info: &PanicHookInfo<'_>) -> String {
    let payload = info.payload();
    let message = payload
        .downcast_ref::<&str>()
        .copied()
        .or_else(|| payload.downcast_ref::<String>().map(String::as_str))
        .unwrap_or("no message");
    match info.location() {
        Some(place) => format!("{message} ({}:{})", place.file(), place.line()),
        None => message.to_owned(),
    }
}

/// From now on a crash leaves its report in `folder`.
pub fn install(folder: &Path) {
    let path = folder.join(FILE_NAME);
    #[cfg(debug_assertions)]
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let at_seconds = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |elapsed| elapsed.as_secs());
        let details = Details {
            error: &describe(info),
            at_seconds,
            system: &system_name(),
            stack: &Backtrace::force_capture().to_string(),
        };
        let report = build_report(&details, &Person::current());
        if let Err(error) = write_atomic(&path, report.as_bytes()) {
            log::error!("the crash report could not be written: {error}");
        }
        #[cfg(debug_assertions)]
        previous(info);
    }));
}

fn read(path: &Path) -> Option<String> {
    match std::fs::read_to_string(path) {
        Ok(report) => Some(report),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => {
            log::warn!("the last crash report cannot be read: {error}");
            None
        }
    }
}

/// The page that opens a new issue with the report already filled in.
pub fn issue_address(report: &str) -> String {
    let title = percent_encode(format!("Musica error report {VERSION}").as_bytes());
    let start = format!("{ISSUE_PAGE}?title={title}&body=");
    let room = LONGEST_ISSUE_ADDRESS - start.len();
    let body = percent_encode(report.as_bytes());
    if body.len() <= room {
        return start + &body;
    }
    let note = percent_encode(SHORTENED.as_bytes());
    let mut kept = String::new();
    for character in report.chars() {
        let next = percent_encode(character.encode_utf8(&mut [0; 4]).as_bytes());
        if kept.len() + next.len() + note.len() > room {
            break;
        }
        kept.push_str(&next);
    }
    start + &kept + &note
}

impl State {
    fn crash_report_path(&self) -> PathBuf {
        self.services.data_folder.join(FILE_NAME)
    }

    /// Looks for a report left by the run before. Call once at launch.
    pub fn load_crash_report(&mut self) {
        let path = self.crash_report_path();
        self.executor.run(
            move || read(&path),
            |state, found, _| state.crash_report.found = found,
        );
    }

    /// Closes the offer and throws the report away.
    pub fn dismiss_crash_report(&mut self) {
        self.crash_report = CrashReport::default();
        let path = self.crash_report_path();
        self.executor.run(
            move || remove_if_present(&path),
            |_, removed, _| {
                if let Err(error) = removed {
                    log::warn!("the crash report was not removed: {error}");
                }
            },
        );
    }

    pub fn copy_crash_report(&mut self, tx: &mut Tx) {
        if let Some(report) = &self.crash_report.found {
            tx.copy(report.clone());
        }
    }

    /// Only ever called by the listener's own press.
    pub fn open_crash_issue(&mut self, tx: &mut Tx) {
        let Some(report) = &self.crash_report.found else {
            return;
        };
        if let Err(error) = tx.open_url_redacted(&issue_address(report)) {
            log::warn!("the issue page did not open: {error}");
            self.notify_failure("Couldn’t open your browser", tx);
        }
    }
}

#[cfg(test)]
mod tests;
