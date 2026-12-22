import type { LyricLine } from '@/lib/lrc';

// Playback time arrives twice a second; leading by half that keeps the highlight on the beat.
const HIGHLIGHT_LEAD_SECONDS = 0.25;

/** The line being sung, or -1 before the first one starts. */
export function activeLineIndex(lines: readonly LyricLine[], currentTime: number): number {
  return lines.findLastIndex((line) => line.startSeconds <= currentTime + HIGHLIGHT_LEAD_SECONDS);
}
