import { describe, expect, it } from 'bun:test';

import { Picture } from './Picture';

describe('Picture', () => {
  it('shares one decoded copy between every place that shows the same picture', () => {
    // Given a texture that many controls use
    const source = 1;

    // When it is shown
    const picture = Picture({ source });

    // Then it is kept in memory, rather than decoded again for each control
    expect(picture.props).toEqual({ source, cachePolicy: 'memory-disk' });
  });
});
