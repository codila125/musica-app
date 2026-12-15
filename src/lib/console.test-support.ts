import { afterAll, spyOn } from 'bun:test';

function silenceConsole(method: 'warn' | 'error'): void {
  const spy = spyOn(console, method).mockImplementation(() => {});
  afterAll(() => spy.mockRestore());
}

/** Silences expected console warnings in the calling test file; restores it after the file. */
export function silenceExpectedWarnings(): void {
  silenceConsole('warn');
}

/** Silences expected console errors in the calling test file; restores it after the file. */
export function silenceExpectedErrors(): void {
  silenceConsole('error');
}
