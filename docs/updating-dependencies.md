# Updating dependencies safely

Lemmaboard uses packages from npm and two Docker base images (Node and PostgreSQL). Most supply-chain attacks
publish a poisoned **new** version of a popular package from a stolen account; they are usually found and removed
within hours or days. These rules make sure such a version never gets in by accident.

## What protects us

| Protection | Where | What it does |
| --- | --- | --- |
| Lockfile with checksums | `pnpm-lock.yaml` | Every package is pinned to one version and checksum. Docker and CI install with `--frozen-lockfile`, so they get exactly what is in the file. |
| Minimum release age, 7 days | `pnpm-workspace.yaml` (`minimumReleaseAge`) | pnpm refuses versions published less than 7 days ago, both when choosing versions and when checking the lockfile. |
| Trust policy | `pnpm-workspace.yaml` (`trustPolicy: no-downgrade`) | pnpm refuses a version published with weaker proof of origin than earlier versions of the same package. |
| Registry only | `pnpm-workspace.yaml` (`blockExoticSubdeps`) | No packages from git repositories or download links. |
| No install scripts | `pnpm-workspace.yaml` (`allowBuilds`) | Packages cannot run code while being installed, except the ones listed (only `esbuild`). |
| Pinned base images | `Dockerfile`, `compose.yaml` | Images are used by checksum (`@sha256:...`), not just by name. |
| Pinned GitHub Actions | `.github/workflows/` | Build steps are used by exact commit, not by a version name that can be moved. |
| Licence check | `pnpm licences:check` | Every package needs an allowed licence. |
| Few packages | phase plans | Every new library needs the owner's OK in a phase plan. |

## Adding or updating an npm package

1. Only libraries approved in a phase plan.
2. `pnpm add <name>` or `pnpm update <name>`. pnpm picks the newest version that is at least 7 days old.
3. If pnpm says `ERR_PNPM_NO_MATURE_MATCHING_VERSION` or `MINIMUM_RELEASE_AGE_VIOLATION`: a version we asked for is
   too new. Use an older version, or wait. **Do not** add it to `minimumReleaseAgeExclude`, unless it fixes a known
   security problem and the owner agrees (write down why next to the entry).
4. If pnpm says `TRUST_DOWNGRADE`: stop and look at what changed for that package before doing anything else.
5. `pnpm licences:update`, `pnpm check`, then commit `package.json`, `pnpm-lock.yaml` and `docs/licences.md`
   in a commit of their own, saying what was updated and why.

There are no automatic update bots (such as Dependabot or Renovate): updates happen on purpose.

## Updating the Docker base images

The images are pinned, so they do **not** get security fixes automatically. Update them about once a month, and when
a security problem in Node, Alpine or PostgreSQL is announced.

1. Look up the current checksum of the multi-platform index (x86 + ARM) on Docker Hub:

   ```sh
   curl -s https://hub.docker.com/v2/repositories/library/node/tags/26-alpine | grep -o '"digest":"[^"]*"' | head -1
   curl -s https://hub.docker.com/v2/repositories/library/postgres/tags/17-alpine | grep -o '"digest":"[^"]*"' | head -1
   ```

2. Replace the part after `@sha256:` in `Dockerfile` (`NODE_IMAGE`) and in both `postgres` lines of `compose.yaml`
   (they must stay the same, so the dump tool matches the database).
3. Push; CI builds the image and starts the whole stack with the new images.

## Updating the GitHub Actions

Each `uses:` line names an exact commit, with the version as a comment (`# v5.1.0`). To update one:

1. Find the newest release of the same major version that is at least 7 days old, on the action's GitHub page
   under **Releases** (or `git ls-remote --tags https://github.com/<owner>/<action>.git`).
2. Take the commit of that release (for tags shown twice, the line ending in `^{}`), replace the long checksum after
   the `@`, and update the comment.
3. Push and check that CI is green.
