// Paths that never reach the shipped app: CI, tooling, tests, docs and their configuration.
const NON_APP_PATHS: readonly RegExp[] = [
  /^\.github\//,
  /^\.githooks\//,
  // The config plugins beside these are part of the Android build.
  /^scripts\/(deploy|repo-rules|desktop)\//,
  /^scripts\/brand\/(generate-icons|horizon-logo)\.ts$/,
  /^test\//,
  /^desktop\//,
  /\.md$/,
  /\.test\.tsx?$/,
  /\.test-support\.tsx?$/,
  /^(biome|knip|release-please-config)\.json$/,
  /^\.(jscpd\.json|release-please-manifest\.json|editorconfig|gitattributes|gitignore)$/,
  /^(_typos|bunfig)\.toml$/,
  /^LICENSE$/,
];

/** Whether a merge changed anything that ships, so it is worth a deploy. */
export function affectsApp(changedPaths: readonly string[]): boolean {
  return changedPaths.some((path) => !NON_APP_PATHS.some((pattern) => pattern.test(path)));
}
