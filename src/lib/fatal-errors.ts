type GlobalErrorCallbacks = {
  /** Release fatal errors; the previous handler is skipped so the app can show its own screen. */
  readonly onFatalError: (error: unknown) => void;
  /** Every other error, which still reaches the previous handler afterwards. */
  readonly onOtherError: (error: unknown) => void;
};

export function interceptGlobalErrors({
  onFatalError,
  onOtherError,
}: GlobalErrorCallbacks): () => void {
  const previousHandler = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    // Read per error, not at install, so a development build keeps the red overlay.
    if (isFatal !== true || __DEV__) {
      onOtherError(error);
      previousHandler(error, isFatal);
      return;
    }
    onFatalError(error);
  });
  return () => ErrorUtils.setGlobalHandler(previousHandler);
}
