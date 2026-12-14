# Package builds and the production patch cycle

Two workflows publish the PyPI package, plus one opens the weekly refresh pull request. All are
configured through **repository variables**, so branches and package identity are not hardcoded:

| Variable | Used by | Meaning | Example |
| --- | --- | --- | --- |
| `MAIN_PACKAGE_NAME` | `publish-to-pypi-main.yml` | distribution name the main build must produce | `zalf-django-geonode-mapstore-client` |
| `PRODUCTION_BRANCH` | `publish-to-pypi-production.yml`, `package-refresh.yml` | the long-lived production branch | `release_GeoNode-Mapstore-Client-v5.0.3-zalf001` |
| `PRODUCTION_PACKAGE_NAME` | `publish-to-pypi-production.yml` | distribution name the production build must produce | `zalf-django-geonode-mapstore-client` |

Set them with (run once per repository, not stored in the code):

```bash
gh variable set MAIN_PACKAGE_NAME       --repo zalf-rdm/geonode-mapstore-client --body "zalf-django-geonode-mapstore-client"
gh variable set PRODUCTION_PACKAGE_NAME --repo zalf-rdm/geonode-mapstore-client --body "zalf-django-geonode-mapstore-client"
gh variable set PRODUCTION_BRANCH       --repo zalf-rdm/geonode-mapstore-client --body "release_GeoNode-Mapstore-Client-v5.0.3-zalf001"
```

The version is not a variable: both workflows read the `VERSION` file committed on the branch they
build from.

The distribution name is defined in `pyproject.toml`; the `*_PACKAGE_NAME` variables are the
expected PyPI project, not a build-time rename. Both workflows inspect the built sdist and wheel
and fail before upload if their metadata says anything else — this catches an accidental rename
in a release branch.

## Versions

PyPI requires PEP 440 versions, so the image-tag scheme (`v5.0.3-zalf001.<run>`) cannot be used
verbatim:

| Workflow | Version published |
| --- | --- |
| main (`publish-to-pypi-main.yml`) | `VERSION` + `.post<run_number>` — e.g. `5.0.1.post42` |
| production (`publish-to-pypi-production.yml`) | `VERSION` + `.post<run_number>` — e.g. `5.0.3.post42` |

A depending project pins `zalf-django-geonode-mapstore-client==5.0.3.*` and follows those builds.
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

- Trigger: every branch push, but the job only runs when `github.ref_name == vars.PRODUCTION_BRANCH`.
  GitHub does not evaluate expressions in `on.push.branches`, so the filter has to live in the
  job; a push elsewhere skips before a runner is allocated. Manual dispatch from any other ref
  fails on purpose, so a development commit can never be published as production.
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

## Release flow

1. Development lands on `main`; each commit publishes `5.0.1.post<run>`.
2. When a release is ready, merge `main` into the production branch (`PRODUCTION_BRANCH`).
   The merge publishes `5.0.3.post<run>`.
3. Pin deployments to a specific `post` version, or use `==5.0.3.*` to follow the line.
4. Between releases, merge the weekly dependency-refresh pull requests to keep the bundled JS
   dependencies current without shipping new application code.
