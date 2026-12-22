type TextPart = {
  readonly text: string;
  readonly isMatch: boolean;
  /** Where the part begins in the whole text. */
  readonly start: number;
};

const SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\/]/g;

/** Cuts text into the parts that match any word of a search and the parts between them. */
export function splitByQuery(text: string, query: string): readonly TextPart[] {
  const words = query.split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return [{ text, isMatch: false, start: 0 }];

  // Longest first, so "love" wins over "lo" when both are searched for.
  const pattern = [...words]
    .sort((first, second) => second.length - first.length)
    .map((word) => word.replace(SPECIAL_CHARACTERS, '\\$&'))
    .join('|');
  let start = 0;
  // Splitting on a captured group puts every match at an odd place.
  return text
    .split(new RegExp(`(${pattern})`, 'giu'))
    .map((part, index) => {
      const textPart = { text: part, isMatch: index % 2 === 1, start };
      start += part.length;
      return textPart;
    })
    .filter((part) => part.text.length > 0);
}
