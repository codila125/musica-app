import { describe, expect, it } from 'bun:test';

import { getSortOptions, SortDirection, SORT_OPTIONS } from './sort.service';

describe('getSortOptions', () => {
  it('exposes the server-supported options for Jellyfin', () => {
    // Given a Jellyfin source
    const options = getSortOptions('jellyfin');

    // When the source sort options are requested
    // Then date, length, and alphabetical options are available
    expect(options).toEqual(SORT_OPTIONS);
  });

  it('hides sorting when the source cannot sort on the server', () => {
    // Given local and Subsonic sources without server-side sort support
    const localOptions = getSortOptions('local');
    const subsonicOptions = getSortOptions('subsonic');

    // When their sort options are requested
    // Then no client-side fallback options are offered
    expect(localOptions).toEqual([]);
    expect(subsonicOptions).toEqual([]);
  });

  it('keeps date direction values for the server request', () => {
    // Given the latest-added date option
    const latestOption = SORT_OPTIONS[1];

    // When the option is inspected
    // Then it carries descending direction for the server
    expect(latestOption?.selection.direction).toBe(SortDirection.Descending);
  });
});
