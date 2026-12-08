export function interceptFatalErrors(onFatalError: (error: unknown) => void): () => void {
  const previousHandler = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    // Read per error, not at install, so a development build keeps the red overlay.
    if (isFatal !== true || __DEV__) {
      previousHandler(error, isFatal);
      return;
    }
    onFatalError(error);
  });
  return () => ErrorUtils.setGlobalHandler(previousHandler);
}
