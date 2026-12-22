import type { ReactElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import { MusicSourceSetting } from '@/features/library/components/MusicSourceSetting';
import { useMusicSourceSelection } from '@/features/settings/hooks/use-music-source-selection';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { SettingsCard } from '@/shared/components/SettingsCard';
import { RemoteSourceSetting } from '@/shared/remote-source/RemoteSourceSetting';

// iOS music lives in MPMediaLibrary, not the Photos-backed media library
// expo-media-library reads, so its row is hidden until that path exists.
const HAS_LOCAL_MUSIC = Platform.OS !== 'ios';
const ROW_HEIGHT = 68;
const ROW_COUNT = HAS_LOCAL_MUSIC ? 3 : 2;

/** Connections are only checked while Settings is open, so its rows wait for the page to be focused. */
export function MusicSourceCard({ isFocused }: { readonly isFocused: boolean }): ReactElement {
  const selection = useMusicSourceSelection(isFocused);
  return (
    <SettingsCard label="Music source">
      {isFocused ? (
        <RemoteSourceSetting
          adapter={jellyfinAdapter}
          description="Your own music server"
          selection={selection('jellyfin')}
        />
      ) : (
        <View style={styles.placeholder} />
      )}
      {isFocused && HAS_LOCAL_MUSIC ? <MusicSourceSetting selection={selection('local')} /> : null}
      {isFocused ? (
        <RemoteSourceSetting
          adapter={subsonicAdapter}
          description="Navidrome and similar servers"
          selection={selection('subsonic')}
        />
      ) : null}
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    height: ROW_HEIGHT * ROW_COUNT,
  },
});
