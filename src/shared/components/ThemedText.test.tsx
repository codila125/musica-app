import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { FONT_FAMILY } from '@/shared/font';
import { ThemedText } from './ThemedText';

describe('ThemedText', () => {
  it('sets text in the Musica font', () => {
    // Given a piece of themed text

    // When it renders
    render(<ThemedText>Now playing</ThemedText>);

    // Then it uses the bundled font family
    expect(getComputedStyle(screen.getByText('Now playing')).fontFamily).toContain(FONT_FAMILY);
  });
});
