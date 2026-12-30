//! What the Homebrew tap would install, and how that compares with the running program.

use std::io::Read as _;
use std::path::{Path, PathBuf};
use std::time::Duration;
use std::{fmt, fs};

use crate::platform::fetch::{Fetch, HttpRequest, Timeout};

const TIMEOUT: Duration = Duration::from_secs(15);
/// A cask or formula is a few lines long.
const LARGEST_FILE_BYTES: u64 = 64 * 1024;

/// How Homebrew installed Musica.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Install {
    Cask,
    Formula,
}

impl Install {
    /// `system` as [`std::env::consts::OS`] names it, `program` with its links followed.
    pub fn of(system: &str, program: &Path) -> Self {
        let is_in_cellar = program
            .components()
            .any(|part| part.as_os_str() == "Cellar");
        if system == "macos" && !is_in_cellar {
            Self::Cask
        } else {
            Self::Formula
        }
    }

    /// How the running program was installed. Reads the disk.
    pub fn running() -> Self {
        // Only picks which upgrade command to show; nothing is run or trusted because of it.
        // nosemgrep: rust.lang.security.current-exe.current-exe
        let program = std::env::current_exe().map_or_else(
            |error| {
                log::warn!("could not find the running program: {error}");
                PathBuf::new()
            },
            follow_links,
        );
        Self::of(std::env::consts::OS, &program)
    }

    /// The tap's file that says which version this install would get.
    pub const fn address(self) -> &'static str {
        match self {
            Self::Cask => {
                "https://raw.githubusercontent.com/codila125/homebrew-tap/HEAD/Casks/musica-app.rb"
            }
            Self::Formula => {
                "https://raw.githubusercontent.com/codila125/homebrew-tap/HEAD/Formula/musica-desktop.rb"
            }
        }
    }

    /// What the listener runs in a terminal to get the newer version.
    pub const fn command(self) -> &'static str {
        match self {
            Self::Cask => "brew update && brew upgrade --cask codila125/tap/musica-app",
            Self::Formula => "brew update && brew upgrade codila125/tap/musica-desktop",
        }
    }
}

/// `program` without links, or as it is when an upgrade has already removed it from the disk.
fn follow_links(program: PathBuf) -> PathBuf {
    fs::canonicalize(&program).unwrap_or_else(|error| {
        log::info!("could not follow the links to the running program: {error}");
        program
    })
}

/// A released version, ordered by its numbers.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version([u64; 3]);

impl Version {
    pub fn parse(text: &str) -> Option<Self> {
        let numbers: Result<Vec<u64>, _> = text.split('.').map(str::parse).collect();
        numbers.ok()?.try_into().ok().map(Self)
    }
}

impl fmt::Display for Version {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let [major, minor, patch] = self.0;
        write!(formatter, "{major}.{minor}.{patch}")
    }
}

/// The tap could not be asked, or what it said could not be read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CheckFailed;

/// The version in a cask's or formula's `version "1.2.3"` line.
fn version_in(file: &str) -> Option<Version> {
    let quoted = file
        .lines()
        .find_map(|line| line.trim().strip_prefix("version \""))?;
    let (version, _) = quoted.split_once('"')?;
    Version::parse(version)
}

fn read_file(fetch: &dyn Fetch, address: &str) -> Result<String, CheckFailed> {
    let response = fetch
        .get(HttpRequest {
            url: address,
            headers: &[],
            timeout: Timeout::Whole(TIMEOUT),
        })
        .map_err(|error| {
            log::warn!("could not ask for the newest version: {error}");
            CheckFailed
        })?;
    if response.status != 200 {
        log::warn!("the tap answered with status {}", response.status);
        return Err(CheckFailed);
    }
    let mut file = String::new();
    // One byte more than allowed shows that there was more.
    let mut body = response.body.take(LARGEST_FILE_BYTES + 1);
    body.read_to_string(&mut file).map_err(|error| {
        log::warn!("the tap sent a file that cannot be read: {error}");
        CheckFailed
    })?;
    if body.limit() == 0 {
        log::warn!("the tap sent a file that is too large");
        return Err(CheckFailed);
    }
    Ok(file)
}

/// The tap's version when it is newer than the running one. Blocks.
pub fn newer_release(fetch: &dyn Fetch, install: Install) -> Result<Option<Version>, CheckFailed> {
    let file = read_file(fetch, install.address())?;
    let (Some(latest), Some(running)) =
        (version_in(&file), Version::parse(env!("CARGO_PKG_VERSION")))
    else {
        log::warn!("there is no version to compare");
        return Err(CheckFailed);
    };
    Ok((latest > running).then_some(latest))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::fetch::testing::{Answer, FakeFetch};
    use crate::platform::paths::TestFolder;

    fn asked(answer: Answer) -> Result<Option<Version>, CheckFailed> {
        newer_release(&FakeFetch::new([answer]), Install::Cask)
    }

    fn make_file(version: &str) -> String {
        format!("cask \"musica-app\" do\n  version \"{version}\"\nend\n")
    }

    #[test]
    fn is_a_cask_on_a_mac_outside_the_cellar() {
        // Given the app in the Applications folder
        let program = Path::new("/Applications/Musica.app/Contents/MacOS/musica-desktop");

        // When its install is worked out
        let install = Install::of("macos", program);

        // Then Homebrew installed it as a cask
        assert_eq!(install, Install::Cask);
    }

    #[test]
    fn is_a_formula_in_the_cellar_or_on_linux() {
        // Given a Mac program in the Cellar and a Linux program
        let cellar = Path::new("/opt/homebrew/Cellar/musica-desktop/0.1.0/bin/musica-desktop");
        let linux = Path::new("/usr/bin/musica-desktop");

        // When their installs are worked out
        let installs = [Install::of("macos", cellar), Install::of("linux", linux)];

        // Then both are formula installs
        assert_eq!(installs, [Install::Formula, Install::Formula]);
    }

    #[test]
    fn finds_the_cellar_behind_a_link() {
        // Given a program in the Cellar that is started through a link
        let folder = TestFolder::new();
        let cellar = folder.path().join("Cellar");
        fs::create_dir_all(&cellar).expect("created");
        fs::write(cellar.join("program"), "").expect("written");
        let link = folder.path().join("link");
        std::os::unix::fs::symlink(cellar.join("program"), &link).expect("linked");

        // When its install is worked out
        let install = Install::of("macos", &follow_links(link));

        // Then it is a formula
        assert_eq!(install, Install::Formula);
    }

    #[test]
    fn stays_a_formula_after_an_upgrade_removed_the_running_version() {
        // Given a running program that is no longer on the disk
        let program = PathBuf::from("/nowhere/Cellar/musica-desktop/0.1.0/musica-desktop");

        // When its install is worked out
        let install = Install::of("macos", &follow_links(program));

        // Then it is still a formula
        assert_eq!(install, Install::Formula);
    }

    #[test]
    fn reads_each_install_from_its_own_file_and_upgrades_it_its_own_way() {
        // Given both ways to install
        let installs = [Install::Cask, Install::Formula];

        // When their files and commands are looked up
        let found = installs.map(|install| (install.address(), install.command()));

        // Then each has its own
        assert_eq!(
            found,
            [
                (
                    "https://raw.githubusercontent.com/codila125/homebrew-tap/HEAD/Casks/musica-app.rb",
                    "brew update && brew upgrade --cask codila125/tap/musica-app"
                ),
                (
                    "https://raw.githubusercontent.com/codila125/homebrew-tap/HEAD/Formula/musica-desktop.rb",
                    "brew update && brew upgrade codila125/tap/musica-desktop"
                ),
            ]
        );
    }

    #[test]
    fn orders_versions_by_their_numbers() {
        // Given versions whose text would sort the other way
        let [older, newer] = ["0.9.0", "0.10.0"].map(Version::parse);

        // When they are compared
        let is_newer = newer > older;

        // Then ten comes after nine
        assert!(is_newer && older.is_some());
    }

    #[test]
    fn reads_no_version_out_of_other_text() {
        // Given text that is not three numbers
        let texts = ["", "1.2", "1.2.3.4", "1.2.x"];

        // When each is read
        let versions = texts.map(Version::parse);

        // Then none is a version
        assert_eq!(versions, [None; 4]);
    }

    #[test]
    fn reports_a_newer_version() {
        // Given a tap ahead of the running program
        let answer = Answer::text(&make_file("999.1.2"));

        // When it is asked
        let found = asked(answer).expect("answered").expect("newer");

        // Then that version is reported
        assert_eq!(found.to_string(), "999.1.2");
    }

    #[test]
    fn reports_nothing_when_the_tap_is_not_ahead() {
        // Given a tap at the running version and one behind it
        let files = [env!("CARGO_PKG_VERSION"), "0.0.1"].map(make_file);

        // When each is asked
        let found = files.map(|file| asked(Answer::text(&file)));

        // Then neither has anything newer
        assert_eq!(found, [Ok(None), Ok(None)]);
    }

    #[test]
    fn fails_without_a_readable_answer() {
        // Given an error status, a file without a version and one with a broken version
        let answers = [
            Answer {
                status: 500,
                ..Answer::text(&make_file("999.0.0"))
            },
            Answer::text("cask \"musica-app\" do\nend\n"),
            Answer::text(&make_file("latest")),
        ];

        // When each is asked
        let found = answers.map(asked);

        // Then each check failed
        assert_eq!(found, [Err(CheckFailed); 3]);
    }

    #[test]
    fn fails_when_nothing_answers() {
        // Given no network
        let fetch = FakeFetch::default();

        // When the tap is asked
        let found = newer_release(&fetch, Install::Formula);

        // Then the check failed
        assert_eq!(found, Err(CheckFailed));
    }

    #[test]
    fn fails_on_an_oversized_file() {
        // Given a file far larger than a cask, with its version first
        let body = make_file("999.0.0") + &"#".repeat(1024 * 1024);

        // When it is asked for
        let found = asked(Answer::text(&body));

        // Then the check failed
        assert_eq!(found, Err(CheckFailed));
    }
}
