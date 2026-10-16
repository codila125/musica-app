import { describe, expect, it } from 'bun:test';
import { Glob } from 'bun';

const PALETTE_FILE = 'src/shared/palettes.ts';
const COLOR_LITERAL =
  /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|['"](white|black|red|gray|grey|blue|green)['"]/i;

async function filesWithColorLiterals(): Promise<readonly string[]> {
  const sources = new Glob('src/**/*.{ts,tsx}');
  const offenders: string[] = [];
  for await (const path of [...(await Array.fromAsync(sources.scan('.'))), 'app.config.ts']) {
    if (path === PALETTE_FILE || path.endsWith('.test.ts') || path.endsWith('.test.tsx')) continue;
    if (COLOR_LITERAL.test(await Bun.file(path).text())) offenders.push(path);
  }
  return offenders;
}

describe('palette-only colours', () => {
  it('defines every colour in the palettes file', async () => {
    // Given the app source and Expo config

    // When they are scanned for colour literals
    const offenders = await filesWithColorLiterals();

    // Then only the palettes file contains any
    expect(offenders).toEqual([]);
  });
});
