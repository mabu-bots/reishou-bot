# Contributing

[English](CONTRIBUTING.md) | [日本語](CONTRIBUTING.ja.md)

このリポジトリは、制作者の全リポジトリで共通の開発フローに従います。

## 開発の流れ

1. **まず Issue を立てる。** すべての変更は Issue から始める。
   Issue テンプレートを使い、目的・作業内容・完了条件を書く。
2. **main からブランチを切る。** 名前は `<type>/<issue番号>-<slug>` とする。
   例: `feat/12-add-command`、`fix/9-state-migration`、`docs/3-readme`。
3. **実装とテスト。** ローカルでビルドとテストを実行し、両方が通る状態にする。
4. **Pull Request を出す。** PR テンプレートを埋め、`Closes #<番号>` で
   Issue と紐付ける。
5. **マージは "Rebase and merge"** で main の履歴を直線に保ち、
   マージ後はブランチを削除する。

## コミットメッセージ

Conventional Commits（件名は英語）で書く。

```
feat: add self-check command
fix: migrate legacy guild config on load
docs: document the self-notify design decision
```

使う type: `feat` / `fix` / `docs` / `test` / `chore` / `refactor`。

## リリース

main 上でバージョンを上げてコミットし、`vX.Y.Z` のタグを打つ。
GitHub Release はリリースノートのみ（バイナリは添付しない）。
