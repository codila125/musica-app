import { createPersistedPreference } from './persisted-preference';

const onlineLyricsPreference = createPersistedPreference<boolean>({
  key: 'lyrics.online-enabled',
  fallback: true,
  parse: (stored) => stored !== 'false',
});

export const getOnlineLyricsEnabled: () => boolean = onlineLyricsPreference.get;
export const subscribeToOnlineLyricsPreference: (listener: () => void) => () => void =
  onlineLyricsPreference.subscribe;
export const saveOnlineLyricsEnabled: (value: boolean) => Promise<void> =
  onlineLyricsPreference.save;

/** Reads the saved choice; an unreadable one counts as off, so nothing is sent by mistake. */
export async function loadOnlineLyricsEnabled(): Promise<boolean> {
  try {
    await onlineLyricsPreference.load();
    return onlineLyricsPreference.get();
  } catch (error) {
    console.warn('Failed to load online lyrics preference', error);
    return false;
  }
}
