# Native smoke test

The Bun tests stub every native module, so playback, lock-screen controls, secure
storage and file downloads are only exercised end to end on a device. Run this
checklist before shipping an APK, and when a change touches `src/lib/audio-playlist.ts`,
`src/lib/track-cache.ts`, `src/lib/secure-credentials.ts` or the player provider.

## Setup

1. Install the build under test on an Android device or emulator (`bun run android`
   for a debug build, or the release APK).
2. Add at least two short audio files to the device, for example:

   ```bash
   adb push track-1.mp3 track-2.mp3 /sdcard/Music/
   ```

   Let the system media scanner index them, or connect a Jellyfin/Subsonic test
   server from Settings.

## Checklist

- [ ] **Launch** — the app opens on Home after the splash screen and the first
      launch usage-sharing prompt can be answered.
- [ ] **Playback** — choose Local music (or a server), grant the permission, press a
      track and confirm audio starts, the progress bar advances and pressing the
      player pauses/resumes it.
- [ ] **Queue** — open Up Next, skip to the next track, reorder an item by dragging
      it and remove an item; playback matches the new order.
- [ ] **Lock screen** — lock the device while playing and confirm the media card
      shows the track title, artist and Previous / Play-Pause / Next controls.
      Press Next on the lock screen and confirm both the card and in-app player
      move to the next track. `adb shell dumpsys media_session` should list a
      Musica session with the same metadata and actions.
- [ ] **Background** — send the app to the background, let a track finish and
      confirm playback continues to the next track; reopen the app and confirm
      the player state matches.
- [ ] **Offline download** — download a track from a server or local library, open
      the Offline tab, enable Airplane Mode and play it from Offline. Then remove
      the download and confirm it leaves Offline but remains playable from its
      source once back online. In a debug build, the saved file and manifest live
      under `adb shell run-as np.com.psbaral.musica ls files/downloads`.
- [ ] **Secure storage** — reconnect to a server after killing the app from the
      recents screen; the connection is restored from secure storage.
- [ ] **Sleep timer** — start a short timer, confirm playback fades and pauses,
      and confirm the timer resets to Off after it fires.
