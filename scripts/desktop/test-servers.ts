/**
 * Tests the desktop's client against real servers, one at a time, each in a container with
 * made-up songs and an account that exists only while it runs: `bun run desktop:servers`, or with one server's name behind it.
 * Needs Docker and ffmpeg.
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $, sleep } from 'bun';

const DESKTOP = join(import.meta.dir, '../../desktop');
const CONTAINER = 'musica-test-server';
const START_LIMIT_SECONDS = 90;
const NUMBERS = ['One', 'Two', 'Three'] as const;
const ALBUMS = ['Harbour', 'Low Tide'] as const;
const LYRICS = '[00:00.50]The boats come home\n[00:02.00]One by one\n';

/** Finds when the last scan ended in Jellyfin's list of tasks, unless one is running. */
const FINISHED_SCAN =
  /"State":"Idle"[^{}]*"LastExecutionResult":\{[^{}]*"EndTimeUtc":"([^"]+)"[^{}]*"Key":"RefreshLibrary"/;

type Login = { readonly address: string; readonly password: string };
type Server = {
  readonly name: 'navidrome' | 'jellyfin';
  readonly image: string;
  readonly port: number;
  readonly environment: (password: string) => readonly string[];
  /** Resolves once the server knows every song. */
  readonly prepare: (login: Login) => Promise<void>;
};

async function makeMusic(folder: string): Promise<void> {
  for (const [albumIndex, album] of ALBUMS.entries()) {
    const albumFolder = join(folder, album);
    await mkdir(albumFolder);
    const cover = join(albumFolder, 'cover.jpg');
    const color = `color=${albumIndex === 0 ? 'navy' : 'orange'}:s=300x300`;
    await $`ffmpeg -v error -f lavfi -i ${color} -frames:v 1 ${cover}`;
    for (const [songIndex, number] of NUMBERS.entries()) {
      const song = join(albumFolder, `0${songIndex + 1}`);
      const tone = `sine=frequency=${220 + 60 * songIndex}:duration=4`;
      const tags = [
        `title=${album} ${number}`,
        `artist=${album} Band`,
        `album_artist=${album} Band`,
        `album=${album}`,
        `track=${songIndex + 1}`,
      ].flatMap((tag) => ['-metadata', tag]);
      await $`ffmpeg -v error -f lavfi -i ${tone} -b:a 64k ${tags} ${song}.mp3`;
    }
  }
  await Bun.write(join(folder, ALBUMS[0], '01.lrc'), LYRICS);
}

/** Asks again until the answer is there, as a server takes a while to start and to read songs. */
async function until<T>(what: string, ask: () => Promise<T | undefined>): Promise<T> {
  for (let second = 0; second < START_LIMIT_SECONDS; second += 1) {
    const answer = await ask().catch(() => undefined);
    if (answer !== undefined) {
      return answer;
    }
    await sleep(1000);
  }
  throw new Error(`Waited ${START_LIMIT_SECONDS} seconds for ${what}`);
}

async function prepareNavidrome({ address, password }: Login): Promise<void> {
  const query = new URLSearchParams({ u: 'admin', p: password, v: '1.16.1', c: 'test', f: 'json' });
  await until('Navidrome to read the songs', async () => {
    const status = await fetch(`${address}/rest/getScanStatus.view?${query}`);
    const count = /"count":(\d+)/.exec(await status.text())?.[1];
    return Number(count) === ALBUMS.length * NUMBERS.length ? true : undefined;
  });
}

async function prepareJellyfin({ address, password }: Login): Promise<void> {
  const client = 'MediaBrowser Client="test", Device="test", DeviceId="test", Version="1"';
  const post = async (path: string, body: object, token?: string): Promise<string> => {
    const answer = await fetch(`${address}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token === undefined ? client : `${client}, Token="${token}"`,
      },
      body: JSON.stringify(body),
    });
    if (!answer.ok) {
      throw new Error(`Jellyfin answered ${path} with ${answer.status}`);
    }
    return answer.text();
  };
  await until('Jellyfin to start', async () => {
    const answer = await fetch(`${address}/Startup/User`);
    return answer.ok ? answer.text() : undefined;
  });
  const languages = { UICulture: 'en-US', MetadataCountryCode: 'US' };
  await post('/Startup/Configuration', { ...languages, PreferredMetadataLanguage: 'en' });
  await post('/Startup/User', { Name: 'admin', Password: password });
  await post('/Startup/Complete', {});
  const session = await post('/Users/AuthenticateByName', { Username: 'admin', Pw: password });
  const token = /"AccessToken":"([^"]+)"/.exec(session)?.[1];
  if (token === undefined) {
    throw new Error('Jellyfin gave no token');
  }
  const lastScan = async (): Promise<string | undefined> => {
    const tasks = await fetch(`${address}/ScheduledTasks`, {
      headers: { Authorization: `${client}, Token="${token}"` },
    });
    return FINISHED_SCAN.exec(await tasks.text())?.[1];
  };
  const emptyScan = await until('Jellyfin to look for libraries', lastScan);
  // Looked up online, a made-up album can turn into a real one.
  const library = 'name=Music&collectionType=music&paths=%2Fmusic&refreshLibrary=true';
  const TypeOptions = ['MusicAlbum', 'MusicArtist', 'Audio'].map((Type) => ({
    Type,
    MetadataFetchers: [],
    ImageFetchers: [],
  }));
  await post(`/Library/VirtualFolders?${library}`, { LibraryOptions: { TypeOptions } }, token);
  // Songs are listed by file name before their tags are read, so only the finished scan counts.
  await until('Jellyfin to read the songs', async () => {
    const scan = await lastScan();
    return scan === emptyScan ? undefined : scan;
  });
}

const SERVERS: readonly Server[] = [
  {
    name: 'navidrome',
    image: 'deluan/navidrome:0.65.0',
    port: 4533,
    environment: (password) => [
      `ND_DEVAUTOCREATEADMINPASSWORD=${password}`,
      'ND_ENABLEINSIGHTSCOLLECTOR=false',
    ],
    prepare: prepareNavidrome,
  },
  {
    name: 'jellyfin',
    image: 'jellyfin/jellyfin:12.4',
    port: 8096,
    environment: () => [],
    prepare: prepareJellyfin,
  },
];

async function testAgainst(server: Server, music: string): Promise<void> {
  const password = crypto.randomUUID();
  const variables = server.environment(password).flatMap((variable) => ['-e', variable]);
  // Only this computer can reach it.
  const port = `127.0.0.1::${server.port}`;
  await $`docker run -d --rm --name ${CONTAINER} --memory 1g -p ${port} -v ${music}:/music:ro ${variables} ${server.image}`.quiet();
  try {
    const published = (await $`docker port ${CONTAINER} ${server.port}`.text()).trim();
    const address = `http://${published}`;
    await server.prepare({ address, password });
    console.log(`Testing against ${server.image}`);
    await $`cargo test --locked --features live-servers servers::live_tests -- --test-threads 1`
      .cwd(DESKTOP)
      .env({
        ...process.env,
        MUSICA_TEST_SERVER: server.name,
        MUSICA_TEST_ADDRESS: address,
        MUSICA_TEST_PASSWORD: password,
      });
  } finally {
    await $`docker stop -t 5 ${CONTAINER}`.quiet();
  }
}

const chosen = process.argv[2];
const music = await mkdtemp(join(tmpdir(), 'musica-songs-'));
try {
  await makeMusic(music);
  for (const server of SERVERS.filter(({ name }) => chosen === undefined || name === chosen)) {
    await testAgainst(server, music);
  }
} finally {
  await rm(music, { recursive: true, force: true });
}
