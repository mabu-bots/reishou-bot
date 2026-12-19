// =============================
// ⚙️ 環境変数からの設定読み込み
// =============================
export interface Config {
  token: string;
  clientId: string;
  // ----------------------------------------
  // 開発用: 指定時のみそのサーバーへ即時登録
  // ----------------------------------------
  guildId: string | null;
  statePath: string;
}

// -------------------------------------------------
// 🔑 必須項目を取り出す。未設定・空なら起動を止める
// -------------------------------------------------
function mustHave(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`環境変数 ${name} が設定されていません (.env を確認してください)`);
  }
  return value;
}

// ---------------------------------------
// ⚙️ プロセス環境から Config を組み立てる
// ---------------------------------------
export function loadConfig(): Config {
  const guildId = process.env.GUILD_ID?.trim();
  return {
    token: mustHave("DISCORD_TOKEN"),
    clientId: mustHave("CLIENT_ID"),
    guildId: guildId ? guildId : null,
    statePath: process.env.STATE_PATH?.trim() || "data/state.json",
  };
}
