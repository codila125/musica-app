//! Which song follows, whatever happens to the queue.

use super::super::test_support::ids;
use super::*;

const PLAYLIST: fn() -> QueueOrigin = || QueueOrigin::Playlist {
    source: SourceKind::Jellyfin,
    id: "one".to_owned(),
};

#[test]
fn offers_the_right_song_after_every_change() {
    // Given the first of four songs playing
    let mut stage = Stage::playing(&["a", "b", "c", "d"], "a");

    // When the listener lines songs up, moves and removes them
    stage.player.play_next(&track("c"));
    let after_play_next = stage.next_uri();
    stage.player.move_upcoming("d", 0);
    let after_move = stage.next_uri();
    stage.player.remove_upcoming("d");
    let after_removal = stage.next_uri();

    // Then the engine always has the song that is first in Up Next
    assert_eq!(after_play_next, stream("c"));
    assert_eq!(after_move, stream("d"));
    assert_eq!(after_removal, stream("c"));
    assert_eq!(ids(stage.player.upcoming()), ["c", "b"]);
}

#[test]
fn leaves_the_engine_alone_when_the_next_song_stays() {
    // Given the first of three songs playing
    let mut stage = Stage::playing(&["a", "b", "c"], "a");

    // When a song further down changes
    stage.player.remove_upcoming("c");
    stage.player.add_to_queue(&track("x"));

    // Then the engine is not told again
    assert_eq!(stage.engine.take_calls(), []);
    assert_eq!(ids(stage.player.queue()), ["a", "b", "x"]);
}

#[test]
fn plays_a_shuffled_round_after_the_last_song() {
    // Given the last of three songs, with luck that reorders the others
    let mut stage = Stage::with_picks(Box::new(|_| 0));
    stage.register(&["a", "b", "c"], PlaybackMode::Normal);
    stage.click("c");
    let offered = stage.next_uri();

    // When the engine moves on
    stage.advanced("b");

    // Then the new round is under way and the last song can be stepped back to
    assert_eq!(offered, stream("b"));
    assert_eq!(ids(stage.player.queue()), ["c", "b", "a"]);
    assert!(stage.player.has_previous());
    assert_eq!(stage.next_uri(), stream("a"));
}

#[test]
fn never_runs_dry_with_real_luck() {
    // Given three songs and a seeded picker
    let mut stage = Stage::with_picks(seeded_picker(3));
    stage.register(&["a", "b", "c"], PlaybackMode::Shuffle);
    stage.click("a");

    // When Next is pressed many times
    let mut heard = vec!["a".to_owned()];
    for _ in 0..50 {
        stage.player.next(stage.now);
        heard.extend(stage.current().map(str::to_owned));
    }

    // Then every press played another song than the one before
    assert_eq!(heard.len(), 51);
    assert!(heard.windows(2).all(|pair| pair[0] != pair[1]));
}

#[test]
fn follows_the_shuffled_order() {
    // Given songs playing in order
    let mut stage = Stage::with_picks(Box::new(|_| 0));
    stage.register(&["a", "b", "c"], PlaybackMode::Normal);
    stage.click("b");

    // When shuffle turns on
    stage.player.set_mode(&SONGS, PlaybackMode::Shuffle);

    // Then the song after the current one in the shuffled order follows
    assert_eq!(stage.player.mode(), PlaybackMode::Shuffle);
    assert_eq!(ids(stage.player.queue()), ["b", "c", "a"]);
    assert_eq!(stage.next_uri(), stream("c"));
}

#[test]
fn keeps_the_playing_queue_while_another_page_is_open() {
    // Given a song playing from the songs page
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When a playlist page opens, and the songs page closes
    let playlist = QueueSource {
        origin: PLAYLIST(),
        tracks: tracks(&["x", "y"]),
        mode: PlaybackMode::Normal,
    };
    stage.player.register_queue(playlist, stage.now);
    stage.player.release_queue(&SONGS);
    stage.player.next(stage.now);

    // Then the songs page's queue plays on
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(ids(stage.player.queue()), ["a", "b"]);
}

#[test]
fn moves_to_the_queue_of_the_page_a_song_is_clicked_on() {
    // Given a song playing that is also in a playlist
    let mut stage = Stage::playing(&["a", "b"], "a");
    let playlist = QueueSource {
        origin: PLAYLIST(),
        tracks: tracks(&["a", "y"]),
        mode: PlaybackMode::Normal,
    };
    stage.player.register_queue(playlist, stage.now);

    // When it is clicked in the playlist
    stage
        .player
        .toggle_track(&track("a"), &PLAYLIST(), stage.now);

    // Then it starts over from there and the playlist follows
    assert!(stage.player.is_playing());
    assert_eq!(stage.player.origin(), Some(&PLAYLIST()));
    assert_eq!(stage.next_uri(), stream("y"));
}

#[test]
fn forgets_a_released_queue() {
    // Given a playlist page that closed before anything played
    let mut stage = Stage::new();
    stage.register(&["a", "b"], PlaybackMode::Normal);
    stage.player.release_queue(&SONGS);

    // When one of its songs plays
    stage.click("a");

    // Then nothing follows it
    assert!(!stage.player.has_next());
}

#[test]
fn plays_the_search_results_once_one_is_clicked() {
    // Given a song playing, and a search that hides it
    let mut stage = Stage::playing(&["a", "b", "c", "d"], "a");
    stage.register(&["b", "d"], PlaybackMode::Normal);
    let during_search = stage.next_uri();

    // When a result is clicked
    stage.click("b");

    // Then the old queue played on until then, and the results follow now
    assert_eq!(during_search, stream("b"));
    assert_eq!(stage.next_uri(), stream("d"));
}

#[test]
fn stops_when_the_music_source_changes() {
    // Given a song playing
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When the listener switches to another source
    let subsonic = QueueOrigin::Songs(SourceKind::Subsonic);
    stage.player.change_source(&subsonic);
    stage.advanced("b");

    // Then nothing is loaded and late reports change nothing
    assert_eq!(stage.engine.take_calls(), [EngineCall::Stop]);
    assert_eq!(stage.current(), None);
}

#[test]
fn prefers_a_downloaded_copy_once_it_is_there() {
    // Given a song playing whose next song streams
    let mut stage = Stage::playing(&["a", "b"], "a");

    // When the next song finishes downloading
    stage.downloaded.lock().unwrap().push("b".to_owned());
    stage.player.refresh_next();

    // Then the engine plays the copy
    assert_eq!(stage.next_uri(), "file:///saved/b.mp3");
}

#[test]
fn prepares_the_next_song_unless_it_repeats_or_is_there() {
    // Given a song playing from a server
    let mut stage = Stage::playing(&["a", "b"], "a");
    let policy = PreparePolicy {
        is_allowed: true,
        cache_limit_bytes: crate::preferences::CacheLimit::Small.bytes(),
    };
    let prepared = |stage: &Stage| {
        let track = stage.player.track_to_prepare(policy);
        track.map(|track| track.id.clone())
    };

    // When it plays on, is downloaded, and repeats
    let next = prepared(&stage);
    stage.downloaded.lock().unwrap().push("b".to_owned());
    stage.player.refresh_next();
    let downloaded = prepared(&stage);
    stage.player.set_mode(&SONGS, PlaybackMode::Repeat);
    let repeating = prepared(&stage);

    // Then only the first asks for a download
    assert_eq!(next.as_deref(), Some("b"));
    assert_eq!((downloaded, repeating), (None, None));
}

#[test]
fn stays_in_the_queue_when_a_song_of_it_is_picked_during_a_search() {
    // Given a queue that plays on while its page shows what was searched for
    let mut stage = Stage::playing(&["a", "b", "c", "d"], "a");
    stage.register(&["d"], PlaybackMode::Normal);

    // When a song is picked in the queue itself
    stage.player.jump_to("b", stage.now);

    // Then it plays, with the rest of the queue behind it
    assert_eq!(stage.current(), Some("b"));
    assert_eq!(ids(stage.player.upcoming()), ["c", "d"]);
}
