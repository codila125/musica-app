# Changelog

## [1.4.0](https://github.com/codila125/musica-app/compare/v1.3.0...v1.4.0) (2026-12-30)


### Features

* check for updates from settings ([#42](https://github.com/codila125/musica-app/issues/42)) ([d65f272](https://github.com/codila125/musica-app/commit/d65f272f9013e6cec10ba97fcc2071a822ee27f5))


### Fixes

* **deps:** bump @noble/hashes from 2.5.0 to 2.5.1 ([#37](https://github.com/codila125/musica-app/issues/37)) ([cc377b9](https://github.com/codila125/musica-app/commit/cc377b9e483755fd2214c3b11ebc5649a000fd62))

## [1.3.0](https://github.com/codila125/musica-app/compare/v1.2.0...v1.3.0) (2026-12-23)


### Features

* add Musica for macOS and Linux ([#34](https://github.com/codila125/musica-app/issues/34)) ([1474d11](https://github.com/codila125/musica-app/commit/1474d11ff8df453ed976ff0702883cd462dbf155))


### Fixes

* **release:** keep new versions hidden until their APK is attached ([#32](https://github.com/codila125/musica-app/issues/32)) ([5a0ed76](https://github.com/codila125/musica-app/commit/5a0ed766a34793cdcdeee64492af298b0229735d))
* stop shuffle repeating songs and fix what the phone review found ([#35](https://github.com/codila125/musica-app/issues/35)) ([b623374](https://github.com/codila125/musica-app/commit/b623374de30d93e6d22de04b8c7e59e4bbdc6f73))


### Performance

* redraw less while music plays ([#36](https://github.com/codila125/musica-app/issues/36)) ([58ca71a](https://github.com/codila125/musica-app/commit/58ca71a43be0216c3364b9f54a0cf8f002c76e8b))

## [1.2.0](https://github.com/codila125/musica-app/compare/v1.1.0...v1.2.0) (2026-12-22)


### Features

* keep download tokens in secure storage and make online lyrics optional ([#25](https://github.com/codila125/musica-app/issues/25)) ([46734a3](https://github.com/codila125/musica-app/commit/46734a3e29612f0099d461655f000678e221fcdf))
* **player:** follow synced lyrics as the song plays ([#28](https://github.com/codila125/musica-app/issues/28)) ([32c91dd](https://github.com/codila125/musica-app/commit/32c91ddfd2b9632e878e1cae9671eb3552e95ef8))
* **player:** let listeners choose the playback cache size ([#27](https://github.com/codila125/musica-app/issues/27)) ([8f15b54](https://github.com/codila125/musica-app/commit/8f15b54e3a5d75ac8ffb56851c5d09aac1e29f47))
* **player:** show loading and recover from playback errors ([#26](https://github.com/codila125/musica-app/issues/26)) ([10ad7c0](https://github.com/codila125/musica-app/commit/10ad7c0fbfcb4c1a3c5781f1735d9b3595cdcd3c))
* rebuild every screen with the Horizon design ([#30](https://github.com/codila125/musica-app/issues/30)) ([e4fcb1f](https://github.com/codila125/musica-app/commit/e4fcb1f48528556de624fd3cab2161f43dad5554))
* **subsonic:** use timed lyrics from Navidrome and other OpenSubsonic servers ([#29](https://github.com/codila125/musica-app/issues/29)) ([ab7eceb](https://github.com/codila125/musica-app/commit/ab7ecebb7e447133e9edefac85fa7d04837c87c9))


### Fixes

* **deps:** patch the plist advisory and make preview deploys manual ([#23](https://github.com/codila125/musica-app/issues/23)) ([40d00ae](https://github.com/codila125/musica-app/commit/40d00ae3b67028f154df73408e458506eef41f40))

## [1.1.0](https://github.com/codila125/musica-app/compare/v1.0.0...v1.1.0) (2026-12-14)


### Features

* **monitoring:** ask before sharing usage data and redact reported errors ([#12](https://github.com/codila125/musica-app/issues/12)) ([b6f1542](https://github.com/codila125/musica-app/commit/b6f154250e23d0256a256a21fa9996248a01eb28))
* **monitoring:** report launch times, screen loads, errors and crashes to EAS Observe ([4f13af7](https://github.com/codila125/musica-app/commit/4f13af7f65c17d2a68fe97b1b767db71c48e152f))
* **settings:** let listeners stop sharing usage and crash data ([fc8d1c1](https://github.com/codila125/musica-app/commit/fc8d1c12e5a5214e379a097272d553f1e85a17f3))


### Fixes

* **deps:** bump @noble/hashes from 2.4.0 to 2.5.0 ([#3](https://github.com/codila125/musica-app/issues/3)) ([b896ee3](https://github.com/codila125/musica-app/commit/b896ee33cc75fb6ace9a17ea8255dd2c6a46468a))
* **sources:** validate server addresses and warn before plain HTTP over the internet ([#10](https://github.com/codila125/musica-app/issues/10)) ([6d441b7](https://github.com/codila125/musica-app/commit/6d441b732aa5766959396beb5b5b19afc9a9c1a1))
