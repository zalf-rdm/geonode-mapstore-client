# Package builds and the production patch cycle

Two workflows publish the PyPI package, plus one opens the weekly refresh pull request. All are
configured through **repository variables**, so branches and package identity are not hardcoded:

| Variable | Used by | Meaning | Example |
| --- | --- | --- | --- |
| `MAIN_PACKAGE_NAME` | `publish-to-pypi-main.yml` | distribution name **written into** the main build | `zalf-django-geonode-mapstore-client-test` |
| `PRODUCTION_BRANCH` | `publish-to-pypi-production.yml`, `package-refresh.yml` | the long-lived production branch | `geonode-mapstore-client-v5.0.3+zalf00X` |
| `PRODUCTION_PACKAGE_NAME` | `publish-to-pypi-production.yml` | distribution name **written into** the production build | `zalf-django-geonode-mapstore-client` |

Set them with (run once per repository, not stored in the code):

```bash
gh variable set MAIN_PACKAGE_NAME       --repo zalf-rdm/geonode-mapstore-client --body "zalf-django-geonode-mapstore-client-test"
gh variable set PRODUCTION_PACKAGE_NAME --repo zalf-rdm/geonode-mapstore-client --body "zalf-django-geonode-mapstore-client"
gh variable set PRODUCTION_BRANCH       --repo zalf-rdm/geonode-mapstore-client --body "geonode-mapstore-client-v5.0.3+zalf00X"
```

The `*_PACKAGE_NAME` variables are applied to `pyproject.toml` (and the legacy `setup.cfg` copy)
before the build, so main and production can publish to different PyPI projects without touching
the code. Both workflows verify the built sdist/wheel metadata against the variable and fail before
upload on a mismatch. `PYPI_API_TOKEN` must be allowed to publish **both** projects (or the
`-test` project must exist and be writable by the token).

The version is not a variable: both workflows read the `VERSION` file committed on the branch they
build from.

## Versions

PyPI requires PEP 440 versions, so the image-tag scheme (`v5.0.3-zalf001.<run>`) cannot be used
verbatim:

| Workflow | Version published |
| --- | --- |
| main (`publish-to-pypi-main.yml`) | `VERSION` + `.dev<run_number>` — e.g. `5.0.3.dev42` (PEP 440 pre-release) |
| production (`publish-to-pypi-production.yml`) | `VERSION` + `.post<run_number>` — e.g. `5.0.3.post42` |

A depending project pins `zalf-django-geonode-mapstore-client==5.0.3.*` and follows the production
builds. Main builds carry the `.dev` segment, which pip ignores unless `--pre` is passed or the
version is pinned exactly — so a development build can never be selected as the latest release.

Bump the `VERSION` file as part of the release; no workflow file or repository variable has to
change. Both workflows validate the base (PEP 440, and no pre/post/dev/local segment already
present) and refuse to produce an invalid version. `twine upload --skip-existing` makes a re-run
of the same workflow idempotent.

## `publish-to-pypi-main.yml` — development packages

- Trigger: every push to `main` (plus manual dispatch).
- A newer commit cancels an in-flight build.
- Builds the JS bundle with `npm install` (the client's `package-lock.json` is gitignored
  upstream, so there is no lock to install from), builds sdist and wheel, checks metadata with
  `twine check`, publishes, and keeps the artifacts for 30 days.

## `publish-to-pypi-production.yml` — production packages

- Trigger: pushes to `geonode-mapstore-client-v5.0.3+zalf00X` (plus manual dispatch). The branch is
  literal because GitHub does not evaluate expressions in `on.push.branches`; it must be kept in
  sync with `PRODUCTION_BRANCH`, and the workflow rejects a run whose ref does not match the
  variable. The `+` is a filter special character and is escaped as `\+` in the pattern. No other
  branch starts this workflow, so it does not appear on unrelated pull requests.
- No concurrency group: GitHub drops queued runs that share one, and every production commit
  should leave a published package behind.
- Artifacts are kept for 90 days.

## Weekly dependency refresh — `package-refresh.yml`

Every Saturday the workflow checks out the production branch and opens a pull request **against
the production branch**:

- The client's `package-lock.json` is not tracked (it is gitignored upstream), so every build runs
  `npm install` and resolves the ranges declared in `package.json` fresh. There is no lockfile
  diff to review; the weekly pull request is the predictable **rebuild trigger**, the package's
  counterpart to the base-image refresh. The compiled JS is the only bundled third-party code, and
  it is re-resolved on every build.
- Before anything is pushed, the branch must pass `npm install`, `npm run compile` and
  `python -m build`.
- `security/build-refresh.lock` records the date and tool versions, so each week gets a fresh,
  date-stamped pull request even when nothing in the repository moved.
- Merging is a commit on production, which publishes the next `VERSION.post<run>`.
  Rolling the package out stays a manual step.
- The MapStore2 submodule is deliberately not moved: a submodule bump is a code change, not a
  dependency patch.
- A failed run comments on a single reused issue, so a missed Saturday is visible.

## Formatting checks — `flake8.yml`

Runs on **pull requests** into `main` and `geonode-mapstore-client-v5.0.3+zalf00X` (and on demand):
flake8 plus `black --check` with the version pinned in `pyproject.toml`. The production branch is
literal for the same `on:` reason, with `+` escaped as `\+`, and must be kept in sync with
`PRODUCTION_BRANCH`.

## Release flow

1. Development lands on `main`; each commit publishes `5.0.3.dev<run>` to the
   `MAIN_PACKAGE_NAME` project (e.g. `zalf-django-geonode-mapstore-client-test`). Install it
   explicitly with `pip install --pre` or a pinned version.
2. When a release is ready, merge `main` into the production branch (`PRODUCTION_BRANCH`).
   The merge publishes `5.0.3.post<run>`.
3. Pin deployments to a specific `post` version, or use `==5.0.3.*` to follow the line.
4. Between releases, merge the weekly dependency-refresh pull requests to keep the bundled JS
   dependencies current without shipping new application code.
