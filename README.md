# Musica

A native music player for local libraries and remote Jellyfin or Subsonic
sources.

## Features

- Local library playback with background audio
- Remote Jellyfin and Subsonic servers (credentials stored on-device)
- Queue, shuffle, repeat, search, sleep timer
- Light/dark palettes
- Crash error screen with an optional redacted error report

## Development

Requirements: [Bun](https://bun.sh) and an Expo development build environment.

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
the device. Contributor rules are in `AGENTS.md`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and the
[Code of Conduct](./CODE_OF_CONDUCT.md). Report security issues privately as
described in [SECURITY.md](./SECURITY.md).

## Support

Report bugs or ask questions at **psb@psbaral.com.np**.

## Privacy

Musica stores server credentials and settings on-device using
`expo-secure-store`. The crash error screen can build an error report that is
redacted before being shared; nothing is sent automatically. Reports are
emailed to psb@psbaral.com.np only when you choose to send them. The app
connects directly to music servers you configure, over the local network or
the internet; cleartext HTTP is permitted for self-hosted servers that do not
offer HTTPS.

## License

MIT — see [LICENSE](./LICENSE).

Third-party notices, including the bundled Instrument Sans font (SIL OFL 1.1)
and Material Symbols icons (Apache-2.0), are in
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
