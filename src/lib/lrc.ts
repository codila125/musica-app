/** One sung line. Empty text marks a pause between verses. */
export type LyricLine = {
  readonly startSeconds: number;
  readonly text: string;
};

const LINE_TIMINGS = /^\s*((?:\[\d+:\d+(?:\.\d+)?\]\s*)+)(.*)$/;
const TIMING = /\[(\d+):(\d+(?:\.\d+)?)\]/g;
const WORD_TIMINGS = /<\d+:\d+(?:\.\d+)?>\s*/g;

function parseLrcLine(line: string): readonly LyricLine[] {
  const [, timings, words] = LINE_TIMINGS.exec(line) ?? [];
  if (timings === undefined || words === undefined) return [];
  const text = words.replace(WORD_TIMINGS, '').trim();
  return [...timings.matchAll(TIMING)].map(([, minutes, seconds]) => ({
    startSeconds: Number(minutes) * 60 + Number(seconds),
    text,
  }));
}

/** Reads LRC lyrics, "[01:02.50] words" per line, or null when the text has no timings. */
export function parseLrc(text: string): readonly LyricLine[] | null {
  const lines = text
    .split(/\r\n|\r|\n/)
    .flatMap(parseLrcLine)
    .sort((left, right) => left.startSeconds - right.startSeconds);
  return lines.length > 0 ? lines : null;
}

export function formatLrcLine(startMs: number, text: string): string {
  const minutes = String(Math.floor(startMs / 60_000)).padStart(2, '0');
  const seconds = ((startMs % 60_000) / 1000).toFixed(3).padStart(6, '0');
  return `[${minutes}:${seconds}] ${text}`;
}
