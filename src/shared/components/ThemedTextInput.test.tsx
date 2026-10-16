import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { FONT_FAMILY } from '@/shared/font';
import { ThemedTextInput } from './ThemedTextInput';

describe('ThemedTextInput', () => {
  it('types in the Musica font', () => {
    // Given a themed text input

    // When it renders
    render(<ThemedTextInput placeholder="Playlist name" />);

    // Then it uses the bundled font family
    const input = screen.getByPlaceholderText('Playlist name');
    expect(getComputedStyle(input).fontFamily).toContain(FONT_FAMILY);
  });
});
