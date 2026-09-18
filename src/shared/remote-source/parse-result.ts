export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function unwrapParseResult<T>(result: ParseResult<T>): T {
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}
