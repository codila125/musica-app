import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeNightIcon } from './with-night-icon';

let project = '';

beforeEach(async () => {
  project = await mkdtemp(join(tmpdir(), 'night-icon-'));
  await Bun.write(join(project, 'icons/android-icon-foreground.png'), 'sun and record');
  await Bun.write(join(project, 'icons/android-icon-background.png'), 'cloth');
});

afterEach(() => rm(project, { recursive: true }));

describe('writeNightIcon', () => {
  it('gives Android a second icon that it only uses in dark mode', async () => {
    // Given a generated Android project
    const resources = join(project, 'res');

    // When the night icon is added
    await writeNightIcon(join(project, 'icons'), resources);

    // Then both icon shapes have a night version made of the night pictures
    const square = await Bun.file(
      join(resources, 'mipmap-night-anydpi-v26/ic_launcher.xml'),
    ).text();
    const round = await Bun.file(
      join(resources, 'mipmap-night-anydpi-v26/ic_launcher_round.xml'),
    ).text();
    expect(round).toBe(square);
    expect(square).toContain(
      '<background android:drawable="@mipmap/ic_launcher_night_background"/>',
    );
    expect(square).toContain(
      '<foreground android:drawable="@mipmap/ic_launcher_night_foreground"/>',
    );
    expect(square).toContain('<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>');
  });

  it('copies the night pictures in at the size of the sharpest screens', async () => {
    // Given a generated Android project
    const resources = join(project, 'res');

    // When the night icon is added
    await writeNightIcon(join(project, 'icons'), resources);

    // Then Android has them, to scale down for others
    const folder = join(resources, 'mipmap-xxxhdpi');
    expect(await Bun.file(join(folder, 'ic_launcher_night_foreground.png')).text()).toBe(
      'sun and record',
    );
    expect(await Bun.file(join(folder, 'ic_launcher_night_background.png')).text()).toBe('cloth');
  });
});
