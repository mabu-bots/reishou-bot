#!/usr/bin/env bash
# ------------------------------------------------------
# reishou-bot 一括ビルド: 依存解決 → ビルド → 単体テスト
# ------------------------------------------------------
set -euo pipefail
cd "$(dirname "$0")"
npm install
npm test
echo "ビルドとテストが完了しました。起動: npm start (.env が必要です)"
