import { afterAll, mock } from 'bun:test';

/**
 * Replaces `specifier` with `factory`'s exports for the calling test file only. Bun keeps a module
 * mock for every file that runs later, so the real exports are put back once this file is done.
 * `specifier` must be a package name or an `@/` path: a relative one would resolve from here.
 */
export async function mockModuleForFile(
  specifier: string,
  factory: () => Record<string, unknown>,
): Promise<void> {
  const realExports: Record<string, unknown> = { ...(await import(specifier)) };
  mock.module(specifier, factory);
  afterAll(() => {
    mock.module(specifier, () => realExports);
  });
}
