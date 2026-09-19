import type { MusicSource } from '../library.types';

export type SourceDropdownProps = {
  readonly activeSource: MusicSource;
  readonly available: readonly MusicSource[];
  readonly onSelect: (source: MusicSource) => void;
};
