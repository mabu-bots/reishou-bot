import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyze, formatDetection, levelForScore } from "../src/detector.js";

// ------------------------------------------------------------
// 📌 ゴールデン: README の「判定例 (実測)」の表をそのまま固定する。
// ルールや重みを変えたら、ここが落ちて表との乖離に気付ける。
// ------------------------------------------------------------
describe("analyze: README の判定例 (ゴールデン)", () => {
  const cases: { text: string; score: number; level: string; label: string }[] = [
    { text: "はいはい、すごいすごい笑", score: 84, level: "high", label: "大冷笑" },
    { text: "で？", score: 60, level: "mid", label: "冷笑" },
    { text: "知らんけど草", score: 54, level: "low", label: "微冷笑" },
    { text: "それめっちゃ面白い笑", score: 10, level: "none", label: "冷笑なし" },
    { text: "合格おめでとう！本当にすごいね", score: 0, level: "none", label: "冷笑なし" },
  ];
  for (const c of cases) {
    it(`「${c.text}」は ${c.score} (${c.label})`, () => {
      const r = analyze(c.text);
      assert.equal(r.score, c.score, `reasons=${r.reasons.join(" / ")}`);
      assert.equal(r.level, c.level);
      assert.equal(r.label, c.label);
    });
  }
});

describe("analyze: 通常の会話は検出ラインに届かない", () => {
  it("空文字と空白だけの文は 0", () => {
    assert.equal(analyze("").score, 0);
    assert.equal(analyze("   ").score, 0);
  });
  it("普通の報告文は低い", () => {
    const r = analyze("今日の授業終わった。レポート明日までに出すね");
    assert.ok(r.score < 40, `score=${r.score}`);
    assert.equal(r.level, "none");
  });
  it("単なる笑いだけでは検出ライン (60) に届かない", () => {
    const r = analyze("それめっちゃ面白い笑");
    assert.ok(r.score < 60, `score=${r.score}`);
  });
  it("お祝いは和らげ要素で下がる", () => {
    const r = analyze("合格おめでとう！本当にすごいね");
    assert.ok(r.score < 40, `score=${r.score}`);
  });
  it("感謝が主体の文は低い", () => {
    const r = analyze("昨日はありがとう、助かったよ");
    assert.ok(r.score < 40, `score=${r.score}`);
  });
});

describe("analyze: 冷笑パターン", () => {
  it("「はいはい、すごいすごい笑」は大冷笑になる", () => {
    const r = analyze("はいはい、すごいすごい笑");
    assert.ok(r.score >= 80, `score=${r.score} reasons=${r.reasons.join(",")}`);
    assert.equal(r.level, "high");
    assert.ok(r.matched.includes("はいはい"));
    assert.ok(r.matched.includes("すごいすごい"));
  });
  it("「で？」は短文ボーナス込みで検出ライン以上になる", () => {
    const r = analyze("で？");
    assert.ok(r.score >= 60, `score=${r.score}`);
    assert.ok(r.reasons.some((x) => x.includes("短文")));
  });
  it("「知らんけど草」は微冷笑以上になる", () => {
    const r = analyze("知らんけど草");
    assert.ok(r.score >= 40, `score=${r.score}`);
    assert.ok(r.matched.includes("知らんけど"));
  });
  it("複数カテゴリが重なると相乗ボーナスが付く", () => {
    const single = analyze("はいはい");
    const multi = analyze("はいはい、それだけ？笑");
    assert.ok(multi.score > single.score, `${multi.score} > ${single.score}`);
    assert.ok(multi.reasons.some((x) => x.includes("相乗")));
  });
  it("絵文字 🙄 だけでも根拠が付く", () => {
    const r = analyze("あーはい🙄");
    assert.ok(r.matched.includes("🙄"));
    assert.ok(r.score > 0);
  });
  it("スコアは 0〜100 に収まる", () => {
    const r = analyze("はいはい、すごいすごい笑、それだけ？ざまあ🙄🥱知らんけど草");
    assert.ok(r.score <= 100);
    assert.ok(r.score >= 0);
  });
  it("同じ入力には同じ結果を返す (決定的)", () => {
    assert.deepEqual(analyze("はいはい笑"), analyze("はいはい笑"));
  });
});

describe("analyze: カスタム辞書", () => {
  it("辞書の語句が一致すると加算される", () => {
    const base = analyze("また例の件か");
    const withDict = analyze("また例の件か", [{ phrase: "例の件", weight: 30 }]);
    assert.equal(withDict.score, Math.min(100, base.score + 30));
    assert.ok(withDict.reasons.some((x) => x.includes("サーバー辞書")));
  });
  it("重みは上限 40 に丸められる", () => {
    const r = analyze("テスト語句", [{ phrase: "テスト語句", weight: 999 }]);
    assert.ok(r.score <= 40, `score=${r.score}`);
  });
  it("一致しない辞書は影響しない", () => {
    const r = analyze("普通の文です", [{ phrase: "存在しない語", weight: 40 }]);
    assert.equal(r.score, 0);
  });
});

describe("levelForScore / formatDetection", () => {
  it("境界値", () => {
    assert.equal(levelForScore(0).level, "none");
    assert.equal(levelForScore(39).level, "none");
    assert.equal(levelForScore(40).level, "low");
    assert.equal(levelForScore(60).level, "mid");
    assert.equal(levelForScore(80).level, "high");
    assert.equal(levelForScore(100).label, "大冷笑");
  });
  it("整形結果にスコアとラベルが入る", () => {
    const text = formatDetection(analyze("はいはい、すごいすごい笑"));
    assert.ok(text.includes("冷笑度"));
    assert.ok(text.includes("大冷笑"));
    assert.ok(text.includes("理由:"));
  });
});
