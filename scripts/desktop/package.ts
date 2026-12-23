/**
 * Builds the desktop app for this computer and packs it for a release:
 * `bun scripts/desktop/package.ts`. The archive lands in desktop/dist. Name a platform, such as
 * `macos-x86_64`, to build for the other kind of Mac.
 */
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { collectLicenses } from './collect-licenses';
import { archiveName, PLATFORMS, type Platform } from './formula';
import { licenseNotices } from './licenses';
import { APPLICATION_ID, appPropertyList, widgetPropertyList } from './property-list';

const DESKTOP = join(import.meta.dir, '../../desktop');
const DIST = join(DESKTOP, 'dist');
/** Everything sits in one folder of the archive, which Homebrew steps into. */
const FOLDER = 'musica-desktop';
const ICONS = join(DESKTOP, 'assets/icons');
const PACKAGING = join(DESKTOP, 'packaging');
const SWIFT = join(DESKTOP, 'live-activity/swift');
/** macOS runs only signed programs. "-" signs for no one in particular; a certificate's name works too. */
const SIGNER = process.env.MUSICA_SIGNING_IDENTITY ?? '-';

const RUST_TARGETS: Readonly<Record<Platform, string>> = {
  'macos-arm64': 'aarch64-apple-darwin',
  'macos-x86_64': 'x86_64-apple-darwin',
  'linux-arm64': 'aarch64-unknown-linux-gnu',
  'linux-x86_64': 'x86_64-unknown-linux-gnu',
};

function chosenPlatform(name: string | undefined): Platform {
  if (name === undefined) {
    return thisPlatform();
  }
  const platform = PLATFORMS.find((known) => known === name);
  if (platform === undefined) {
    throw new Error(`Unknown platform ${name}; choose one of ${PLATFORMS.join(', ')}`);
  }
  return platform;
}

function thisPlatform(): Platform {
  const system = process.platform === 'darwin' ? 'macos' : 'linux';
  return process.arch === 'arm64' ? `${system}-arm64` : `${system}-x86_64`;
}

async function readVersion(): Promise<string> {
  const manifest = await Bun.file(join(DESKTOP, 'Cargo.toml')).text();
  const version = /^version = "([^"]+)"/m.exec(manifest)?.[1];
  if (version === undefined) {
    throw new Error('desktop/Cargo.toml names no version');
  }
  return version;
}

type Build = {
  readonly version: string;
  readonly platform: Platform;
  readonly licenses: string;
};

/** The Live Activity needs Apple's newest tools; without them the app is packed without it. */
async function addWidgets(contents: string, { version, platform }: Build): Promise<void> {
  const sdk = (await $`xcrun --sdk macosx --show-sdk-version`.text()).trim();
  if (Bun.semver.order(`${sdk}.0`.split('.').slice(0, 3).join('.'), '27.3.0') < 0) {
    if (process.env.MUSICA_REQUIRE_LIVE_ACTIVITY !== undefined) {
      throw new Error(`The Live Activity needs the macOS 27.3 SDK; this is ${sdk}`);
    }
    console.warn(`Packed without the Live Activity: it needs the macOS 27.3 SDK, not ${sdk}`);
    return;
  }
  const extension = join(contents, 'PlugIns/MusicaWidgets.appex');
  await mkdir(join(extension, 'Contents/MacOS'), { recursive: true });
  await Bun.write(join(extension, 'Contents/Info.plist'), widgetPropertyList(version));
  const target = `${platform === 'macos-arm64' ? 'arm64' : 'x86_64'}-apple-macosx27.3`;
  const program = join(extension, 'Contents/MacOS/MusicaWidgets');
  const options = [
    ...['-O', '-parse-as-library', '-swift-version', '6', '-application-extension'],
    ...['-module-name', 'MusicaWidgets', '-target', target],
    ...['-Xlinker', '-e', '-Xlinker', '_NSExtensionMain'],
  ];
  const sources = ['SongActivity.swift', 'SongWidget.swift'].map((name) => join(SWIFT, name));
  await $`xcrun swiftc ${options} ${sources} -o ${program}`;
  const entitlements = join(PACKAGING, 'widget.entitlements');
  await $`codesign --force --sign ${SIGNER} --options runtime --entitlements ${entitlements} ${extension}`;
}

async function packMac(program: string, build: Build): Promise<void> {
  const app = join(DIST, FOLDER, 'Musica.app');
  const contents = join(app, 'Contents');
  await mkdir(join(contents, 'MacOS'), { recursive: true });
  await mkdir(join(contents, 'Resources'), { recursive: true });
  await copyFile(program, join(contents, 'MacOS/musica-desktop'));
  await copyFile(join(ICONS, 'Musica.icns'), join(contents, 'Resources/Musica.icns'));
  await Bun.write(join(contents, 'Info.plist'), appPropertyList(build.version));
  await Bun.write(join(contents, 'Resources/Licenses.txt'), build.licenses);
  await addWidgets(contents, build);
  await $`codesign --force --sign ${SIGNER} --options runtime ${app}`;
  await $`codesign --verify --strict --deep ${app}`;
}

async function packLinux(program: string, licenses: string): Promise<void> {
  const root = join(DIST, FOLDER);
  const files = [
    [program, 'bin/musica-desktop'],
    [join(PACKAGING, `${APPLICATION_ID}.desktop`), `share/applications/${APPLICATION_ID}.desktop`],
    [join(ICONS, 'musica.png'), `share/icons/hicolor/512x512/apps/${APPLICATION_ID}.png`],
  ] as const;
  for (const [from, to] of files) {
    await mkdir(join(root, to, '..'), { recursive: true });
    await copyFile(from, join(root, to));
  }
  await Bun.write(join(root, 'share/doc/musica-desktop/Licenses.txt'), licenses);
  await $`chmod 755 ${join(root, 'bin/musica-desktop')}`;
}

const version = await readVersion();
const platform = chosenPlatform(process.argv[2]);
const target = RUST_TARGETS[platform];
await $`cargo build --release --locked --target ${target}`.cwd(DESKTOP);
await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
const licenses = licenseNotices(await collectLicenses(DESKTOP, target));
const program = join(DESKTOP, 'target', target, 'release/musica-desktop');
if (platform.startsWith('macos')) {
  await packMac(program, { version, platform, licenses });
} else {
  await packLinux(program, licenses);
}
const archive = join(DIST, archiveName(version, platform));
await $`tar -czf ${archive} -C ${DIST} ${FOLDER}`;
console.log(`Packed ${archive}`);
