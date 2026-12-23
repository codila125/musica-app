use std::sync::mpsc;
use std::thread;

use super::*;

#[test]
fn never_runs_more_than_two_transfers() {
    // Given two transfers that are under way
    let transfers = Transfers::default();
    let token = CancelToken::default();
    let control = Control::new(&token);
    transfers.enter(Priority::Save, &control).expect("free");
    transfers.enter(Priority::Save, &control).expect("free");

    // When a third is cancelled while it waits
    let waiting = CancelToken::default();
    let third = thread::scope(|scope| {
        let third = scope.spawn(|| transfers.enter(Priority::Prefetch, &Control::new(&waiting)));
        waiting.cancel();
        third.join().expect("no panic")
    });

    // Then it never got a place
    assert_eq!(third, Err(DownloadError::Cancelled));
    assert_eq!(lock(&transfers.slots).running, MAX_TRANSFERS);
}

#[test]
fn gives_a_waiting_save_the_next_place() {
    // Given both places taken and a save waiting
    let transfers = Transfers::default();
    let token = CancelToken::default();
    let control = Control::new(&token);
    transfers.enter(Priority::Prefetch, &control).expect("free");
    transfers.enter(Priority::Prefetch, &control).expect("free");
    let (sender, receiver) = mpsc::channel();

    // When a prefetch and a save both want the next place
    thread::scope(|scope| {
        scope.spawn(|| {
            transfers.run(Priority::Save, &control, || {
                sender.send(Priority::Save).expect("received");
                Ok(())
            })
        });
        while lock(&transfers.slots).waiting_saves == 0 {
            thread::yield_now();
        }
        scope.spawn(|| {
            transfers.run(Priority::Prefetch, &control, || {
                sender.send(Priority::Prefetch).expect("received");
                Ok(())
            })
        });
        lock(&transfers.slots).running -= 1;
        transfers.changed.notify_all();
    });

    // Then the save went first
    assert_eq!(receiver.try_iter().next(), Some(Priority::Save));
}

#[test]
fn lets_an_adopted_transfer_ignore_its_cancel() {
    // Given a prefetch that a save has taken over
    let transfers = Transfers::default();
    let token = CancelToken::default();
    let claim = transfers
        .claim("song.mp3", &Control::new(&token))
        .expect("free");
    transfers.adopt("song.mp3");

    // When the prefetch is cancelled
    token.cancel();

    // Then it carries on
    assert_eq!(Control::new(&token).unless_adopted(&claim).check(), Ok(()));
}

#[test]
fn frees_a_file_name_when_its_claim_ends() {
    // Given a claimed name
    let transfers = Transfers::default();
    let token = CancelToken::default();
    let claim = transfers
        .claim("song.mp3", &Control::new(&token))
        .expect("free");

    // When the claim is dropped
    drop(claim);

    // Then nothing is claimed
    assert_eq!(transfers.names().len(), 0);
}

#[test]
fn stops_waiting_for_a_file_when_cancelled() {
    // Given a file that another transfer is writing
    let transfers = Transfers::default();
    let token = CancelToken::default();
    let _writing = transfers
        .claim("song.mp3", &Control::new(&token))
        .expect("free");

    // When a second transfer waits for it and is cancelled
    let second = CancelToken::default();
    let waited = thread::scope(|scope| {
        let waiting = scope.spawn(|| {
            let claim = transfers.claim("song.mp3", &Control::new(&second));
            claim.map(drop)
        });
        second.cancel();
        waiting.join().expect("no panic")
    });

    // Then it gives up although the first goes on
    assert_eq!(waited, Err(DownloadError::Cancelled));
}
