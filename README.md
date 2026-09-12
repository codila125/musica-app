# Musica

A native music player for local libraries and remote Jellyfin or Subsonic sources.

## Development

```bash
bun install
bun run start
```

Run a native development build with `bun run android` or `bun run ios`. Native
icon and splash changes require rebuilding the development app.

## Checks

```bash
bun run typecheck
bun run lint
bun test
```

Application routes live in `src/app`. Playback is handled through `expo-audio`
with background playback enabled, and remote credentials are stored securely on
the device.
