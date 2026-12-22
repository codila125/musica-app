/** Punctuation and symbols, but not spaces, so "7!!" gives "7". */
const SYMBOLS = /[!-/:-@[-`{-¿‐-⁞、-〿]/g;

/** The first letter of an artist's first two words; empty when the name has no letters. */
export function artistInitials(name: string): string {
  return name
    .replace(SYMBOLS, '')
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('');
}
