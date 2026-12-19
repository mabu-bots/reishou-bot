import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Store, emptyState, validateState } from "../src/store.js";

let dir: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "reishou-store-"));
  path = join(dir, "state.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("Store: サーバー設定", () => {
  it("既定は本人通知が無効・ライン 60 (監視を既定にしない)", () => {
    const s = new Store(path);
    const cfg = s.configFor("g1");
    assert.equal(cfg.selfNotify, false);
    assert.equal(cfg.threshold, 60);
  });
  it("変更が保存され、再読み込みで残る", () => {
    const s = new Store(path);
    s.setThreshold("g1", 75);
    s.setSelfNotify("g1", true);
    const reopened = new Store(path);
    assert.equal(reopened.configFor("g1").threshold, 75);
    assert.equal(reopened.configFor("g1").selfNotify, true);
    assert.equal(reopened.configFor("g2").selfNotify, false);
  });
  it("ラインは 0〜100 に丸められる", () => {
    const s = new Store(path);
    assert.equal(s.setThreshold("g1", 999).threshold, 100);
    assert.equal(s.setThreshold("g1", -5).threshold, 0);
  });
});

describe("Store: 匿名集計 (個人の内訳を持たない)", () => {
  it("件数と合計だけが記録される", () => {
    const s = new Store(path);
    s.recordAggregate("g1", 70);
    const agg = s.recordAggregate("g1", 90);
    assert.equal(agg.count, 2);
    assert.equal(agg.totalScore, 160);
  });
  it("保存データに個人別統計の構造が存在しない", () => {
    const s = new Store(path);
    s.recordAggregate("g1", 80);
    const raw = JSON.parse(readFileSync(path, "utf-8"));
    assert.equal("stats" in raw, false);
    assert.deepEqual(Object.keys(raw.serverStats.g1).sort(), ["count", "totalScore"]);
  });
  it("ギルドが違えば集計は混ざらない", () => {
    const s = new Store(path);
    s.recordAggregate("g1", 90);
    assert.equal(s.aggregateFor("g2").count, 0);
  });
});

describe("Store: オプトアウト", () => {
  it("追加・判定・解除ができる", () => {
    const s = new Store(path);
    assert.equal(s.isOptedOut("g1", "u1"), false);
    assert.equal(s.addOptOut("g1", "u1"), true);
    // ------------------
    // 二重追加なし
    // ------------------
    assert.equal(s.addOptOut("g1", "u1"), false);
    assert.equal(s.isOptedOut("g1", "u1"), true);
    assert.equal(s.isOptedOut("g1", "u2"), false);
    assert.equal(s.isOptedOut("g2", "u1"), false);
    assert.equal(s.removeOptOut("g1", "u1"), true);
    assert.equal(s.removeOptOut("g1", "u1"), false);
    assert.equal(s.isOptedOut("g1", "u1"), false);
  });
  it("再読み込みでも残る (本人の意思を守るため)", () => {
    const s = new Store(path);
    s.addOptOut("g1", "u1");
    assert.equal(new Store(path).isOptedOut("g1", "u1"), true);
  });
});

describe("Store: v0.1.x 旧形式からの移行", () => {
  it("旧 enabled は引き継がず selfNotify=false になり、個人統計は捨てられる", () => {
    const legacy = {
      guildConfigs: { g1: { enabled: true, threshold: 70 } },
      stats: {
        g1: { u1: { count: 3, totalScore: 240, maxScore: 90, lastAt: "2026-11-25T00:00:00.000Z" } },
      },
      customPhrases: [],
      falsePositives: {},
      nextPhraseSeq: 1,
    };
    writeFileSync(path, JSON.stringify(legacy), "utf-8");
    const s = new Store(path);
    assert.equal(s.configFor("g1").selfNotify, false);
    assert.equal(s.configFor("g1").threshold, 70);
    // ------------------------
    // 個人統計は状態に残らない
    // ------------------------
    assert.equal(JSON.stringify(s.data).includes("u1"), false);
    assert.equal(s.aggregateFor("g1").count, 0);
  });
});

describe("Store: カスタム辞書", () => {
  it("追加・一覧・削除 (ID / 語句どちらでも)", () => {
    const s = new Store(path);
    const a = s.addPhrase({
      guildId: "g1",
      phrase: "例の件",
      weight: 25,
      addedBy: "A",
      addedById: "u1",
      addedAt: "2026-11-25T00:00:00.000Z",
    });
    const b = s.addPhrase({
      guildId: "g1",
      phrase: "あの話",
      addedBy: "B",
      addedById: "u2",
      addedAt: "2026-11-25T00:00:00.000Z",
    });
    assert.equal(a.id, "c1");
    // ------------------
    // 既定の重み
    // ------------------
    assert.equal(b.weight, 20);
    assert.equal(s.phrasesForGuild("g1").length, 2);
    assert.equal(s.removePhrase("g1", "例の件")?.id, "c1");
    assert.equal(s.removePhrase("g1", b.id)?.phrase, "あの話");
    assert.equal(s.removePhrase("g1", "ない語"), null);
  });
  it("重みは 1〜40 に丸められる", () => {
    const s = new Store(path);
    const e = s.addPhrase({
      guildId: "g1",
      phrase: "x",
      weight: 999,
      addedBy: "A",
      addedById: "u1",
      addedAt: "2026-11-25T00:00:00.000Z",
    });
    assert.equal(e.weight, 40);
  });
});

describe("Store: 誤判定申告 / 破損ファイル", () => {
  it("申告件数がギルドごとに数えられる", () => {
    const s = new Store(path);
    assert.equal(s.recordFalsePositive("g1"), 1);
    assert.equal(s.recordFalsePositive("g1"), 2);
    assert.equal(s.falsePositivesFor("g2"), 0);
  });
  it("破損した状態ファイルでも空で起動する", () => {
    writeFileSync(path, "{broken", "utf-8");
    const s = new Store(path);
    assert.deepEqual(s.data, emptyState());
  });
  it("validateState は型不正を弾く", () => {
    assert.equal(validateState(null), null);
    assert.equal(
      validateState({ guildConfigs: { g: { selfNotify: "yes", threshold: 60 } } }),
      null,
    );
    assert.notEqual(validateState(emptyState()), null);
  });
});
