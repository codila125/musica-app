import { readSecureValue, writeSecureValue } from '@/lib/secure-store';

import { type PlaybackSession, parsePlaybackSession } from './playback-session.service';

const PLAYBACK_SESSION_KEY = 'player.session';

export async function savePlaybackSession(session: PlaybackSession): Promise<void> {
  await writeSecureValue(PLAYBACK_SESSION_KEY, JSON.stringify(session));
}

export async function loadPlaybackSession(): Promise<PlaybackSession | null> {
  return parsePlaybackSession(await readSecureValue(PLAYBACK_SESSION_KEY));
}
