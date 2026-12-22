import { describe, expect, it, jest, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import { BackHandler } from 'react-native';

import { useSearch } from './use-search';

describe('useSearch', () => {
  it('searches by itself once typing pauses', () => {
    // Given an open search
    jest.useFakeTimers();
    const { result } = renderHook(() => useSearch(true));

    // When a word is typed letter by letter
    act(() => result.current.changeText('lo'));
    act(() => jest.advanceTimersByTime(200));
    act(() => result.current.changeText('love'));
    act(() => jest.advanceTimersByTime(200));
    const queryWhileTyping = result.current.query;
    act(() => jest.advanceTimersByTime(100));

    // Then the list is searched once, for the whole word
    expect(queryWhileTyping).toBe('');
    expect(result.current.query).toBe('love');
    jest.useRealTimers();
  });

  it('does not wait once the text is submitted', () => {
    // Given an open search with a word typed in
    const { result } = renderHook(() => useSearch(true));
    act(() => result.current.open());
    act(() => result.current.changeText('love'));
    const queryBeforeSubmit = result.current.query;

    // When it is submitted
    act(() => result.current.submit());

    // Then the list is searched for it, and was not before
    expect(queryBeforeSubmit).toBe('');
    expect(result.current.query).toBe('love');
  });

  it('shows the whole list again when the text is cleared', () => {
    // Given a submitted search
    const { result } = renderHook(() => useSearch(true));
    act(() => result.current.changeText('love'));
    act(() => result.current.submit());

    // When the text is cleared
    act(() => result.current.changeText(''));

    // Then nothing is searched for any more
    expect(result.current.query).toBe('');
  });

  it('forgets the search when it closes', () => {
    // Given a submitted search
    const { result } = renderHook(() => useSearch(true));
    act(() => result.current.open());
    act(() => result.current.changeText('love'));
    act(() => result.current.submit());

    // When it closes
    act(() => result.current.close());

    // Then the bar, its text and the query are gone
    expect(result.current).toMatchObject({ isSearching: false, text: '', query: '' });
  });

  it('closes with the Android back button', () => {
    // Given an open search
    const backSpy = spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => {} });
    const { result } = renderHook(() => useSearch(true));
    act(() => result.current.open());

    // When back is pressed
    const [, handleBack] = backSpy.mock.lastCall ?? [];
    act(() => {
      handleBack?.({ type: 'hardwareBackPress', timeStamp: 0 });
    });

    // Then the search closes instead of the app
    expect(result.current.isSearching).toBe(false);
    backSpy.mockRestore();
  });
});
