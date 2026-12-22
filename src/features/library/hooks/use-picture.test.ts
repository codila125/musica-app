import { describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { usePicture } from './use-picture';

const COVER = 'https://sonic/cover?size=88';

describe('usePicture', () => {
  it('asks for the picture at the size it is shown', () => {
    // Given a small cover

    // When it is shown large
    const { result } = renderHook(() => usePicture(COVER, 214));

    // Then a sharper one is used
    expect(result.current.url).toBe('https://sonic/cover?size=480');
  });

  it('gives the picture up once it fails to load', () => {
    // Given a cover on screen
    const { result } = renderHook(() => usePicture(COVER, 214));

    // When it cannot be loaded
    act(() => result.current.onError());

    // Then there is no picture to show
    expect(result.current.url).toBeUndefined();
  });
});
