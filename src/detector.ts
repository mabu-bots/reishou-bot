// ============================================================
// 🔍 冷笑検出エンジン (ルールベース判定)
// 📝 与えられた文面から「冷笑度」を 0〜100 のスコアとして返す純粋関数群。
// Discord への依存を持たないので、テストはこのモジュールだけで完結する。
//
// 💡 判定の考え方:
// - LLM は使わず、語句・パターンの一致だけで決定的に計算する。
// 同じ文には必ず同じスコアと理由が返る。
// - スコア = カテゴリ別ルールの一致合計 + 構造ボーナス (短文 / 相乗)
// − 和らげ要素 (祝い・感謝・応援など) の減点。
// - 「笑」「草」のような日常でも使う語は単独では低く抑え、突き放しや
// 皮肉と重なったときに相乗で伸びるように重みを付けている。
// - サーバー専用辞書 (customPhrases) の一致も加算できる。辞書は管理者が
// 育てるもので、個人の記録とは結び付けない。
// ============================================================

// -------------------
// 📐 公開する型と定数
// -------------------

// -------------------------------------------
// 📖 サーバー専用辞書の 1 件分 (判定に渡す形)
// -------------------------------------------
export interface CustomPhrase {
  phrase: string;
  // ------------------
  // 1〜40 に丸めて使う
  // ------------------
  weight: number;
}

// ------------------
// 🎚️ スコア帯の区分
// ------------------
export type ReishouLevel = "none" | "low" | "mid" | "high";

// ------------------
// 📊 判定結果一式
// ------------------
export interface DetectionResult {
  // ------------------
  // 0〜100
  // ------------------
  score: number;
  level: ReishouLevel;
  // ---------------------------------
  // 冷笑なし / 微冷笑 / 冷笑 / 大冷笑
  // ---------------------------------
  label: string;
  // -------------------------------------
  // スコアの根拠 (日本語、必ず内訳を示す)
  // -------------------------------------
  reasons: string[];
  // ----------------------------
  // 一致したルール・語句の表示名
  // ----------------------------
  matched: string[];
}

// --------------------------------------------------
// 🎯 本人通知の既定ライン (このスコア以上が通知対象)
// --------------------------------------------------
export const DEFAULT_THRESHOLD = 60;
// ---------------------------
// ⚖️ カスタム辞書の重みの上限
// ---------------------------
export const MAX_CUSTOM_WEIGHT = 40;

// ------------------
// 📏 ルール表
// ------------------

// --------------------
// 🏷️ 冷笑要素の 5 分類
// --------------------
type Category = "dismissive" | "mockery" | "sarcasm" | "provocation" | "attitude";

// ----------------------------------
// 🏷️ カテゴリの表示名 (理由文に使う)
// ----------------------------------
const CATEGORY_LABEL: Record<Category, string> = {
  dismissive: "突き放し",
  mockery: "嘲笑",
  sarcasm: "皮肉",
  provocation: "煽り",
  attitude: "態度",
};

// -----------------------------------------------------------
// 📏 個別ルール: 語句の部分一致か正規表現のどちらかで判定する
// -----------------------------------------------------------
interface Rule {
  category: Category;
  // --------------------------------
  // matched / reasons に載せる表示名
  // --------------------------------
  name: string;
  weight: number;
  phrases?: string[];
  pattern?: RegExp;
}

const RULES: Rule[] = [
  // ------------------
  // 😤 突き放し
  // ------------------
  { category: "dismissive", name: "で？", weight: 48, phrases: ["で？", "で?"] },
  { category: "dismissive", name: "だから？", weight: 40, phrases: ["だから？", "だから?"] },
  { category: "dismissive", name: "それで？", weight: 38, phrases: ["それで？", "それで?"] },
  {
    category: "dismissive",
    name: "知らんけど",
    weight: 32,
    phrases: ["知らんけど", "知らんがな", "しらんけど"],
  },
  {
    category: "dismissive",
    name: "あっそ",
    weight: 34,
    phrases: ["あっそ", "あ、そう", "あっそう"],
  },
  { category: "dismissive", name: "はいはい", weight: 28, phrases: ["はいはい"] },
  { category: "dismissive", name: "ふーん", weight: 24, phrases: ["ふーん", "ふ〜ん", "ふうん"] },
  {
    category: "dismissive",
    name: "どうでもいい",
    weight: 30,
    phrases: ["どうでもいい", "どうでも良い", "どーでもいい"],
  },
  {
    category: "dismissive",
    name: "興味ない",
    weight: 24,
    phrases: ["興味ない", "興味無い", "きょうみない"],
  },
  {
    category: "dismissive",
    name: "勝手にすれば",
    weight: 30,
    phrases: ["勝手にすれば", "勝手にしろ", "好きにすれば"],
  },
  // ------------------------------------------------------------
  // 😏 嘲笑 («笑»«草» は日常の笑いでも使うため単独の重みは小さめ)
  // ------------------------------------------------------------
  { category: "mockery", name: "笑笑", weight: 16, pattern: /笑笑|ｗｗ|ww/i },
  { category: "mockery", name: "笑", weight: 10, phrases: ["笑"] },
  { category: "mockery", name: "草", weight: 12, phrases: ["草"] },
  { category: "mockery", name: "ざまあ", weight: 30, phrases: ["ざまあ", "ざまぁ", "自業自得"] },
  // ------------------
  // 🙃 皮肉
  // ------------------
  {
    category: "sarcasm",
    name: "すごいすごい",
    weight: 26,
    phrases: ["すごいすごい", "凄い凄い", "すごーいすごーい"],
  },
  {
    category: "sarcasm",
    name: "さすが (反復・誇張)",
    weight: 20,
    pattern: /さすがさすが|さっすが|さすがー/,
  },
  {
    category: "sarcasm",
    name: "天才かよ",
    weight: 22,
    phrases: ["天才かよ", "天才じゃん笑", "天才ですね"],
  },
  {
    category: "sarcasm",
    name: "お疲れ様です (棒読み系)",
    weight: 14,
    phrases: ["お疲れ様でした笑", "ごくろうさま", "ご苦労様"],
  },
  // ------------------
  // 😡 煽り
  // ------------------
  {
    category: "provocation",
    name: "それだけ？",
    weight: 28,
    phrases: ["それだけ？", "それだけ?", "こんだけ？"],
  },
  { category: "provocation", name: "はい論破", weight: 26, phrases: ["はい論破", "論破しました"] },
  {
    category: "provocation",
    name: "おk",
    weight: 20,
    pattern: /(^|[\s、。])おk($|[\s、。])|オッケーです笑/,
  },
  { category: "provocation", name: "弱すぎ", weight: 24, phrases: ["弱すぎ", "雑魚", "よわ"] },
  // ----------------------------
  // 😒 態度 (絵文字・冷めた締め)
  // ----------------------------
  { category: "attitude", name: "🙄", weight: 22, phrases: ["🙄"] },
  { category: "attitude", name: "🥱", weight: 20, phrases: ["🥱"] },
  { category: "attitude", name: "🤷", weight: 14, phrases: ["🤷"] },
  { category: "attitude", name: "…。 (冷めた締め)", weight: 10, pattern: /[wｗ笑草]。$|…。$/ },
];

// ------------------------------------------------------------
// 🕊️ 和らげ要素: 一致すると減点する。冷笑語と併用された場合は相殺になる
// ------------------------------------------------------------
const SOFTENERS: { name: string; weight: number; phrases: string[] }[] = [
  { name: "お祝い", weight: 24, phrases: ["おめでとう", "おめでと"] },
  { name: "感謝", weight: 18, phrases: ["ありがとう", "ありがと", "助かった", "助かります"] },
  { name: "応援", weight: 16, phrases: ["がんばれ", "頑張れ", "がんばって", "応援してる"] },
  { name: "共感", weight: 12, phrases: ["わかる、つらい", "大変だったね", "おつかれさま、本当"] },
];

// ----------------------------
// 🎚️ スコア帯 → レベル・ラベル
// ----------------------------
export function levelForScore(score: number): { level: ReishouLevel; label: string } {
  if (score >= 80) return { level: "high", label: "大冷笑" };
  if (score >= 60) return { level: "mid", label: "冷笑" };
  if (score >= 40) return { level: "low", label: "微冷笑" };
  return { level: "none", label: "冷笑なし" };
}

// ------------------
// 🧮 判定本体
// ------------------
export function analyze(text: string, customPhrases: CustomPhrase[] = []): DetectionResult {
  const input = (text ?? "").trim();
  const reasons: string[] = [];
  const matched: string[] = [];

  if (!input) {
    return { score: 0, level: "none", label: "冷笑なし", reasons, matched };
  }

  let score = 0;
  const hitCategories = new Set<Category>();

  // -------------------------------
  // 📏 定義済みルールの一致を集める
  // -------------------------------
  for (const rule of RULES) {
    const phraseHit = rule.phrases?.some((p) => input.includes(p)) ?? false;
    const patternHit = rule.pattern ? rule.pattern.test(input) : false;
    if (!phraseHit && !patternHit) continue;
    // --------------------------------------------------------
    // 「笑笑」は「笑」を内包するので、「笑」側は二重に数えない
    // --------------------------------------------------------
    if (rule.name === "笑" && matched.includes("笑笑")) continue;
    score += rule.weight;
    matched.push(rule.name);
    hitCategories.add(rule.category);
    reasons.push(`${CATEGORY_LABEL[rule.category]}: 「${rule.name}」 (+${rule.weight})`);
  }

  // ------------------------------------------------------------
  // 📖 サーバー専用辞書の一致を加算する (相乗ボーナスの対象にはしない)
  // ------------------------------------------------------------
  for (const custom of customPhrases) {
    const phrase = custom.phrase?.trim();
    if (!phrase || !input.includes(phrase)) continue;
    if (matched.includes(phrase)) continue;
    const weight = Math.max(1, Math.min(MAX_CUSTOM_WEIGHT, Math.round(custom.weight) || 1));
    score += weight;
    matched.push(phrase);
    reasons.push(`サーバー辞書: 「${phrase}」 (+${weight})`);
  }

  // ------------------------------------------------------------
  // ➕ 構造ボーナス: 句読点などを除いて 4 文字以下の短文で突き放すと冷たさが増す
  // ------------------------------------------------------------
  const stripped = input.replace(/[\s。、！!？?〜ー…]+/g, "");
  if (stripped.length > 0 && stripped.length <= 4 && hitCategories.has("dismissive")) {
    score += 12;
    reasons.push("構造: 短文での突き放し (+12)");
  }

  // ------------------------------------------------------
  // ➕ 相乗ボーナス: カテゴリが 2 種で +10、3 種以上で +20
  // ------------------------------------------------------
  if (hitCategories.size === 2) {
    score += 10;
    reasons.push("相乗: 2種類の冷笑要素が重なっています (+10)");
  } else if (hitCategories.size >= 3) {
    score += 20;
    reasons.push("相乗: 3種類以上の冷笑要素が重なっています (+20)");
  }

  // -----------------------
  // ⬇️ 和らげ要素ぶんを引く
  // -----------------------
  for (const softener of SOFTENERS) {
    if (!softener.phrases.some((p) => input.includes(p))) continue;
    score -= softener.weight;
    reasons.push(`和らげ: ${softener.name} (-${softener.weight})`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const { level, label } = levelForScore(score);
  return { score, level, label, reasons, matched };
}

// ------------------------------------------------------------
// 💬 結果の表示整形
// 📝 チェック対象の文そのものは含めない (他人の発言を Bot が引用・増幅
// しないための配慮。セルフチェックでも同じ整形を使う)。
// ------------------------------------------------------------
export function formatDetection(result: DetectionResult): string {
  const emoji = result.level === "high" ? "🥶🥶" : result.level === "mid" ? "🥶" : "🧊";
  const lines = [`${emoji} **冷笑度 ${result.score}% — ${result.label}**`];
  if (result.reasons.length > 0) {
    lines.push(`理由: ${result.reasons.join(" / ")}`);
  }
  return lines.join("\n");
}
