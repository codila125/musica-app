//! Prints Musica's own messages for whoever starts it from a terminal.

use std::io::{Write, stderr};

use log::{LevelFilter, Log, Metadata, Record};

#[derive(Debug)]
struct Logger;

/// Other crates stay silent: what they log can hold addresses, and those can carry a login.
fn is_ours(target: &str) -> bool {
    target.split("::").next() == Some(env!("CARGO_CRATE_NAME"))
}

impl Log for Logger {
    fn enabled(&self, metadata: &Metadata<'_>) -> bool {
        is_ours(metadata.target())
    }

    fn log(&self, record: &Record<'_>) {
        if self.enabled(record.metadata()) {
            // Without a terminal there is nobody to tell.
            writeln!(stderr(), "{}: {}", record.level(), record.args()).unwrap_or_default();
        }
    }

    fn flush(&self) {}
}

/// Starts printing. Debug builds also say what is only of interest while working on the app.
pub fn install() {
    let level = if cfg!(debug_assertions) {
        LevelFilter::Debug
    } else {
        LevelFilter::Warn
    };
    if log::set_logger(&Logger).is_ok() {
        log::set_max_level(level);
    }
}

#[cfg(test)]
mod tests {
    use super::is_ours;

    #[test]
    fn prints_only_what_the_app_itself_says() {
        // Given messages from the app and from a library that logs addresses
        let targets = [
            "musica_desktop::servers",
            "ureq::unversioned",
            "musica_desktop_other",
        ];

        // When they arrive
        let printed = targets.map(is_ours);

        // Then only the app's own is printed
        assert_eq!(printed, [true, false, false]);
    }
}
