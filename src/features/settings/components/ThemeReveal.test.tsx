import { describe, expect, it, mock } from 'bun:test';
import { act, render, screen } from '@testing-library/react';

import { getThemeReveal, revealTheme } from '@/features/settings/theme-reveal.store';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

const releasePictures = mock(() => {});
await mockModuleForFile('@/lib/picture-memory', () => ({ releasePictures }));

const { ThemeReveal } = await import('./ThemeReveal');

const ORIGIN = { x: 85, y: 195 };

describe('ThemeReveal', () => {
  it('covers the app, switches the theme, then uncovers it', async () => {
    // Given a theme that takes a moment to save
    let finishSaving = (): void => {};
    const apply = mock(
      () =>
        new Promise<void>((resolve) => {
          finishSaving = resolve;
        }),
    );
    render(<ThemeReveal />);

    // When the new theme spreads
    act(() => revealTheme({ paletteName: 'dusk', origin: ORIGIN, apply }));
    const wasCovered = screen.queryByTestId('theme-reveal') !== null;
    await act(async () => finishSaving());

    // Then the app stays covered until the theme has changed
    expect(wasCovered).toBe(true);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('theme-reveal')).toBeNull();
    expect(getThemeReveal()).toBeNull();
  });

  it("lets go of the old theme's pictures once the new one is shown", async () => {
    // Given a theme spreading over the app
    releasePictures.mockClear();
    render(<ThemeReveal />);
    await act(async () =>
      revealTheme({ paletteName: 'dusk', origin: ORIGIN, apply: async () => {} }),
    );

    // When the app is uncovered again
    expect(screen.queryByTestId('theme-reveal')).toBeNull();

    // Then the memory of the old pictures is freed once
    expect(releasePictures).toHaveBeenCalledTimes(1);
  });

  it('changes the theme straight away when nothing can show the change', () => {
    // Given no reveal in the shell
    const apply = mock(async () => {});

    // When a theme is chosen
    revealTheme({ paletteName: 'dusk', origin: ORIGIN, apply });

    // Then it is applied at once
    expect(apply).toHaveBeenCalledTimes(1);
    expect(getThemeReveal()).toBeNull();
  });
});
