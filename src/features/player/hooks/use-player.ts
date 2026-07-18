import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';

import type { Track } from '@/shared/types/track';

import { nextPlaybackAction } from '../player.service';

export type Player = {
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly toggleTrack: (track: Track) => void;
};

export function usePlayer(): Player {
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

    setCurrentTrack(track);
    player.replace({ uri: track.uri });
    player.play();
  }

  return { currentTrack, isPlaying: status.playing, toggleTrack };
}
