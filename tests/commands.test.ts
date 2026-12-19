import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PermissionFlagsBits } from "discord.js";
import { commandData, containsForbiddenMention } from "../src/commands.js";

describe("commands: 構成", () => {
  it("コマンドは 8 件で、他人を対象にするコマンド (rank / stats) は無い", () => {
    const names = commandData.map((c) => c.name);
    assert.deepEqual(names, [
      "reishou-check",
      "reishou-server",
      "reishou-config",
      "reishou-optout",
      "reishou-optin",
      "reishou-dict-add",
      "reishou-dict-list",
      "reishou-dict-remove",
    ]);
    assert.ok(!names.some((n) => n.includes("rank") || n.includes("stats")));
  });
  it("check にはユーザー指定オプションが無い (他人を判定対象に指定できない)", () => {
    const check = commandData.find((c) => c.name === "reishou-check");
    assert.ok(check);
    const options = (check as { options?: { name: string; type: number }[] }).options ?? [];
    // ------------------------
    // type 6 = USER オプション
    // ------------------------
    assert.ok(!options.some((o) => o.type === 6));
  });
  it("辞書の追加・削除は ManageGuild が既定権限になっている", () => {
    for (const name of ["reishou-dict-add", "reishou-dict-remove"]) {
      const cmd = commandData.find((c) => c.name === name) as
        { default_member_permissions?: string | null } | undefined;
      assert.ok(cmd, name);
      assert.equal(cmd.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
    }
  });
});

describe("containsForbiddenMention", () => {
  it("メンション記法を検出する", () => {
    assert.equal(containsForbiddenMention("@everyone 見て"), true);
    assert.equal(containsForbiddenMention("<@123456> の件"), true);
    assert.equal(containsForbiddenMention("普通の語句"), false);
  });
});
