# Running Musica as a solo maintainer

Musica currently has one maintainer. That changes which protections make sense:
a required approving review would block every pull request, because GitHub does
not let an author approve their own work. The protections below are chosen to
work for one person while still limiting the damage of a mistake or a stolen
account.

## Access and bypass

- The repository-admin role (`RepositoryRole` 5) is an `always` bypass actor on
  the `main` and `preview` branch rulesets and on the release-tag ruleset.
- Both branch rulesets require zero approving reviews and do not require code
  owner review. Do not turn these on until a second maintainer exists.
- GitHub Actions is not allowed to create or approve pull requests.
- Normal merges still wait for the required status checks. A bypass shows on
  the pull request and in the audit log. Use it for recovery and unavoidable CI
  failures, not routine changes.
- The production environment accepts deployments only from `main` and has a
  20-minute wait timer. A queued production job can be cancelled before it
  ships. An urgent hotfix can shorten or remove the timer in repository
  settings; restore it afterwards.
- The live rulesets are GitHub settings, not files. The JSON files in
  [.github/rulesets/](../.github/rulesets/) are a copy for review and for new
  clones. To change an existing ruleset, update it through the API or GitHub
  settings and then sync the file:

  ```bash
  gh api repos/codila125/musica-app/rulesets
  gh api repos/codila125/musica-app/rulesets/29498645 \
    --jq '{name,target,enforcement,conditions,bypass_actors,rules}'
  ```

## Guard the account and credentials

With no second reviewer, the GitHub and Expo accounts are the trust boundary.

- Use a passkey or security key for GitHub and Expo. Keep the recovery codes
  offline.
- `EXPO_TOKEN` is environment-scoped: there is one secret in `preview` and one
  in `production`. Confirm they are different values and give each only the
  access it needs. Rotate them if either is ever exposed. Treat the production
  token as the credential that can ship JavaScript to every user.
- Export and store the Android signing keystore and EAS credentials somewhere
  durable. Losing them means installed copies of Musica can no longer be
  updated. A sealed recovery kit with a trusted person is the solo-maintainer
  version of a bus factor.
- Keep an archive or mirror outside GitHub. The repository is MIT-licensed, so
  any copy can carry on if needed.

## Recovering a bad release

- **Over-the-air update:** use the EAS Update rollback flow to republish the
  previous good update or return clients to the update embedded in the APK.
  See [EAS Update rollbacks](https://docs.expo.dev/eas-update/rollbacks/).
- **Native change or new APK:** fix it on `preview`, let it through the normal
  checks, then merge `preview` into `main` to publish a new APK.
- Do not replace an already published artifact by hand. Cut a new patch version
  instead, so the version and changelog tell the same story as the download.
- Before promoting a production change, run the smoke checks from the release
  pull request: launch, local playback, server login, offline download and an
  over-the-air update from the previous version.

## When a second maintainer joins

Then turn on review-based protections, which no longer deadlock:

- `required_approving_review_count: 1`
- `require_code_owner_review` with CODEOWNERS covering workflows, rulesets,
  deploy scripts and app configuration
- `require_last_push_approval`, so an approval covers the final content

Release immutability is also worth enabling then or earlier, but it needs a
workflow change first: the current deploy uploads the APK after publishing the
release, and immutable releases reject assets added after publication.
