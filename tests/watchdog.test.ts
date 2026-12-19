import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReadyWatchdog } from "../src/watchdog.js";

describe("ReadyWatchdog", () => {
  it("READY が来ないまま制限時間を超えたら期限切れになる", () => {
    // ----------------------------------------------
    // 計測はコンストラクタに渡した起動時刻から始まる
    // ----------------------------------------------
    const w = new ReadyWatchdog(1000);
    w.observe(false, 2000);
    assert.equal(w.isExpired(1000 + 119_999, 120_000), false);
    assert.equal(w.isExpired(1000 + 120_000, 120_000), true);
  });
  it("READY を観測するとリセットされる", () => {
    const w = new ReadyWatchdog(0);
    w.observe(true, 5000);
    assert.equal(w.isExpired(999_999, 120_000), false);
  });
});
