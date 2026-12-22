import { type ReactElement, useEffect } from 'react';
import {
  getOnlineLyricsEnabled,
  loadOnlineLyricsEnabled,
  saveOnlineLyricsEnabled,
  subscribeToOnlineLyricsPreference,
} from '@/lib/online-lyrics-preference';
import { PreferenceToggleSetting, type TogglePreference } from './PreferenceToggleSetting';

const ONLINE_LYRICS_PREFERENCE: TogglePreference = {
  get: getOnlineLyricsEnabled,
  subscribe: subscribeToOnlineLyricsPreference,
  save: saveOnlineLyricsEnabled,
};

export function OnlineLyricsSetting(): ReactElement {
  useEffect(() => {
    void loadOnlineLyricsEnabled();
  }, []);

  return (
    <PreferenceToggleSetting
      title="Find lyrics online"
      description="When your server has no lyrics, sends the song title and artist to lrclib.net as you open lyrics or download a song. For music on this phone, the title is the file name."
      subject="online lyrics"
      preference={ONLINE_LYRICS_PREFERENCE}
    />
  );
}
