//! Whether a newer Musica can be had, asked only when the listener wants to know.

pub mod release;
mod view;

use std::sync::Arc;

use release::{Install, Version, newer_release};
use rune::{CopyError, LiveRegion, Tx};

use crate::state::State;
use crate::ui::notice::Notice;

/// What the last check found.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum UpdateStatus {
    #[default]
    Unchecked,
    Checking,
    UpToDate,
    Available {
        version: Version,
        install: Install,
    },
    Failed,
}

impl UpdateStatus {
    /// What the version row and a screen reader say about it.
    fn words(self) -> Option<String> {
        match self {
            Self::Unchecked => None,
            Self::Checking => Some("Checking…".to_owned()),
            Self::UpToDate => Some("Up to date".to_owned()),
            Self::Available { version, .. } => Some(format!("Version {version} is available")),
            Self::Failed => Some("Couldn’t check for updates. Try again.".to_owned()),
        }
    }
}

impl State {
    /// Asks the tap what Homebrew would install, unless that is being asked already.
    pub fn check_for_updates(&mut self) {
        if self.update == UpdateStatus::Checking {
            return;
        }
        self.update = UpdateStatus::Checking;
        let fetch = Arc::clone(&self.services.fetch);
        self.executor.run(
            move || {
                let install = Install::running();
                match newer_release(fetch.as_ref(), install) {
                    Ok(Some(version)) => UpdateStatus::Available { version, install },
                    Ok(None) => UpdateStatus::UpToDate,
                    Err(_) => UpdateStatus::Failed,
                }
            },
            Self::finish_check,
        );
    }

    fn finish_check(&mut self, found: UpdateStatus, tx: &mut Tx) {
        self.update = found;
        if let Some(words) = found.words() {
            tx.announce(words, LiveRegion::Polite);
        }
    }

    /// Puts the upgrade command on the clipboard. Running it is left to the listener.
    fn copy_update_command(install: Install, tx: &mut Tx) {
        tx.copy_then(install.command(), Self::tell_of_copy);
    }

    fn tell_of_copy(&mut self, copied: Result<(), CopyError>, tx: &mut Tx) {
        match copied {
            Ok(()) => {
                let notice = Notice::done("Command copied")
                    .message("Paste it in the terminal, then restart Musica.");
                self.notices.show(notice, tx);
            }
            Err(error) => {
                log::warn!("the upgrade command was not copied: {error}");
                self.notify_failure("Couldn’t copy the command", tx);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use rune::{Env, Runtime, el};

    use super::*;
    use crate::platform::fetch::testing::Answer;
    use crate::state::testing::Bench;

    fn newer() -> Answer {
        Answer::text("  version \"999.0.0\"\n")
    }

    #[test]
    fn asks_nothing_until_it_is_told_to() {
        // Given a running app
        let mut bench = Bench::new();

        // When it settles down
        bench.settle();

        // Then no version was asked for
        assert_eq!(bench.state.update, UpdateStatus::Unchecked);
        assert_eq!(bench.requested(), Vec::<String>::new());
    }

    #[test]
    fn finds_a_newer_version_for_the_way_it_was_installed() {
        // Given a tap with a newer version
        let mut bench = Bench::new();
        bench.serve(newer());

        // When a check has finished
        bench.state.check_for_updates();
        bench.settle();

        // Then that version is offered
        let expected = UpdateStatus::Available {
            version: Version::parse("999.0.0").expect("a version"),
            install: Install::running(),
        };
        assert_eq!(bench.state.update, expected);
        assert_eq!(bench.requested(), [Install::running().address()]);
    }

    #[test]
    fn does_not_check_twice_at_once() {
        // Given a check on its way
        let mut bench = Bench::new();
        bench.serve(newer());
        bench.state.check_for_updates();

        // When another one is asked for
        bench.state.check_for_updates();
        bench.settle();

        // Then the tap was asked once
        assert_eq!(bench.requested().len(), 1);
    }

    #[test]
    fn can_be_tried_again_after_a_failure() {
        // Given a check that nothing answered
        let mut bench = Bench::new();
        bench.state.check_for_updates();
        bench.settle();
        assert_eq!(bench.state.update, UpdateStatus::Failed);

        // When it is tried again with the network back
        bench.serve(newer());
        bench.state.check_for_updates();
        bench.settle();

        // Then the newer version is found
        assert!(matches!(bench.state.update, UpdateStatus::Available { .. }));
    }

    #[test]
    fn tells_a_screen_reader_what_a_check_found() {
        // Given a window that is checking
        let bench = Bench::new();
        let mut window = Runtime::new(bench.state, |_, _| el(), (100.0, 100.0), Env::default());

        // When the check finds nothing newer
        window.update(|state, tx| state.finish_check(UpdateStatus::UpToDate, tx));

        // Then the answer is said
        assert_eq!(
            window.take_announcements(),
            [("Up to date".to_owned(), LiveRegion::Polite)]
        );
    }
}
