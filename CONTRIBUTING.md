# Contributing

[English](CONTRIBUTING.md) | [日本語](CONTRIBUTING.ja.md)

This repository follows the development flow shared across the author's
repositories.

## Development flow

1. **Open an issue first.** Every change starts from an issue. Use the
   issue template and write the purpose, the work to do, and the definition
   of done.
2. **Branch from `main`.** Name branches `<type>/<issue-number>-<slug>`.
   Examples: `feat/12-add-command`, `fix/9-state-migration`,
   `docs/3-readme`.
3. **Implement and test.** Build and run the tests locally, and keep both
   passing.
4. **Open a pull request.** Fill in the PR template and link the issue with
   `Closes #<number>`.
5. **Merge with "Rebase and merge"** to keep `main` linear, and delete the
   branch after merging.

## Commit messages

Write Conventional Commits (subject in English).

```
feat: add self-check command
fix: migrate legacy guild config on load
docs: document the self-notify design decision
```

Types used: `feat` / `fix` / `docs` / `test` / `chore` / `refactor`.

## Releases

Bump the version on `main`, commit, and tag `vX.Y.Z`. The GitHub Release
contains release notes only (no binaries attached).

## Dependency updates

- `package-lock.json` is committed and is the single source of truth.
  Install with `npm ci` only; CI and deployment never use `npm install`,
  so the installed tree always matches the lockfile.
- Dependabot checks npm and GitHub Actions weekly. Minor and patch
  updates are grouped into one pull request; major updates arrive as
  separate pull requests and need a manual review of breaking changes.
- CI runs `npm run audit` (`npm audit --audit-level=high`) against the
  lockfile after `npm ci`. A high or critical advisory fails CI.
- To update manually: create a branch, run `npm update` (or edit
  `package.json` for a major update), then `npm ci`, the test suite,
  and `npm run audit`. Record the change under `## [Unreleased]` in
  `CHANGELOG.md`.
- If an advisory has no fixed version yet, do not silence the audit
  globally. Record the advisory ID, the reason, and the check date in
  the issue or pull request, and re-check it at the next weekly update.
- Rollback: revert the update commit so both `package.json` and
  `package-lock.json` return to the previous state, run `npm ci`, and
  re-run the tests. Redeploying or restarting production is a separate
  step that needs explicit approval.

## Issues and pull requests

- Create one issue per small topic. Split large work into small topics,
  open an issue for each, and link the child issues from the parent issue,
  which keeps only the overall picture.
- As work progresses, add memo comments to the issue at each milestone:
  progress, decisions and their reasons, verification results, and
  remaining work. Before closing an issue, comment the outcome (commits,
  tests/CI, anything unverified) so the issue alone tells the story.
- Use the issue templates (bug report / feature request / task).
  Labels: type `bug` / `enhancement` / `task` / `documentation`,
  priority `priority: high` / `priority: low`,
  state `blocked` / `needs decision`.
- Keep pull requests small and scoped to one issue; link it with
  `Closes #<number>`. Write verification results in the pull request
  and merge only with CI green.
- Commit messages are in English
  [Conventional Commits](https://www.conventionalcommits.org/) format
  and commits are GPG-signed.
- Never write secrets or personal information in issues or pull
  requests; mask them first.
