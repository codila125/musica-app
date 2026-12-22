import type { ReactElement } from 'react';

import { Button } from './Button';

type ShuffleButtonProps = {
  readonly isLoading: boolean;
  readonly onPress: () => void;
};

/** Plays a list's songs in a random order. */
export function ShuffleButton({ isLoading, onPress }: ShuffleButtonProps): ReactElement {
  return (
    <Button
      testID="random-button"
      label="Shuffle"
      glyph="shuffle"
      variant="primary"
      size="medium"
      isBusy={isLoading}
      onPress={onPress}
    />
  );
}
