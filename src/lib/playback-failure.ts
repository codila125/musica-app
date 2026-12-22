/** Why a track stopped: the network never answered, or the audio itself could not be played. */
export type PlaybackFailure = 'unreachable' | 'unplayable';

/** media3's connection-failed and connection-timeout codes. */
const NETWORK_ERROR_CODES: readonly unknown[] = [2001, 2002];

/**
 * Reads the error in a native playlist status. expo-audio 58.0.12 sends one on Android,
 * `{ message, code }`, but leaves it out of `AudioPlaylistStatus`.
 */
export function playbackFailureIn(status: object): PlaybackFailure | null {
  if (!('error' in status) || typeof status.error !== 'object' || status.error === null) {
    return null;
  }
  const isNetworkError = 'code' in status.error && NETWORK_ERROR_CODES.includes(status.error.code);
  return isNetworkError ? 'unreachable' : 'unplayable';
}
