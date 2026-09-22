export type TrackSearchInputProps = {
  readonly width: number;
  readonly query: string;
  readonly onChangeText: (query: string) => void;
  readonly onBlur: () => void;
  readonly onSubmit: (query: string) => void;
  readonly onClear: () => void;
};
