import type { GlyphName } from '@/shared/materials/glyph-names';

export type Notice = {
  readonly id: number;
  readonly glyph: GlyphName;
  readonly title: string;
  readonly message?: string;
  readonly action?: { readonly label: string; readonly onPress: () => void };
};

let current: Notice | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(notice: Notice | null): void {
  current = notice;
  for (const listener of listeners) listener();
}

/** Tells the listener about a small problem without stopping them. Replaces any earlier notice. */
export function showNotice(notice: Omit<Notice, 'id'>): void {
  publish({ ...notice, id: nextId });
  nextId += 1;
}

export function dismissNotice(id: number): void {
  if (current?.id === id) publish(null);
}

export function getNotice(): Notice | null {
  return current;
}

export function subscribeToNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
