import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import { TrackSearch } from './TrackSearch';

function openSearch(): { readonly input: HTMLElement; readonly submittedQuery: () => string } {
  let submittedQuery = '';
  render(<TrackSearch onSubmit={(query) => (submittedQuery = query)} />);
  fireEvent.click(screen.getByTestId('search-button'));
  return {
    input: screen.getByPlaceholderText('Search tracks'),
    submittedQuery: () => submittedQuery,
  };
}

describe('TrackSearch', () => {
  it('opens a native search input from the centered button', () => {
    // Given a closed track search control
    render(<TrackSearch onSubmit={() => {}} />);

    // When the search button is pressed
    fireEvent.click(screen.getByTestId('search-button'));

    // Then the native search input is visible
    expect(screen.getByPlaceholderText('Search tracks')).toBeTruthy();
    expect(screen.getByTestId('search-input')).toBeTruthy();
    expect(screen.queryByTestId('search-button')).toBeNull();
  });

  it('closes an empty search when the input loses focus', () => {
    // Given an open track search control with no query
    render(<TrackSearch onSubmit={() => {}} />);
    fireEvent.click(screen.getByTestId('search-button'));
    const input = screen.getByTestId('search-input');

    // When the user taps another part of the screen
    fireEvent.blur(input);

    // Then the search button is restored
    expect(screen.getByTestId('search-button')).toBeTruthy();
    expect(screen.queryByTestId('search-input')).toBeNull();
  });

  it('submits the entered query', () => {
    // Given an open track search control
    const { input, submittedQuery } = openSearch();

    // When the user enters a query and submits it
    fireEvent.change(input, { target: { value: 'night drive' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Then the query is reported to the screen
    expect(submittedQuery()).toBe('night drive');
  });

  it('clears an active query', () => {
    // Given an open search input containing a query
    const { input, submittedQuery } = openSearch();
    fireEvent.change(input, { target: { value: 'night drive' } });

    // When the clear control is pressed
    fireEvent.click(screen.getByLabelText('Clear search'));

    // Then an empty query is reported
    expect(submittedQuery()).toBe('');
    expect((input as HTMLInputElement).value).toBe('');
  });
});
