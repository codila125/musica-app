import { describe, expect, it } from 'bun:test';
import { act, waitFor } from '@testing-library/react';

import { renderHookAct } from '@/lib/react.test-support';
import { mockSecureStore } from '@/lib/secure-store.test-support';

await mockSecureStore();
const SecureStore = await import('expo-secure-store');
const { useLibraryView } = await import('./use-library-view');
const { LibraryView } = await import('@/features/library/library-view');

const STORAGE_KEY = 'home.library-view';

describe('useLibraryView', () => {
  it('restores the saved view for a server source', async () => {
    // Given albums saved as the last view
    await SecureStore.setItemAsync(STORAGE_KEY, 'albums');

    // When the view is read for a Jellyfin source
    const { result } = await renderHookAct(() => useLibraryView('jellyfin'));

    // Then the albums view is restored
    await waitFor(() => expect(result.current.view).toBe(LibraryView.Albums));
  });

  it('shows tracks and offers no views for local files', async () => {
    // Given albums chosen earlier

    // When the view is read for the local source
    const { result } = await renderHookAct(() => useLibraryView('local'));

    // Then local files are listed as tracks with no other view on offer
    expect(result.current.view).toBe(LibraryView.Tracks);
    expect(result.current.views).toEqual([]);
  });

  it('switches to and saves a newly chosen view', async () => {
    // Given the view on a Subsonic source
    const { result } = await renderHookAct(() => useLibraryView('subsonic'));

    // When artists are chosen
    act(() => result.current.setView(LibraryView.Artists));

    // Then artists are shown and remembered
    await waitFor(() => expect(result.current.view).toBe(LibraryView.Artists));
    expect(await SecureStore.getItemAsync(STORAGE_KEY)).toBe('artists');
  });
});
