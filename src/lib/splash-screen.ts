import { hide, preventAutoHideAsync, setOptions } from 'expo-splash-screen';

/** Keeps the native splash up until `hideNativeSplash`. Call it while modules load. */
export function holdNativeSplash(): void {
  preventAutoHideAsync().catch((error: unknown) =>
    console.warn('Failed to hold the splash screen', error),
  );
}

/** Safe to call when the splash has already gone. */
export function hideNativeSplash({ fadeMs }: { readonly fadeMs: number }): void {
  setOptions({ duration: fadeMs, fade: fadeMs > 0 });
  hide();
}
