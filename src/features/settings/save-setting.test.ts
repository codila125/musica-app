import { afterEach, describe, expect, it } from 'bun:test';

import { silenceExpectedWarnings } from '@/lib/console.test-support';
import { dismissNotice, getNotice } from '@/shared/overlays/notice.store';

import { saveSetting } from './save-setting';

silenceExpectedWarnings();

afterEach(() => {
  const notice = getNotice();
  if (notice) dismissNotice(notice.id);
});

describe('saveSetting', () => {
  it('says nothing when the setting is saved', async () => {
    // Given saving works

    // When a setting is saved
    await saveSetting('theme', async () => {});

    // Then no problem is shown
    expect(getNotice()).toBeNull();
  });

  it('tells the listener when the setting cannot be saved', async () => {
    // Given saving fails
    const save = (): Promise<void> => Promise.reject(new Error('storage unavailable'));

    // When a setting is saved
    await saveSetting('theme', save);

    // Then a small problem is shown
    expect(getNotice()?.title).toBe('Couldn’t save that change');
  });
});
