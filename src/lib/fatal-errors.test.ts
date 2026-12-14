import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';

import { interceptGlobalErrors } from './fatal-errors';

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

const previousHandler = mock<GlobalHandler>();
let installedHandler: GlobalHandler = previousHandler;

beforeEach(() => {
  installedHandler = previousHandler;
  Object.defineProperty(globalThis, 'ErrorUtils', {
    configurable: true,
    writable: true,
    value: {
      getGlobalHandler: () => installedHandler,
      setGlobalHandler: (handler: GlobalHandler) => {
        installedHandler = handler;
      },
    },
  });
});

afterEach(() => {
  previousHandler.mockReset();
  Reflect.deleteProperty(globalThis, 'ErrorUtils');
});

describe('interceptGlobalErrors', () => {
  it('passes an error with an undefined isFatal to the previous handler', () => {
    // Given the interceptor is installed
    const onFatalError = mock();
    interceptGlobalErrors({ onFatalError, onOtherError: mock() });
    const error = new Error('boom');

    // When an error arrives without an isFatal flag
    installedHandler(error, undefined);

    // Then it is treated as non-fatal and passed through
    expect(previousHandler).toHaveBeenCalledWith(error, undefined);
    expect(onFatalError).not.toHaveBeenCalled();
  });

  it('reinstalls the captured handler when restored', () => {
    // Given the interceptor replaced the previous handler
    const restore = interceptGlobalErrors({ onFatalError: mock(), onOtherError: mock() });

    // When it is restored
    restore();

    // Then the previous handler is installed again
    expect(installedHandler).toBe(previousHandler);
  });

  it('reports a non-fatal error once and still passes it to the previous handler', () => {
    // Given the interceptor is installed
    const onOtherError = mock();
    interceptGlobalErrors({ onFatalError: mock(), onOtherError });
    const error = new Error('soft');

    // When a non-fatal error arrives
    installedHandler(error, false);

    // Then it is reported once and passed through
    expect(onOtherError).toHaveBeenCalledTimes(1);
    expect(onOtherError).toHaveBeenCalledWith(error);
    expect(previousHandler).toHaveBeenCalledWith(error, false);
  });

  it('hands a release fatal error only to the fatal callback', () => {
    // Given the interceptor is installed in a release build
    const onFatalError = mock();
    const onOtherError = mock();
    interceptGlobalErrors({ onFatalError, onOtherError });
    const error = new Error('fatal');

    // When a fatal error arrives
    installedHandler(error, true);

    // Then only the fatal callback sees it
    expect(onFatalError).toHaveBeenCalledWith(error);
    expect(onOtherError).not.toHaveBeenCalled();
    expect(previousHandler).not.toHaveBeenCalled();
  });
});
