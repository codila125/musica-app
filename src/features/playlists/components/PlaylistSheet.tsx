import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sheet } from '@/shared/overlays/Sheet';
import { SheetAction } from '@/shared/overlays/SheetAction';
import type { SheetAnchor } from '@/shared/overlays/sheet-position';
import type { PlaylistSummary } from '@/shared/types/playlist';

import { DeletePlaylistQuestion } from './DeletePlaylistQuestion';
import { NewPlaylistForm } from './NewPlaylistForm';
import { PlaylistSummaryLine } from './PlaylistSummaryLine';

export type PlaylistSheetContent =
  | { readonly kind: 'create' }
  | { readonly kind: 'menu'; readonly playlist: PlaylistSummary; readonly anchor: SheetAnchor }
  | { readonly kind: 'delete'; readonly playlist: PlaylistSummary };

type PlaylistSheetProps = {
  readonly isOpen: boolean;
  /** Stays after closing, so the sheet is not empty while it slides away. */
  readonly content: PlaylistSheetContent;
  readonly onChangeContent: (content: PlaylistSheetContent) => void;
  readonly onClose: () => void;
  readonly onCreate: (name: string) => Promise<boolean>;
  readonly onDelete: (playlistId: string) => Promise<boolean>;
};

/**
 * The one sheet of the Playlists page. A playlist's menu turns into the delete
 * question in place, because one modal can't reliably open while another closes.
 */
export function PlaylistSheet({
  isOpen,
  content,
  onChangeContent,
  onClose,
  onCreate,
  onDelete,
}: PlaylistSheetProps): ReactElement {
  const [isSaving, setIsSaving] = useState(false);

  /** Keeps the sheet open until the server has answered. */
  const save = async (change: Promise<boolean>): Promise<boolean> => {
    setIsSaving(true);
    const isSaved = await change;
    setIsSaving(false);
    return isSaved;
  };

  return (
    <Sheet
      isOpen={isOpen}
      label={sheetLabel(content)}
      anchor={content.kind === 'menu' ? content.anchor : undefined}
      isDismissible={!isSaving}
      onClose={onClose}
    >
      {content.kind === 'create' ? (
        <NewPlaylistForm
          onCreate={(name) => save(onCreate(name))}
          onCreated={onClose}
          onCancel={onClose}
        />
      ) : null}
      {content.kind === 'menu' ? (
        <>
          <View style={styles.heading}>
            <PlaylistSummaryLine playlist={content.playlist} role="heading" />
          </View>
          <SheetAction
            glyph="delete"
            label="Delete playlist"
            order={0}
            isDestructive
            onPress={() => onChangeContent({ kind: 'delete', playlist: content.playlist })}
          />
        </>
      ) : null}
      {content.kind === 'delete' ? (
        <DeletePlaylistQuestion
          playlistName={content.playlist.name}
          onDelete={() => save(onDelete(content.playlist.id))}
          onDeleted={onClose}
          onCancel={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function sheetLabel(content: PlaylistSheetContent): string {
  if (content.kind === 'create') return 'New playlist';
  const { name } = content.playlist;
  return content.kind === 'menu' ? `Actions for playlist ${name}` : `Delete “${name}”?`;
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    paddingBottom: 12,
  },
});
