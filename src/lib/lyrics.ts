function nonEmptyText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function lyricLine(value: unknown): string | null {
  const text = nonEmptyText(value);
  if (text !== null) return text;
  if (typeof value !== 'object' || value === null) return null;

  const record = value as Record<string, unknown>;
  return nonEmptyText(record.Text) ?? nonEmptyText(record.text);
}

function lyricLines(value: readonly unknown[]): string | null {
  const lines = value.map(lyricLine).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.join('\n') : null;
}

export function parseLyricsResponse(payload: unknown): string | null {
  const text = nonEmptyText(payload);
  if (text !== null) return text;
  if (Array.isArray(payload)) return lyricLines(payload);
  if (typeof payload !== 'object' || payload === null) return null;

  const record = payload as Record<string, unknown>;
  const line = nonEmptyText(record.Text) ?? nonEmptyText(record.text);
  if (line !== null) return line;

  const subsonicResponse = record['subsonic-response'];
  if (subsonicResponse !== undefined) {
    const lyrics = parseLyricsResponse(subsonicResponse);
    if (lyrics !== null) return lyrics;
  }

  for (const key of ['Lyrics', 'lyrics', 'value', 'Value'] as const) {
    const lyrics = parseLyricsResponse(record[key]);
    if (lyrics !== null) return lyrics;
  }

  return null;
}

export async function fetchLyrics(uri: string): Promise<string | null> {
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    const payload: unknown = contentType.includes('json')
      ? await response.json()
      : await response.text();
    return parseLyricsResponse(payload);
  } catch (error) {
    console.warn('Failed to fetch lyrics', error);
    return null;
  }
}
