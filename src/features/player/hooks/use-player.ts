import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { cachedUri, cacheTrack, pruneCache } from '@/lib/track-cache';
import type { Track } from '@/shared/types/track';

import { nextPlaybackAction } from '../player.service';
import { tracksToPrefetch } from '../prefetch.service';
import { stepQueue } from '../queue.service';

/** How many tracks ahead of the current one are downloaded in the background. */
const PREFETCH_COUNT = 2;

export type Player = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly toggleTrack: (track: Track) => void;
  readonly playNext: () => void;
  readonly playPrevious: () => void;
};

/** `queue` is the visible track list, played in the order it is shown. */
export function usePlayer(queue: readonly Track[]): Player {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  // `didJustFinish` stays true until the next status update, so the id of the
  // track we already advanced from guards against advancing twice per finish.
  const advancedFromRef = useRef<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch((error: unknown) => {
      console.warn('Failed to configure audio mode', error);
    });
  }, []);

  function playTrack(track: Track): void {
    advancedFromRef.current = null;
    setCurrentTrack(track);
    // A prefetched copy starts instantly; otherwise stream from the source.
    player.replace({ uri: cachedUri(track) ?? track.uri });
    player.play();
  }

  function playStep(step: 1 | -1): void {
    const track = stepQueue(queue, currentTrack?.id ?? null, step);
    if (track) playTrack(track);
  }

  useEffect(() => {
    if (!status.didJustFinish) return;

    const finishedId = currentTrack?.id ?? null;
    if (finishedId === null || advancedFromRef.current === finishedId) return;

    advancedFromRef.current = finishedId;
    playStep(1);
  });

  const currentTrackId = currentTrack?.id ?? null;

  // Download the next tracks so skipping forward starts without a network
  // wait, and drop anything outside that window plus what is playing now.
  useEffect(() => {
    if (currentTrack === null) return;

    const ahead = tracksToPrefetch(queue, currentTrack.id, PREFETCH_COUNT);
    pruneCache([currentTrack, ...ahead]);

    for (const track of ahead) {
      void cacheTrack(track);
    }
  }, [queue, currentTrack]);

  // Hand the current track to the OS so it shows on the lock screen and in
  // Control Center. Requires `interruptionMode: 'doNotMix'`, set above.
  useEffect(() => {
    if (currentTrack === null) return;

    player.setActiveForLockScreen(
      true,
      {
        title: currentTrack.title,
        ...(currentTrack.artworkUrl ? { artworkUrl: currentTrack.artworkUrl } : {}),
      },
      // expo-audio registers no next/previous remote commands, so the lock
      // screen offers seek instead of track skip.
      { showSeekForward: true, showSeekBackward: true },
    );
  }, [player, currentTrack]);

  useEffect(() => () => player.clearLockScreenControls(), [player]);

  function toggleTrack(track: Track): void {
    const action = nextPlaybackAction(
      { currentTrackId: currentTrack?.id ?? null, isPlaying: status.playing },
      track.id,
    );

    if (action === 'pause') {
      player.pause();
      return;
    }
    if (action === 'play') {
      advancedFromRef.current = null;
      player.play();
      return;
    }

    playTrack(track);
  }

  return {
    currentTrack,
    isPlaying: status.playing,
    hasNext: stepQueue(queue, currentTrackId, 1) !== null,
    hasPrevious: stepQueue(queue, currentTrackId, -1) !== null,
    toggleTrack,
    playNext: () => playStep(1),
    playPrevious: () => playStep(-1),
  };
}
