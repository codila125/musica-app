//! Whether each signed-in server still lets us in, and how much it holds.

use rune::Tx;

use crate::music::SourceKind;
use crate::servers::{ConnectError, Connection};
use crate::sign_in::server_name;
use crate::state::State;
use crate::ui::notice::Notice;
use crate::ui::picture_files::Glyph;

/// Tries a kept login and counts the library. Blocks.
pub type Checker = fn(&Connection) -> Result<usize, ConnectError>;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ServerCheck {
    Checking,
    /// Holds this many songs.
    Ready(usize),
    Failed(ConnectError),
}

impl State {
    /// Signs in again with the kept logins, as the launch does.
    pub fn check_servers(&mut self) {
        let check = self.settings.check;
        let connections: Vec<(SourceKind, Connection)> = self
            .sources
            .servers()
            .map(|server| (server.source.kind(), server.connection.clone()))
            .collect();
        for (kind, connection) in connections {
            self.settings.servers.insert(kind, ServerCheck::Checking);
            let tried = connection.clone();
            self.executor.run(
                move || check(&tried),
                move |state, answer, tx| state.server_checked((kind, &connection), answer, tx),
            );
        }
    }

    fn server_checked(
        &mut self,
        (kind, connection): (SourceKind, &Connection),
        answer: Result<usize, ConnectError>,
        tx: &mut Tx,
    ) {
        // The listener may have signed out or in again while the server took its time.
        let is_current = self
            .sources
            .server(kind)
            .is_some_and(|server| server.connection == *connection);
        if !is_current {
            return;
        }
        let check = match answer {
            Ok(count) => ServerCheck::Ready(count),
            Err(error) => {
                if error == ConnectError::InvalidSession {
                    self.tell_login_stopped_working(kind, tx);
                }
                ServerCheck::Failed(error)
            }
        };
        self.settings.servers.insert(kind, check);
    }

    fn tell_login_stopped_working(&mut self, kind: SourceKind, tx: &mut Tx) {
        let title = format!("Your {} login no longer works", server_name(kind));
        let notice =
            Notice::new(Glyph::Error, title).action("Sign in", move |state: &mut Self, _| {
                state.open_sign_in(kind);
            });
        self.notices.show(notice, tx);
    }

    pub fn sign_out(&mut self, kind: SourceKind) {
        self.settings.dialog = None;
        self.settings.servers.remove(&kind);
        self.remove_server(kind);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::testing::{Bench, jellyfin};

    fn launched(check: Checker) -> Bench {
        let mut bench = Bench::new();
        bench.state.add_server(jellyfin());
        let mut bench = bench.relaunch();
        bench.state.settings.check = check;
        bench.state.open_sources();
        bench.settle();
        bench
    }

    fn check_of(bench: &Bench) -> Option<&ServerCheck> {
        bench.state.settings.servers.get(&SourceKind::Jellyfin)
    }

    #[test]
    fn counts_each_server_at_launch() {
        // Given a kept login that still works
        let check: Checker = |_| Ok(12);

        // When the app starts
        let bench = launched(check);

        // Then its songs are counted
        assert_eq!(check_of(&bench), Some(&ServerCheck::Ready(12)));
        assert!(bench.state.notices.current().is_none());
    }

    #[test]
    fn tells_the_listener_when_a_login_stops_working() {
        // Given a kept login the server turns down
        let check: Checker = |_| Err(ConnectError::InvalidSession);

        // When the app starts
        let bench = launched(check);

        // Then a notice says so
        let title = bench.state.notices.current().map(|notice| &notice.title);
        assert_eq!(
            title.map(String::as_str),
            Some("Your Jellyfin login no longer works")
        );
    }

    #[test]
    fn stays_quiet_when_the_server_is_only_away() {
        // Given a server that does not answer
        let check: Checker = |_| Err(ConnectError::Unreachable);

        // When the app starts
        let bench = launched(check);

        // Then the login is kept and nothing interrupts
        assert!(bench.state.notices.current().is_none());
        assert!(bench.state.sources.server(SourceKind::Jellyfin).is_some());
    }

    #[test]
    fn forgets_a_server_on_signing_out() {
        // Given a signed-in server
        let mut bench = launched(|_| Ok(1));

        // When the listener signs out
        bench.state.sign_out(SourceKind::Jellyfin);
        bench.settle();

        // Then it and its count are gone
        assert!(bench.state.sources.server(SourceKind::Jellyfin).is_none());
        assert_eq!(check_of(&bench), None);
    }
}
