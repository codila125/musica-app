import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { PlayerProgressContext } from '@/features/player/player-context';
import { LyricsPanel } from './LyricsPanel';

const SYNCED = '[00:05.00] First line\n[00:10.00] Second line';

function lyricsAt(currentTime: number, lyrics: string): ReactElement {
  return (
    <PlayerProgressContext.Provider value={{ currentTime, duration: 60 }}>
      <LyricsPanel
        lyrics={{ status: 'ready', lyrics }}
        look={{ fontSize: 25, gap: 19 }}
        padding={20}
        isBeside={false}
      />
    </PlayerProgressContext.Provider>
  );
}

function isHighlighted(line: string): boolean {
  return screen.getByText(line).getAttribute('aria-selected') === 'true';
}

describe('LyricsPanel', () => {
  it('highlights the line being sung', () => {
    // Given synced lyrics during the first line
    const view = render(lyricsAt(6, SYNCED));
    expect(isHighlighted('First line')).toBe(true);

    // When playback reaches the second line
    view.rerender(lyricsAt(11, SYNCED));

    // Then the highlight moves on
    expect(isHighlighted('First line')).toBe(false);
    expect(isHighlighted('Second line')).toBe(true);
  });

  it('shows lyrics without timings as plain text', () => {
    // Given lyrics that carry no timings

    // When the panel renders
    render(lyricsAt(6, 'First line\nSecond line'));

    // Then the whole text is readable at once
    expect(screen.getByTestId('lyrics-scroll').textContent).toBe('First line\nSecond line');
  });
});
