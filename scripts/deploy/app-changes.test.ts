import { describe, expect, it } from 'bun:test';

import { affectsApp } from './app-changes';

describe('affectsApp', () => {
  it('ships a change to app source', () => {
    // Given a merge that edits a screen
    const paths = ['src/app/settings.tsx'];

    // When the change is classified
    const shouldDeploy = affectsApp(paths);

    // Then it is deployed
    expect(shouldDeploy).toBe(true);
  });

  it('ships dependency, native configuration and asset changes', () => {
    // Given merges that change what the build contains
    const changes = [
      ['bun.lock'],
      ['package.json'],
      ['app.config.ts'],
      ['eas.json'],
      ['assets/a.png'],
      ['scripts/native/with-lean-apk.ts'],
      ['scripts/brand/with-night-icon.ts'],
    ];

    // When each is classified
    const decisions = changes.map(affectsApp);

    // Then every one is deployed
    expect(decisions).toEqual(changes.map(() => true));
  });

  it('skips a merge that only touches CI, tooling, tests and docs', () => {
    // Given a merge with no shipped files
    const paths = [
      '.github/workflows/ci.yml',
      '.githooks/pre-commit',
      'desktop/src/main.rs',
      'scripts/repo-rules/file-rules.ts',
      'test/app/layout.test.tsx',
      'src/lib/usage-monitoring.test.ts',
      'src/lib/secure-store.test-support.ts',
      'CONTRIBUTING.md',
      'biome.json',
      'knip.json',
      '.jscpd.json',
      '_typos.toml',
      'bunfig.toml',
      'release-please-config.json',
      '.release-please-manifest.json',
      'LICENSE',
    ];

    // When the change is classified
    const shouldDeploy = affectsApp(paths);

    // Then nothing is deployed
    expect(shouldDeploy).toBe(false);
  });

  it('ships a merge that mixes tooling with one app change', () => {
    // Given a workflow edit alongside a source edit
    const paths = ['.github/workflows/ci.yml', 'src/features/player/queue.service.ts'];

    // When the change is classified
    const shouldDeploy = affectsApp(paths);

    // Then it is deployed
    expect(shouldDeploy).toBe(true);
  });
});
