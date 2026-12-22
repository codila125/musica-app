import type { ReactElement } from 'react';
import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { MusicSourceSelection } from '@/features/settings/hooks/use-music-source-selection';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import { RemoteSourceSetting } from '@/shared/remote-source/RemoteSourceSetting';

type RemoteSourceSettingsProps = {
  readonly isFocused: boolean;
  readonly selection: MusicSourceSelection;
};

export function RemoteSourceSettings({
  isFocused,
  selection,
}: RemoteSourceSettingsProps): ReactElement | null {
  if (!isFocused) return null;
  return (
    <>
      <RemoteSourceSetting adapter={jellyfinAdapter} selection={selection('jellyfin')} />
      <RemoteSourceSetting adapter={subsonicAdapter} selection={selection('subsonic')} />
    </>
  );
}
