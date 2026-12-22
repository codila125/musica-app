import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';

/** Long enough to type the next letter, short enough to feel immediate. */
const TYPING_PAUSE_MS = 300;

export type Search = {
  /** Whether the search bar has taken the header's place. */
  readonly isSearching: boolean;
  /** What is typed so far. */
  readonly text: string;
  /** What the list is searched for; follows the text once typing pauses, or at once when it is submitted. */
  readonly query: string;
  readonly open: () => void;
  /** Closes the bar and shows the whole list again. */
  readonly close: () => void;
  readonly changeText: (text: string) => void;
  readonly submit: () => void;
};

/** One screen's search. On Android the back button closes it while the screen is in front. */
export function useSearch(isFocused: boolean): Search {
  const [isSearching, setIsSearching] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  const close = useCallback((): void => {
    setIsSearching(false);
    setText('');
    setQuery('');
  }, []);

  useEffect(() => {
    if (!isSearching || !isFocused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close, isFocused, isSearching]);

  useEffect(() => {
    const pause = setTimeout(() => setQuery(text), TYPING_PAUSE_MS);
    return () => clearTimeout(pause);
  }, [text]);

  const changeText = (next: string): void => {
    setText(next);
    if (next.length === 0) setQuery('');
  };

  return {
    isSearching,
    text,
    query,
    open: () => setIsSearching(true),
    close,
    changeText,
    submit: () => setQuery(text),
  };
}
