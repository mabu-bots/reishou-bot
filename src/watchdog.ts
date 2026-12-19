// ============================================================
// 🐶 READY ウォッチドッグ
// 📝 ログイン後に READY が届かない「サイレント停滞」を検知する。
// 上限を超えたらプロセスを終了させ、pm2 の自動再起動に委ねる。
// ============================================================
import type { Client } from "discord.js";

// --------------------------
// ⏱️ READY を待つ上限 (2 分)
// --------------------------
export const NOT_READY_LIMIT_MS = 120_000;
// -----------------------------
// ⏱️ 状態を確認する間隔 (30 秒)
// -----------------------------
export const WATCHDOG_INTERVAL_MS = 30_000;

// ---------------------------------------------------------
// 🐶 未 READY の継続時間を数える小さな状態機械 (テスト対象)
// ---------------------------------------------------------
export class ReadyWatchdog {
  private notReadySince: number | null;

  constructor(now: number) {
    this.notReadySince = now;
  }

  // -----------------------------------------------------------
  // 👀 READY の有無を観測する。READY が来たら計測をリセットする
  // -----------------------------------------------------------
  observe(isReady: boolean, now: number): void {
    if (isReady) {
      this.notReadySince = null;
    } else if (this.notReadySince === null) {
      this.notReadySince = now;
    }
  }

  // ------------------------------------------------------------
  // 🔥 発火を記録し、連続発火を防ぐために計測を現在時刻からやり直す
  // ------------------------------------------------------------
  onFire(now: number): void {
    this.notReadySince = now;
  }

  // --------------------------------
  // ⏰ 未 READY のまま上限を超えたか
  // --------------------------------
  isExpired(now: number, limitMs: number): boolean {
    return this.notReadySince !== null && now - this.notReadySince >= limitMs;
  }
}

// -----------------------------------------------------------
// 🛡️ クライアントへウォッチドッグを取り付ける。解除関数を返す
// -----------------------------------------------------------
export function attachReadyWatchdog(
  client: Client,
  options: {
    limitMs?: number;
    intervalMs?: number;
    log?: (message: string) => void;
    exit?: (code: number) => void;
  } = {},
): () => void {
  const limitMs = options.limitMs ?? NOT_READY_LIMIT_MS;
  const intervalMs = options.intervalMs ?? WATCHDOG_INTERVAL_MS;
  const log = options.log ?? ((message: string) => console.error(message));
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const watchdog = new ReadyWatchdog(Date.now());
  const timer = setInterval(() => {
    const now = Date.now();
    watchdog.observe(client.isReady(), now);
    if (!watchdog.isExpired(now, limitMs)) return;
    log(
      `[watchdog] READY が ${Math.round(limitMs / 1000)} 秒以上来ないためプロセスを終了します (pm2 が再起動します)`,
    );
    watchdog.onFire(now);
    exit(1);
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
