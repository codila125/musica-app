import { afterEach, describe, expect, it, mock } from 'bun:test';

import { dismissNotice, getNotice, showNotice, subscribeToNotice } from './notice.store';

afterEach(() => {
  const notice = getNotice();
  if (notice) dismissNotice(notice.id);
});

describe('notice store', () => {
  it('replaces an earlier notice with the newest one', () => {
    // Given a notice on the screen
    showNotice({ glyph: 'error', title: 'First' });

    // When another problem happens
    showNotice({ glyph: 'error', title: 'Second' });

    // Then only the newest is shown
    expect(getNotice()?.title).toBe('Second');
  });

  it('keeps a newer notice when an older one times out', () => {
    // Given a notice that was replaced
    showNotice({ glyph: 'error', title: 'First' });
    const firstId = getNotice()?.id ?? 0;
    showNotice({ glyph: 'error', title: 'Second' });

    // When the first one's time runs out
    dismissNotice(firstId);

    // Then the second stays
    expect(getNotice()?.title).toBe('Second');
  });

  it('tells subscribers until they leave', () => {
    // Given a subscriber
    const listener = mock();
    const unsubscribe = subscribeToNotice(listener);
    showNotice({ glyph: 'error', title: 'First' });

    // When it leaves before the next notice
    unsubscribe();
    showNotice({ glyph: 'error', title: 'Second' });

    // Then it only heard about the first
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
