// ⚙️ 環境変数からの設定読み込み
export interface Config {
  token: string;
  clientId: string;
  // 📌 開発用: 指定時のみそのサーバーへ即時登録
  guildId: string | null;
  statePath: string;
}

const SNOWFLAKE = /^\d{17,20}$/;

// 🔑 必須項目を取り出す。未設定・空なら起動を止める
function mustHave(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`環境変数 ${name} が設定されていません (.env を確認してください)`);
  }
  return value;
}

// 🔍 Discord ID（17〜20桁の数字）であることを確認する
function requireSnowflake(name: string, value: string): string {
  if (!SNOWFLAKE.test(value)) {
    throw new Error(
      `${name} は Discord の ID（17〜20桁の数字）でなければなりません (.env を確認してください)`,
    );
  }
  return value;
}

// ⚙️ プロセス環境から Config を組み立てる
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const guildId = env.GUILD_ID?.trim();
  return {
    token: mustHave(env, "DISCORD_TOKEN"),
    clientId: requireSnowflake("CLIENT_ID", mustHave(env, "CLIENT_ID")),
    guildId: guildId ? requireSnowflake("GUILD_ID", guildId) : null,
    statePath: env.STATE_PATH?.trim() || "data/state.json",
  };
}
