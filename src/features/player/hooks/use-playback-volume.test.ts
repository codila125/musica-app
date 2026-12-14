import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();

const { saveNormalizationEnabled } = await import('@/features/player/normalization-preferences');
const { usePlaybackVolume } = await import('./use-playback-volume');

type VolumeProps = { readonly gainDb: number | undefined; readonly fadeFactor: number };

function renderVolume(initialProps: VolumeProps) {
  const setVolume = mock((_volume: number) => {});
  const view = renderHook((props: VolumeProps) => usePlaybackVolume({ ...props, setVolume }), {
    initialProps,
  });
  return { ...view, setVolume };
}

function lastVolume(setVolume: ReturnType<typeof mock>): unknown {
  return setVolume.mock.calls.at(-1)?.[0];
}

afterEach(async () => {
  await act(() => saveNormalizationEnabled(true));
});

describe('usePlaybackVolume', () => {
  it('turns a loud track down by its gain', () => {
    // Given normalization is on

    // When a track that needs 20 dB less plays
    const { setVolume } = renderVolume({ gainDb: -20, fadeFactor: 1 });

    // Then native plays it at a tenth of full volume
    expect(lastVolume(setVolume)).toBeCloseTo(0.1);
  });

  it('follows the sleep fade-out', () => {
    // Given a track without loudness data
    const { rerender, setVolume } = renderVolume({ gainDb: undefined, fadeFactor: 1 });

    // When a sleep fade-out reaches halfway
    rerender({ gainDb: undefined, fadeFactor: 0.5 });

    // Then native plays at half volume
    expect(lastVolume(setVolume)).toBe(0.5);
  });

  it('plays at full volume once normalization is turned off', async () => {
    // Given a loud track playing turned down
    const { setVolume } = renderVolume({ gainDb: -20, fadeFactor: 1 });

    // When the listener turns normalization off
    await act(() => saveNormalizationEnabled(false));

    // Then native plays it at full volume
    expect(lastVolume(setVolume)).toBe(1);
  });
});
