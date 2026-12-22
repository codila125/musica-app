import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, screen } from '@testing-library/react';

import {
  NEXT_TRACK,
  openPlayer,
  renderPhonePlayer,
  renderTabletPlayer,
  TRACK,
} from './player-dock.test-support';
import { dragTouch } from './touch-drag.test-support';

let player: ReturnType<typeof renderPhonePlayer> | null = null;

afterEach(() => {
  player?.restore();
  player = null;
});

describe('PlayerDock on a phone', () => {
  it('shows the song in the mini player', () => {
    // Given a song with an artist

    // When it is docked
    player = renderPhonePlayer({ track: { ...TRACK, artist: 'Artist One' } });

    // Then the mini player names both, and the full player stays closed
    expect(screen.getByTestId('mini-player').textContent).toBe('Track OneArtist One');
    expect(screen.queryByTestId('full-player')).toBeNull();
  });

  it('plays, pauses and skips from the mini player', () => {
    // Given a paused song with another after it
    const pressed: string[] = [];
    player = renderPhonePlayer({
      hasNext: true,
      onPressPlayPause: () => pressed.push('play'),
      onPressNext: () => pressed.push('next'),
    });

    // When both buttons are pressed
    fireEvent.click(screen.getByLabelText('Play'));
    fireEvent.click(screen.getByLabelText('Next track'));

    // Then playback changes and the full player stays closed
    expect(pressed).toEqual(['play', 'next']);
    expect(screen.queryByTestId('full-player')).toBeNull();
  });

  it('opens the full player in place of the mini one', () => {
    // Given the mini player
    player = renderPhonePlayer({ sourceLabel: 'Songs' });

    // When it is pressed
    openPlayer();

    // Then only the full player is there, saying where the music is from
    expect(screen.getByText('Playing from Songs')).toBeTruthy();
    expect(screen.queryByTestId('mini-player')).toBeNull();
  });

  it('says it is playing when the source is not known', () => {
    // Given a song without a source
    player = renderPhonePlayer();

    // When the player opens
    openPlayer();

    // Then its title still makes sense
    expect(screen.getByText('Now playing')).toBeTruthy();
  });

  it('closes with its close button', () => {
    // Given the full player
    player = renderPhonePlayer();
    openPlayer();

    // When it is closed
    fireEvent.click(screen.getByLabelText('Close player'));

    // Then the mini player is back
    expect(screen.queryByTestId('full-player')).toBeNull();
    expect(screen.getByTestId('mini-player')).toBeTruthy();
  });

  it('closes with the back button, which then works as usual again', () => {
    // Given the full player
    player = renderPhonePlayer();
    openPlayer();

    // When back is pressed twice
    const handled = [player.pressBack(), player.pressBack()];

    // Then the first press closes the player and the second is left alone
    expect(screen.queryByTestId('full-player')).toBeNull();
    expect(handled).toEqual([true, false]);
  });

  it('closes when it is swiped down', () => {
    // Given the full player
    player = renderPhonePlayer();
    openPlayer();
    const swipe = dragTouch(screen.getByTestId('player-swipe-area'));

    // When its header is pulled down
    swipe.start();
    swipe.moveTo(40);
    swipe.moveTo(200);
    swipe.end();

    // Then it closes
    expect(screen.queryByTestId('full-player')).toBeNull();
  });

  it('stays open after a short pull', () => {
    // Given the full player
    player = renderPhonePlayer();
    openPlayer();
    const swipe = dragTouch(screen.getByTestId('player-swipe-area'));

    // When its header is pulled a little and let go
    swipe.start();
    swipe.moveTo(12);
    swipe.moveTo(14);
    swipe.end();

    // Then it is still there
    expect(screen.getByTestId('full-player')).toBeTruthy();
  });

  it('says when it covers the app and when it leaves', () => {
    // Given a shell that hides its pages from screen readers behind the player
    const openings: boolean[] = [];
    player = renderPhonePlayer({}, { onOpenChange: (isOpen) => openings.push(isOpen) });

    // When the player opens and closes
    openPlayer();
    fireEvent.click(screen.getByLabelText('Close player'));

    // Then the shell hears both
    expect(openings).toEqual([true, false]);
  });

  it('hides the mini player where there is no room for it', () => {
    // Given a tab that asks for no mini player

    // When a song is docked
    player = renderPhonePlayer({}, { isMiniHidden: true });

    // Then nothing is shown
    expect(screen.queryByTestId('mini-player')).toBeNull();
  });

  it('shows what is playing now, not what the last screen knew', () => {
    // Given a screen that closed while the first song played

    // When the second one is playing
    player = renderPhonePlayer({}, { controls: { currentTrack: NEXT_TRACK, isPlaying: true } });

    // Then the mini player has moved on too
    expect(screen.getByText('Track Two')).toBeTruthy();
    expect(screen.getByLabelText('Pause')).toBeTruthy();
  });
});

describe('PlayerDock on a large screen', () => {
  it('keeps the player open at the side, with what is next', () => {
    // Given a tablet

    // When a song is docked
    player = renderTabletPlayer({
      hasNext: true,
      queueTracks: [TRACK, NEXT_TRACK],
      onSelectQueueTrack: () => {},
    });

    // Then the panel shows the next song and there is no mini player
    expect(screen.getByTestId('now-playing-panel')).toBeTruthy();
    expect(screen.getByLabelText('Play Track Two')).toBeTruthy();
    expect(screen.queryByTestId('mini-player')).toBeNull();
  });

  it('opens the full player from the record', () => {
    // Given the side panel
    player = renderTabletPlayer();

    // When its record is pressed
    openPlayer();

    // Then the full player takes over
    expect(screen.getByTestId('full-player')).toBeTruthy();
    expect(screen.queryByTestId('now-playing-panel')).toBeNull();
  });

  it('opens the full player straight on the lyrics', () => {
    // Given the side panel
    player = renderTabletPlayer({ track: { ...TRACK, lyrics: 'First line' } });

    // When lyrics are asked for
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then they are open in the full player
    expect(screen.getByText('First line')).toBeTruthy();
    expect(screen.getByLabelText('Hide lyrics')).toBeTruthy();
  });

  it('seeks along its straight line', () => {
    // Given the side panel two minutes into nothing
    let soughtTo = -1;
    player = renderTabletPlayer(
      {
        onSeek: (seconds) => {
          soughtTo = seconds;
        },
      },
      { progress: { currentTime: 0, duration: 200 } },
    );
    const lineLeft = 1280 - 16 - 330 + 22;

    // When the middle of the line is tapped
    const tap = dragTouch(screen.getByTestId('playback-seek'), { pageX: lineLeft + 143 });
    tap.start();
    tap.end();

    // Then it plays from half-way
    expect(soughtTo).toBe(100);
  });
});
