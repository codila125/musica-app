import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';

import type { Track } from '@/shared/types/track';

import { nextPlaybackAction } from '../player.service';
import { stepQueue } from '../queue.service';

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
    setCurrentTrack(track);
    player.replace({ uri: track.uri });
    player.play();
  }

  function playStep(step: 1 | -1): void {
    const track = stepQueue(queue, currentTrack?.id ?? null, step);
    if (track) playTrack(track);
  }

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
      player.play();
      return;
    }

    playTrack(track);
  }

  const currentTrackId = currentTrack?.id ?? null;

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
