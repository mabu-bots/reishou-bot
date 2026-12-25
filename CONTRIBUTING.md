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
