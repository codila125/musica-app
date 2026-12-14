import { describe, expect, it } from 'bun:test';
import { waitFor } from '@testing-library/react';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { savePlaybackSession } = await import('@/features/player/playback-session.store');
const { renderPlayer, setupPlayerWindowHarness } = await import('./player-window.test-support');

const harness = setupPlayerWindowHarness();

describe('player session restore', () => {
  it('resumes the saved track paused at its saved position after a relaunch', async () => {
    // Given the app was closed while the second local track was at 42 seconds
    await savePlaybackSession({ sourceKey: 'local', trackId: 'b', positionSeconds: 42 });

    // When the player starts and the local screen registers its queue
    const { result, track } = await renderPlayer(['a', 'b', 'c']);

    // Then the saved track is loaded and seeked without starting playback
    await waitFor(() => expect(result.current.currentTrack).toBe(track('b')));
    expect(harness.fake.calls).toContainEqual({ method: 'seekTo', arguments: [42] });
    expect(harness.callMethods()).not.toContain('play');
  });
});
