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

## イシューとプルリクエスト

- イシューは小さい話題ごとに一つ作成してください。大きな作業は
  小さい話題へ分けてイシューを切り、親イシューには子イシューへの
  リンクと全体像だけを残してください。
- 作業の節目ごとに、進捗・判断と理由・検証結果・残件をメモとして
  イシューへコメントでまとめて追加してください。イシューを閉じる前に
  結果（コミット、テスト・CI、未確認事項）をコメントし、イシューだけ
  読めば経緯が追える形にしてください。
- イシューテンプレート（バグ報告 / 機能要望 / 作業）を使ってください。
  ラベルは種類 `bug` / `enhancement` / `task` / `documentation`、
  優先度 `priority: high` / `priority: low`、
  状態 `blocked` / `needs decision` です。
- Pull Request は小さく、1イシューの範囲に絞り、`Closes #<番号>` で
  イシューと連携してください。検証結果を書き、CI が緑のときだけ
  マージしてください。
- コミットメッセージは英語の
  [Conventional Commits](https://www.conventionalcommits.org/) 形式で、
  コミットには GPG 署名を付けてください。
- 秘密情報や個人情報をイシュー・Pull Request に書かないでください。
  伏せてから貼ってください。
