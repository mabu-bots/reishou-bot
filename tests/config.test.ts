// 🧪 設定読み込みの検証（必須不足・ID形式）
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.js";

const BASE = {
  DISCORD_TOKEN: "token",
  CLIENT_ID: "111111111111111111",
};

test("必須変数が揃えば設定を返し、任意項目は既定値になる", () => {
  const config = loadConfig({ ...BASE });
  assert.equal(config.clientId, "111111111111111111");
  assert.equal(config.guildId, null);
  assert.equal(config.statePath, "data/state.json");
});

test("必須変数の不足と ID 形式の誤りは起動を止める", () => {
  assert.throws(() => loadConfig({ CLIENT_ID: BASE.CLIENT_ID }), /DISCORD_TOKEN/);
  assert.throws(() => loadConfig({ DISCORD_TOKEN: "token" }), /CLIENT_ID/);
  assert.throws(() => loadConfig({ ...BASE, CLIENT_ID: "abc" }), /CLIENT_ID/);
  assert.throws(() => loadConfig({ ...BASE, GUILD_ID: "123" }), /GUILD_ID/);
});
