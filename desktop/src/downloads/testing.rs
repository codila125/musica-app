use std::sync::Arc;

use super::Downloads;
use crate::music::Track;
use crate::platform::fetch::testing::{Answer, FakeFetch};
use crate::platform::keychain::Keychain;
use crate::platform::paths::{Paths, TestFolder};

pub fn jellyfin_track() -> Track {
    let login = "ApiKey=jellyfin-secret";
    Track {
        id: "jellyfin-1".to_owned(),
        uri: format!("https://jelly.example.com/Audio/1/stream?static=true&{login}&deviceId=d1"),
        artwork_url: Some(format!(
            "https://jelly.example.com/Items/1/Images/Primary?fillHeight=88&{login}"
        )),
        lyrics_uri: Some(format!("https://jelly.example.com/Audio/1/Lyrics?{login}")),
        title: "Jellyfin song".to_owned(),
        duration_ms: 1,
        ..Track::default()
    }
}

pub fn subsonic_track() -> Track {
    let login = "u=sam&t=subsonic-secret&s=salt-secret&v=1.16.1";
    Track {
        id: "subsonic-1".to_owned(),
        uri: format!("https://sonic.example.com/rest/stream.view?id=1&{login}"),
        title: "Subsonic song".to_owned(),
        duration_ms: 1,
        ..Track::default()
    }
}

pub struct Setup {
    pub folder: TestFolder,
    pub fetch: Arc<FakeFetch>,
    pub secrets: Arc<Keychain>,
    pub downloads: Downloads,
}

impl Setup {
    pub fn new(answers: impl IntoIterator<Item = Answer>) -> Self {
        let folder = TestFolder::new();
        let fetch = Arc::new(FakeFetch::new(answers));
        let secrets = Arc::new(Keychain::memory());
        let downloads = Downloads::new(
            &Paths::under(folder.path()),
            Arc::<FakeFetch>::clone(&fetch),
            Arc::<Keychain>::clone(&secrets),
        );
        Self {
            folder,
            fetch,
            secrets,
            downloads,
        }
    }

    /// The same folders, as after a relaunch.
    pub fn relaunched(&self) -> Downloads {
        Downloads::new(
            &Paths::under(self.folder.path()),
            Arc::<FakeFetch>::clone(&self.fetch),
            Arc::<Keychain>::clone(&self.secrets),
        )
    }

    pub fn manifest_text(&self) -> String {
        let path = Paths::under(self.folder.path()).data.join("downloads.json");
        std::fs::read_to_string(path).expect("the manifest was written")
    }
}
