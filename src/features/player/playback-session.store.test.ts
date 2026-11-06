import { describe, expect, it } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { loadPlaybackSession, savePlaybackSession } = await import('./playback-session.store');

describe('playback session store', () => {
  it('loads the session that was last saved', async () => {
    // Given a saved session
    const session = { sourceKey: 'subsonic', trackId: 'track-1', positionSeconds: 12 };
    await savePlaybackSession(session);

    // When the session is loaded
    const loaded = await loadPlaybackSession();

    // Then the saved session comes back
    expect(loaded).toEqual(session);
  });

  it('loads nothing before any session was saved', async () => {
    // Given an empty store

    // When the session is loaded
    const loaded = await loadPlaybackSession();

    // Then there is nothing to restore
    expect(loaded).toBeNull();
  });
});
