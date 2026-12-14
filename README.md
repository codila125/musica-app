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

Development happens on the `preview` branch, which is the default branch and
ships to testers. `main` holds what is released to everyone. Open pull
requests against `preview`. See [CONTRIBUTING.md](./CONTRIBUTING.md) and the
[Code of Conduct](./CODE_OF_CONDUCT.md). Report security issues privately as
described in [SECURITY.md](./SECURITY.md).

## Support

Report bugs in [Issues](https://github.com/codila125/musica-app/issues/new/choose)
and ask questions in
[Discussions](https://github.com/codila125/musica-app/discussions).

## Privacy

Musica stores server credentials and settings on-device using
`expo-secure-store`. The app connects directly to music servers you configure,
over the local network or the internet; cleartext HTTP is permitted for
self-hosted servers that do not offer HTTPS.

**Usage and crash data.** By default the app sends anonymous diagnostics to
Expo's [EAS Observe](https://docs.expo.dev/eas/observe/introduction/): app
launch and screen load times, JavaScript errors and native crashes, the app
version and update, the platform and OS version, and a random identifier for
the installation (reset when the app is reinstalled). It never sends server
addresses, logins, your library or what you play — route parameters naming
albums, artists and playlists are removed before sending. Expo keeps the data
for 90 days. Turn it off in **Settings → Share usage and crash data**; that
stops collection and deletes anything not yet sent.

**Error reports.** The crash error screen can also build a redacted error
report. It is emailed to psb@psbaral.com.np only when you choose to send it.

## License

MIT — see [LICENSE](./LICENSE).

Third-party notices, including the bundled Instrument Sans font (SIL OFL 1.1)
and Material Symbols icons (Apache-2.0), are in
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
