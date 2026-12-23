//! The places music can come from right now, and the one the listener picked.

use std::sync::Arc;

use rune::Tx;

use crate::local_library::LocalLibrary;
use crate::music::{MusicSource, SourceKind};
use crate::platform::keychain::{SecretError, SecretStore};
use crate::servers::Connection;
use crate::state::State;
use crate::state::paged_list::Restart;

/// The order sources are offered in, and picked in when the last choice is gone.
const EVERY_SOURCE: [SourceKind; 3] = [
    SourceKind::Local,
    SourceKind::Jellyfin,
    SourceKind::Subsonic,
];

/// A server the listener is signed in to.
#[derive(Clone, Debug)]
pub struct Server {
    pub connection: Connection,
    /// Kept as one value because it remembers recent answers.
    pub source: Arc<dyn MusicSource>,
}

#[derive(Debug, Default)]
pub struct Sources {
    local: Option<Arc<dyn MusicSource>>,
    jellyfin: Option<Server>,
    subsonic: Option<Server>,
    active: Option<SourceKind>,
    /// Counts changes, so answers for the source before are dropped.
    generation: u32,
    /// Whether the saved logins were read, so it is known if there is any music.
    is_settled: bool,
}

/// The name a server's login is kept under in the keychain.
const fn secret_key(kind: SourceKind) -> Option<&'static str> {
    match kind {
        SourceKind::Local => None,
        SourceKind::Jellyfin => Some("jellyfin.connection"),
        SourceKind::Subsonic => Some("subsonic.connection"),
    }
}

fn read_login(secrets: &dyn SecretStore, kind: SourceKind) -> Option<Connection> {
    let saved = secrets.read(secret_key(kind)?).unwrap_or_else(|error| {
        log::warn!("could not read a saved login: {error}");
        None
    })?;
    // The cause can quote the login, so it is not logged.
    let connection = serde_json::from_str(&saved).ok();
    if connection.is_none() {
        log::warn!("a saved login is unreadable; sign in again");
    }
    connection
}

impl Sources {
    pub fn active(&self) -> Option<Arc<dyn MusicSource>> {
        self.get(self.active?)
    }

    pub const fn active_kind(&self) -> Option<SourceKind> {
        self.active
    }

    pub const fn generation(&self) -> u32 {
        self.generation
    }

    pub const fn is_settled(&self) -> bool {
        self.is_settled
    }

    /// Looks as if a source were open, for pictures of the app.
    #[cfg(debug_assertions)]
    pub const fn pretend(&mut self, kind: Option<SourceKind>) {
        self.active = kind;
        self.is_settled = true;
    }

    pub fn get(&self, kind: SourceKind) -> Option<Arc<dyn MusicSource>> {
        match kind {
            SourceKind::Local => self.local.clone(),
            _ => self.server(kind).map(|server| Arc::clone(&server.source)),
        }
    }

    pub const fn server(&self, kind: SourceKind) -> Option<&Server> {
        match kind {
            SourceKind::Local => None,
            SourceKind::Jellyfin => self.jellyfin.as_ref(),
            SourceKind::Subsonic => self.subsonic.as_ref(),
        }
    }

    pub fn servers(&self) -> impl Iterator<Item = &Server> {
        self.jellyfin.iter().chain(&self.subsonic)
    }

    pub fn available(&self) -> Vec<SourceKind> {
        EVERY_SOURCE
            .into_iter()
            .filter(|&kind| self.get(kind).is_some())
            .collect()
    }

    /// Opens a source without signing in.
    #[cfg(test)]
    pub fn open(&mut self, connection: Connection, source: Arc<dyn MusicSource>) {
        self.active = Some(source.kind());
        self.is_settled = true;
        self.put(Server { connection, source });
    }

    fn put(&mut self, server: Server) {
        match server.source.kind() {
            SourceKind::Local => self.local = Some(server.source),
            SourceKind::Jellyfin => self.jellyfin = Some(server),
            SourceKind::Subsonic => self.subsonic = Some(server),
        }
    }

    fn take_away(&mut self, kind: SourceKind) {
        match kind {
            SourceKind::Local => self.local = None,
            SourceKind::Jellyfin => self.jellyfin = None,
            SourceKind::Subsonic => self.subsonic = None,
        }
    }
}

impl State {
    /// Reads the saved logins, then opens the source used last. Call once at launch.
    pub fn open_sources(&mut self) {
        self.sources.local = self.local_source();
        let secrets = Arc::clone(&self.services.secrets);
        let read = move || {
            [SourceKind::Jellyfin, SourceKind::Subsonic]
                .into_iter()
                .filter_map(|kind| read_login(&*secrets, kind))
                .collect::<Vec<_>>()
        };
        self.executor.run(read, |state, connections, _| {
            for connection in connections {
                let source = connection.source();
                state.sources.put(Server { connection, source });
            }
            state.settle_source();
            state.check_servers();
        });
    }

    /// Adds a server the listener just signed in to, keeps the login, and switches to it.
    pub fn add_server(&mut self, connection: Connection) {
        let source = connection.source();
        let kind = source.kind();
        // The cause can quote the login, so it is not logged.
        if let Ok(text) = serde_json::to_string(&connection) {
            let secrets = Arc::clone(&self.services.secrets);
            self.executor.run(
                move || secret_key(kind).map(|key| secrets.write(key, &text)),
                Self::check_login_change,
            );
        } else {
            log::error!("a login could not be written as text");
        }
        self.sources.put(Server { connection, source });
        self.choose(kind);
    }

    /// Signs out of a server and forgets the login.
    pub fn remove_server(&mut self, kind: SourceKind) {
        let secrets = Arc::clone(&self.services.secrets);
        self.executor.run(
            move || secret_key(kind).map(|key| secrets.delete(key)),
            Self::check_login_change,
        );
        self.forget_saved_logins(kind);
        self.sources.take_away(kind);
        self.settle_source();
    }

    /// Songs saved from a server carry its login in their addresses.
    fn forget_saved_logins(&mut self, kind: SourceKind) {
        let mut servers = self.sources.servers();
        let Some(server) = servers.find(|server| server.source.kind() == kind) else {
            return;
        };
        let connection = server.connection.clone();
        drop(servers);
        let downloads = Arc::clone(&self.services.downloads);
        self.executor.run(
            move || downloads.forget_logins(|track| connection.serves(track)),
            |state, forgotten, tx| {
                if let Err(error) = forgotten {
                    log::error!("the logins of saved songs were not forgotten: {error}");
                    state.notify_failure("Couldn’t update your saved login", tx);
                }
                state.refresh_saved();
            },
        );
    }

    fn check_login_change(&mut self, changed: Option<Result<(), SecretError>>, tx: &mut Tx) {
        if let Some(Err(error)) = changed {
            log::error!("could not change a saved login: {error}");
            self.notify_failure("Couldn’t update your saved login", tx);
        }
    }

    /// Call after the listener changed which folders hold music, once they are scanned.
    pub fn refresh_local_source(&mut self) {
        self.sources.local = self.local_source();
        // A server stays open as it is. Before the logins were read, one may still turn up.
        let is_elsewhere = self
            .sources
            .active
            .is_some_and(|kind| kind != SourceKind::Local);
        if is_elsewhere || !self.sources.is_settled {
            return;
        }
        self.leave_generation();
        let before = self.sources.generation;
        self.settle_source();
        // The same source stays open, with other songs in it.
        if self.sources.generation == before {
            self.open_afresh(Restart::Keeping);
        }
    }

    /// Switches to `kind`, which must be available, and remembers the choice.
    pub fn select_source(&mut self, kind: SourceKind) {
        if self.sources.get(kind).is_some() && self.sources.active != Some(kind) {
            self.choose(kind);
        }
    }

    /// Opens a source the listener picked, which is the one to open next time too.
    fn choose(&mut self, kind: SourceKind) {
        if self.preferences.source != Some(kind) {
            self.prefer(|preferences| preferences.source = Some(kind));
        }
        self.activate(Some(kind));
    }

    fn local_source(&self) -> Option<Arc<dyn MusicSource>> {
        let has_folders = !self.preferences.music_folders.is_empty();
        let library: Arc<dyn MusicSource> =
            Arc::<LocalLibrary>::clone(&self.services.local_library);
        has_folders.then_some(library)
    }

    /// Keeps the source in use while it lasts, else the one used last, else the first there is.
    fn settle_source(&mut self) {
        self.sources.is_settled = true;
        let available = self.sources.available();
        let wanted = [self.sources.active, self.preferences.source];
        let kept = wanted
            .into_iter()
            .flatten()
            .find(|kind| available.contains(kind));
        let next = kept.or_else(|| available.first().copied());
        if next != self.sources.active {
            self.activate(next);
        }
    }

    fn activate(&mut self, kind: Option<SourceKind>) {
        let is_first = self.sources.active.is_none();
        self.sources.active = kind;
        self.leave_generation();
        if !is_first {
            self.stop_for_new_source();
            self.covers.clear();
        }
        self.open_afresh(Restart::Clearing);
        if is_first {
            self.restore_queue();
        }
    }

    /// Answers that are on their way will be dropped, so nothing may wait for them.
    const fn leave_generation(&mut self) {
        self.sources.generation += 1;
        self.library.random.stop_waiting();
    }

    /// Loads everything that comes from the open source again.
    fn open_afresh(&mut self, restart: Restart) {
        self.load_collections();
        self.reload_pages(restart);
    }
}

#[cfg(test)]
mod tests {
    use crate::music::SourceKind;
    use crate::player::test_support::{ids, tracks};
    use crate::state::paged_list::Loading;
    use crate::state::testing::{Bench, FakeSource, jellyfin, subsonic};

    #[test]
    fn opens_the_source_used_last() {
        // Given two servers, with Subsonic picked last
        let mut bench = Bench::new();
        bench.state.add_server(jellyfin());
        bench.state.add_server(subsonic());
        bench.settle();

        // When the app is launched again
        let mut bench = bench.relaunch();
        bench.state.open_sources();
        bench.settle();

        // Then both are signed in and Subsonic is open
        let sources = &bench.state.sources;
        assert_eq!(
            sources.available(),
            [SourceKind::Jellyfin, SourceKind::Subsonic]
        );
        assert_eq!(sources.active_kind(), Some(SourceKind::Subsonic));
    }

    #[test]
    fn falls_back_to_another_source_when_the_open_one_is_removed() {
        // Given two servers with Subsonic open
        let mut bench = Bench::new();
        bench.state.add_server(jellyfin());
        bench.state.add_server(subsonic());

        // When the listener signs out of Subsonic
        bench.state.remove_server(SourceKind::Subsonic);
        bench.settle();

        // Then Jellyfin is open and the login is gone after a relaunch too
        assert_eq!(
            bench.state.sources.active_kind(),
            Some(SourceKind::Jellyfin)
        );
        let mut bench = bench.relaunch();
        bench.state.open_sources();
        bench.settle();
        assert_eq!(bench.state.sources.available(), [SourceKind::Jellyfin]);
    }

    #[test]
    fn shows_the_songs_of_the_source_that_was_picked() {
        // Given Home with the songs of one server
        let mut bench = Bench::with_source(FakeSource::with_songs(tracks(&["a"])));
        assert_eq!(ids(bench.state.home.songs()), ["a"]);

        // When the listener signs in to another, which does not answer
        bench.state.add_server(subsonic());
        bench.settle();

        // Then the songs of the one before are gone
        assert_eq!(bench.state.home.songs(), []);
    }

    #[test]
    fn reads_the_songs_again_after_the_folders_were_read_again() {
        // Given a computer whose music is open
        let mut bench = Bench::new();
        bench.state.open_sources();
        bench.settle();
        bench
            .state
            .prefer(|preferences| preferences.music_folders.push("/music".into()));
        bench.state.refresh_local_source();
        bench.settle();
        assert_eq!(bench.state.home_loading(), Loading::Idle);

        // When its folders have been read again
        bench.state.refresh_local_source();

        // Then the same source is open, and its songs load again
        assert_eq!(bench.state.sources.active_kind(), Some(SourceKind::Local));
        assert_eq!(bench.state.home_loading(), Loading::First);
    }

    #[test]
    fn waits_for_the_saved_logins_before_it_opens_local_music() {
        // Given a server that was used last, and a folder of music
        let mut bench = Bench::new();
        bench.state.add_server(jellyfin());
        bench.settle();
        let mut bench = bench.relaunch();
        bench
            .state
            .prefer(|preferences| preferences.music_folders.push("/music".into()));

        // When the folder has been read before the logins
        bench.state.refresh_local_source();
        let early = bench.state.sources.active_kind();
        bench.state.open_sources();
        bench.settle();

        // Then the server is opened, not the folder
        assert_eq!(early, None);
        let active = bench.state.sources.active_kind();
        assert_eq!(active, Some(SourceKind::Jellyfin));
    }

    #[test]
    fn leaves_the_open_server_alone_when_a_folder_was_read() {
        // Given a server that is open
        let mut bench = Bench::with_source(FakeSource::with_songs(tracks(&["a"])));
        bench
            .state
            .prefer(|preferences| preferences.music_folders.push("/music".into()));

        // When a folder of music has been read
        let before = bench.state.sources.generation();
        bench.state.refresh_local_source();

        // Then it can be picked, and the server's songs are not loaded again
        assert!(bench.state.sources.get(SourceKind::Local).is_some());
        assert_eq!(bench.state.sources.generation(), before);
    }

    #[test]
    fn has_no_source_before_one_is_added() {
        // Given a first launch
        let mut bench = Bench::new();

        // When the sources are opened
        bench.state.open_sources();
        bench.settle();

        // Then there is none
        assert!(bench.state.sources.active().is_none());
    }
}
