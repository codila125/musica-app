# Musica

[![Production deploy](https://github.com/codila125/musica-app/actions/workflows/deploy-production.yml/badge.svg)](https://github.com/codila125/musica-app/actions/workflows/deploy-production.yml)
[![Latest release](https://img.shields.io/github/v/release/codila125/musica-app)](https://github.com/codila125/musica-app/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A music player for your own library. Musica plays local files and music from
Jellyfin or Subsonic servers in one app, with no account, ads or cloud service.

[Website](https://musica.psbaral.com.np) ·
[Download](https://github.com/codila125/musica-app/releases/latest/download/musica.apk) ·
[Changelog](./CHANGELOG.md)

## Features

- Plays local audio files, including FLAC
- Streams from Jellyfin and Subsonic-compatible servers such as Navidrome
- Background playback with lock-screen and notification controls
- Lyrics in the expanded player that follow the song when timings are available
- Sleep timer
- Search, favorites and playlists stored on the device
- Offline tab for music you can play without a connection
- Volume normalization
- Prepares the next song on Wi-Fi, with a cache size you choose
- Sunset, Dusk and Night themes, or follow the system setting

## Requirements

- Android 10 or newer
- A 64-bit (arm64) device

An iOS version is not available yet.

## Installation

Musica is distributed as an APK rather than through the Play Store.

1. Download [`musica.apk`](https://github.com/codila125/musica-app/releases/latest/download/musica.apk)
   on your phone.
2. Open the file and allow installation from your browser or file manager
   when Android asks.
3. If Play Protect warns about an unknown developer, choose to install anyway.

To verify the download, compare the output of `sha256sum musica.apk` with the
SHA-256 listed on the
[release page](https://github.com/codila125/musica-app/releases/latest).

### Updates

Smaller updates are installed automatically the next time you open the app.
Larger updates are published as a new APK on the
[releases page](https://github.com/codila125/musica-app/releases). Install it
over the existing app to keep your library and settings.

To look for either yourself, press **Settings → Check for updates**.

### macOS and Linux

The desktop app lives in [`desktop/`](./desktop). It has its own releases, named
`desktop-v…`, and installs with [Homebrew](https://brew.sh).

On a Mac, this puts Musica in your Applications folder:

```bash
brew install --cask codila125/tap/musica-app
```

The app is not signed with a paid Apple developer account, so macOS blocks the
first launch. Close the message, choose **Open Anyway** in **System Settings →
Privacy & Security**, then open Musica again.

On Linux:

```bash
brew install codila125/tap/musica-desktop
```

**Settings → Check for updates** says whether Homebrew has a newer version and
copies the command that installs it. The app never runs it for you.

It needs macOS 14 or newer, or Linux with a Vulkan graphics driver. Live
Activities need macOS 27.3. To run it from source instead, install
[Rust](https://rustup.rs) and run `bun run desktop`.

## Privacy

- Passwords are never saved. Server addresses, usernames and access tokens stay
  on the device, with tokens kept in secure storage. The app connects directly
  to your servers.
- When your server has no lyrics for a song, the app sends the song title and
  artist to [LRCLIB](https://lrclib.net) as you open lyrics or download the
  song. For music on the phone without a title of its own, the file name is
  sent instead. You can turn this off in **Settings → Find lyrics online**.
- When you press **Settings → Check for updates**, the app asks GitHub for the
  newest version. Your music, servers and logins are never sent.
- The phone app asks Expo's update server for smaller updates when it opens and
  when you press **Check for updates**. That request carries a random install ID
  and which build you have, even if you don't share usage data.
- Plain HTTP is allowed for home servers. The app warns before connecting to
  an HTTP address outside your local network.
- Anonymous crash reports and performance data are sent to
  [EAS Observe](https://docs.expo.dev/eas/observe/introduction/) only if you
  agree when the app first opens. This covers load times, app version, device
  model, Android version, a random install ID, and crash reports with server
  addresses and logins removed. It never includes your music or listening
  history. Data is kept for 90 days. You can turn sharing off at any time in
  **Settings → Share usage and crash data**, which also deletes unsent data.
- After a crash, the error screen can prepare a redacted report. It is only
  emailed to the developer if you choose to send it.

## Support

- Bugs: [open an issue](https://github.com/codila125/musica-app/issues/new/choose)
- Questions and ideas: [Discussions](https://github.com/codila125/musica-app/discussions)
- Security issues: see [SECURITY.md](./SECURITY.md)

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup,
development workflow and release process, and follow the
[Code of Conduct](./CODE_OF_CONDUCT.md).

## License

[MIT](./LICENSE). Third-party notices, including the Instrument Sans font
(SIL OFL 1.1) and Material Symbols icons (Apache-2.0), are in
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
