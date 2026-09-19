export const TrackSort = {
  Date: 'date',
  Length: 'length',
  Alphabetical: 'alphabetical',
} as const;

export type TrackSort = (typeof TrackSort)[keyof typeof TrackSort];

export const SortDirection = {
  Ascending: 'ascending',
  Descending: 'descending',
} as const;

export type SortDirection = (typeof SortDirection)[keyof typeof SortDirection];

export type SortSelection = {
  readonly sort: TrackSort;
  readonly direction: SortDirection;
};
