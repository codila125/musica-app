import * as SecureStore from 'expo-secure-store';

import { type PlaybackSession, parsePlaybackSession } from './playback-session.service';

const PLAYBACK_SESSION_KEY = 'player.session';

export async function savePlaybackSession(session: PlaybackSession): Promise<void> {
  await SecureStore.setItemAsync(PLAYBACK_SESSION_KEY, JSON.stringify(session));
}

export async function loadPlaybackSession(): Promise<PlaybackSession | null> {
  return parsePlaybackSession(await SecureStore.getItemAsync(PLAYBACK_SESSION_KEY));
}
