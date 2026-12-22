import type { ComponentProps, ReactElement } from 'react';

import { splitByQuery } from '@/shared/utils/split-by-query';

import { ThemedText } from './ThemedText';

type HighlightedTextProps = Omit<ComponentProps<typeof ThemedText>, 'children'> & {
  readonly text: string;
  /** What was searched for; every word of it is picked out. */
  readonly query?: string;
};

/** Text with the searched words in the selected colour. */
export function HighlightedText({ text, query = '', ...rest }: HighlightedTextProps): ReactElement {
  if (query.trim().length === 0) return <ThemedText {...rest}>{text}</ThemedText>;
  return (
    <ThemedText {...rest}>
      {splitByQuery(text, query).map((part) =>
        part.isMatch ? (
          <ThemedText key={part.start} type={rest.type} themeColor="selected">
            {part.text}
          </ThemedText>
        ) : (
          part.text
        ),
      )}
    </ThemedText>
  );
}
