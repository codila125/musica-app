import { showNotice } from '@/shared/overlays/notice.store';

/** Saves one setting and tells the listener when that fails. Never rejects. */
export async function saveSetting(subject: string, save: () => Promise<void>): Promise<void> {
  try {
    await save();
  } catch (error: unknown) {
    console.warn(`Failed to save ${subject}`, error);
    showNotice({ glyph: 'error', title: 'Couldn’t save that change', message: 'Try again.' });
  }
}
