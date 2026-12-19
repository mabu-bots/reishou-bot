// ============================================================
// 📋 実行ログ (1 行形式)
// 📝 コマンド・本人通知・申告ボタンの実行ごとに 1 行を標準出力へ出す。
// 🔒 メッセージ本文は記録しない。残すのはスコアとメタ情報だけ。
// 本人通知ではユーザー ID の代わりに "anonymous" と出す。
// ============================================================

// ------------------------
// 📐 ログ 1 件分のメタ情報
// ------------------------
export interface ExecutionMeta {
  cmd: string;
  route: "slash" | "message" | "button";
  guildId: string | null;
  channelId: string | null;
  userId: string;
  ok: boolean;
  error?: unknown;
  // ------------------
  // 検出を伴う場合のみ
  // ------------------
  score?: number;
}

// ------------------------------------
// 🧾 メタ情報を 1 行の文字列に整形する
// ------------------------------------
export function formatExecutionLog(meta: ExecutionMeta, now: Date = new Date()): string {
  const parts = [
    now.toISOString(),
    `cmd=${meta.cmd}`,
    `route=${meta.route}`,
    `guild=${meta.guildId ?? "-"}`,
    `channel=${meta.channelId ?? "-"}`,
    `user=${meta.userId}`,
    meta.score !== undefined ? `score=${meta.score}` : null,
    `ok=${meta.ok}`,
    meta.error
      ? `error=${meta.error instanceof Error ? meta.error.message : String(meta.error)}`
      : null,
  ].filter((p): p is string => p !== null);
  return parts.join(" ");
}

// ----------------------
// 📋 標準出力へ 1 行出す
// ----------------------
export function logExecution(meta: ExecutionMeta): void {
  console.log(formatExecutionLog(meta));
}
