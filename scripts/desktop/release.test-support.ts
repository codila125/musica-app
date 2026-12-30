import type { Release } from './formula';

/** A release whose checksums are easy to tell apart. */
export const RELEASE: Release = {
  version: '0.1.0',
  checksums: {
    'macos-arm64': 'a'.repeat(64),
    'macos-x86_64': 'b'.repeat(64),
    'linux-x86_64': 'c'.repeat(64),
    'linux-arm64': 'd'.repeat(64),
  },
};
