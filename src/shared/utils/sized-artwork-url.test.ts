import { describe, expect, it } from 'bun:test';

import { pictureUrlFor, sizedArtworkUrl } from './sized-artwork-url';

describe('sizedArtworkUrl', () => {
  it('asks Jellyfin for a cover that fills the space', () => {
    // Given a small Jellyfin cover
    const url = 'https://jf/Items/1/Images/Primary?fillHeight=88&fillWidth=88&ApiKey=tok';

    // When it is needed 465 pixels wide
    const sized = sizedArtworkUrl(url, 465);

    // Then both sides grow and the rest stays
    expect(sized).toBe('https://jf/Items/1/Images/Primary?fillHeight=480&fillWidth=480&ApiKey=tok');
  });

  it('asks Subsonic for a cover that fills the space', () => {
    // Given a small Subsonic cover
    const url = 'https://sonic/rest/getCoverArt.view?id=c1&size=88&u=me';

    // When it is needed for a row
    const sized = sizedArtworkUrl(url, 126);

    // Then the smallest size that fits is used
    expect(sized).toBe('https://sonic/rest/getCoverArt.view?id=c1&size=192&u=me');
  });

  it('stops at the largest size', () => {
    // Given a cover wider than any prepared size

    // When it is asked for
    const sized = sizedArtworkUrl('https://sonic/cover?size=88', 2000);

    // Then the largest one is used
    expect(sized).toBe('https://sonic/cover?size=960');
  });

  it('leaves covers saved on the phone alone', () => {
    // Given a downloaded cover

    // When it is shown large
    const sized = sizedArtworkUrl('file:///music/cover-88.jpg', 900);

    // Then its address does not change
    expect(sized).toBe('file:///music/cover-88.jpg');
  });
});

describe('pictureUrlFor', () => {
  it('asks for enough pixels for the size the picture is shown at', () => {
    // Given a small cover shown large on an album page

    // When its address is needed
    const url = pictureUrlFor('https://sonic/cover?size=88', 214);

    // Then the cover is asked for at that size, not stretched from a small one
    expect(url).toBe('https://sonic/cover?size=480');
  });
});
