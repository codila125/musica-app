import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import { MusicSourceSetting } from '@/features/library/components/MusicSourceSetting';
import type { MusicSourceSelection } from '@/features/settings/hooks/use-music-source-selection';

type LocalMusicSourceSettingProps = {
  readonly isFocused: boolean;
  readonly selection: MusicSourceSelection;
};

export function LocalMusicSourceSetting({
  isFocused,
  selection,
}: LocalMusicSourceSettingProps): ReactElement | null {
  // iOS music lives in MPMediaLibrary, not the Photos-backed media library
  // expo-media-library reads — hide the control until that path exists.
  if (!isFocused || Platform.OS === 'ios') return null;
  return <MusicSourceSetting selection={selection('local')} />;
}
