// ============================================================
// 💾 状態ストア (JSON ファイル永続化)
// 📝 保持するのは次のものだけ:
// - サーバー設定 (本人通知の有効/無効と検出ライン)
// - サーバー全体の匿名集計 (件数と合計スコア。個人の内訳は持たない)
// - オプトアウト一覧 (本人通知から外れる意思を守るための最小限の記録)
// - サーバー専用辞書と誤判定申告の件数
//
// 🚫 個人別の検出統計は保存しない。誰が何回検出されたかという記録自体が
// ラベル付けになり、晒しに転用され得るため (設計原則)。
// 💾 書き込みは tmp ファイルへ書いてから rename する原子的方式。
// ============================================================
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { DEFAULT_THRESHOLD, MAX_CUSTOM_WEIGHT } from "./detector.js";

// ------------------
// 📐 状態の形
// ------------------
export interface GuildConfig {
  // ---------------------------------------------
  // 本人通知 (既定は無効、管理者が明示的に有効化)
  // ---------------------------------------------
  selfNotify: boolean;
  // ----------------------------
  // 0〜100。この値以上で通知対象
  // ----------------------------
  threshold: number;
}

export interface ServerAggregate {
  // -------------------------------------------
  // 本人通知で検出された件数 (サーバー全体のみ)
  // -------------------------------------------
  count: number;
  totalScore: number;
}

export interface CustomPhraseEntry {
  // ------------------
  // "c<連番>"
  // ------------------
  id: string;
  guildId: string;
  phrase: string;
  weight: number;
  addedBy: string;
  addedById: string;
  // ------------------
  // ISO 8601
  // ------------------
  addedAt: string;
}

export interface State {
  guildConfigs: Record<string, GuildConfig>;
  serverStats: Record<string, ServerAggregate>;
  // ------------------------------
  // guildId -> 除外するユーザー ID
  // ------------------------------
  optOuts: Record<string, string[]>;
  customPhrases: CustomPhraseEntry[];
  // ---------------------
  // guildId -> 申告の累計
  // ---------------------
  falsePositives: Record<string, number>;
  nextPhraseSeq: number;
}

// ------------------
// 📦 空の状態
// ------------------
export function emptyState(): State {
  return {
    guildConfigs: {},
    serverStats: {},
    optOuts: {},
    customPhrases: [],
    falsePositives: {},
    nextPhraseSeq: 1,
  };
}

// ------------------------------------------------------
// ⚙️ 未設定サーバーの既定設定 (本人通知は無効から始める)
// ------------------------------------------------------
export function defaultGuildConfig(): GuildConfig {
  return { selfNotify: false, threshold: DEFAULT_THRESHOLD };
}

// --------------------------------------------------
// 📖 1 サーバーあたりの辞書の上限 (状態の肥大化防止)
// --------------------------------------------------
export const MAX_CUSTOM_PHRASES_PER_GUILD = 50;

// -------------------------------------------
// 🔍 読み込んだ JSON の検証と旧形式からの移行
// -------------------------------------------
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

// ------------------------------------------------------------
// 🔍 パース済み JSON を State として検証する。不正なら null。
// v0.1.x の旧形式が来た場合の移行規則:
// - 旧 guildConfigs.enabled (常時監視) は引き継がない。selfNotify は
// 必ず false から始め、threshold だけを引き継ぐ。
// - 旧 stats (個人別統計) は読み込まずに破棄する。
// ------------------------------------------------------------
export function validateState(parsed: unknown): State | null {
  if (!isRecord(parsed)) return null;
  const state = emptyState();

  if (parsed.guildConfigs !== undefined) {
    if (!isRecord(parsed.guildConfigs)) return null;
    for (const [guildId, cfg] of Object.entries(parsed.guildConfigs)) {
      if (!isRecord(cfg)) return null;
      if ("selfNotify" in cfg && typeof cfg.selfNotify !== "boolean") return null;
      if (typeof cfg.selfNotify === "boolean" && typeof cfg.threshold === "number") {
        state.guildConfigs[guildId] = { selfNotify: cfg.selfNotify, threshold: cfg.threshold };
      } else if (typeof cfg.threshold === "number") {
        // ---------------------------------------------
        // 旧形式 (threshold のみ): 通知は無効から始める
        // ---------------------------------------------
        state.guildConfigs[guildId] = { selfNotify: false, threshold: cfg.threshold };
      } else if (typeof cfg.enabled === "boolean") {
        state.guildConfigs[guildId] = { selfNotify: false, threshold: DEFAULT_THRESHOLD };
      } else {
        return null;
      }
    }
  }

  if (parsed.serverStats !== undefined) {
    if (!isRecord(parsed.serverStats)) return null;
    for (const agg of Object.values(parsed.serverStats)) {
      if (!isRecord(agg) || typeof agg.count !== "number" || typeof agg.totalScore !== "number") {
        return null;
      }
    }
    state.serverStats = parsed.serverStats as Record<string, ServerAggregate>;
  }

  if (parsed.optOuts !== undefined) {
    if (!isRecord(parsed.optOuts)) return null;
    for (const list of Object.values(parsed.optOuts)) {
      if (!isStringArray(list)) return null;
    }
    state.optOuts = parsed.optOuts as Record<string, string[]>;
  }

  if (parsed.customPhrases !== undefined) {
    if (!Array.isArray(parsed.customPhrases)) return null;
    for (const p of parsed.customPhrases) {
      if (
        !isRecord(p) ||
        typeof p.id !== "string" ||
        typeof p.guildId !== "string" ||
        typeof p.phrase !== "string" ||
        typeof p.weight !== "number" ||
        typeof p.addedBy !== "string" ||
        typeof p.addedById !== "string" ||
        typeof p.addedAt !== "string"
      ) {
        return null;
      }
    }
    state.customPhrases = parsed.customPhrases as CustomPhraseEntry[];
  }

  if (parsed.falsePositives !== undefined) {
    if (!isRecord(parsed.falsePositives)) return null;
    for (const n of Object.values(parsed.falsePositives)) {
      if (typeof n !== "number") return null;
    }
    state.falsePositives = parsed.falsePositives as Record<string, number>;
  }

  if (parsed.nextPhraseSeq !== undefined) {
    if (
      typeof parsed.nextPhraseSeq !== "number" ||
      !Number.isInteger(parsed.nextPhraseSeq) ||
      parsed.nextPhraseSeq < 1
    ) {
      return null;
    }
    state.nextPhraseSeq = parsed.nextPhraseSeq;
  }

  return state;
}

// ------------------
// 💾 Store 本体
// ------------------
export class Store {
  private state: State;
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
    this.state = emptyState();
    if (!existsSync(path)) return;
    try {
      const validated = validateState(JSON.parse(readFileSync(path, "utf-8")));
      if (validated === null) throw new Error("状態ファイルの型が不正です");
      this.state = validated;
    } catch (err) {
      // ------------------------------------------------------------
      // 💥 破損していても Bot は止めない: 元ファイルを退避して空で起動する
      // ------------------------------------------------------------
      const backupPath = `${path}.corrupt-${Date.now()}`;
      const detail = err instanceof Error ? err.message : String(err);
      try {
        renameSync(path, backupPath);
        console.error(
          `状態ファイル ${path} が破損しているため空の状態で起動します。元ファイルは ${backupPath} へ退避しました: ${detail}`,
        );
      } catch {
        console.error(
          `状態ファイル ${path} が破損しているため空の状態で起動します (退避にも失敗しました): ${detail}`,
        );
      }
      this.state = emptyState();
    }
  }

  get data(): State {
    return this.state;
  }

  // ----------------------------------
  // 💾 tmp + rename で原子的に書き出す
  // ----------------------------------
  save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), "utf-8");
    renameSync(tmp, this.path);
  }

  // ------------------
  // ⚙️ サーバー設定
  // ------------------
  configFor(guildId: string): GuildConfig {
    return this.state.guildConfigs[guildId] ?? defaultGuildConfig();
  }

  setSelfNotify(guildId: string, selfNotify: boolean): GuildConfig {
    const cfg = { ...this.configFor(guildId), selfNotify };
    this.state.guildConfigs[guildId] = cfg;
    this.save();
    return cfg;
  }

  setThreshold(guildId: string, threshold: number): GuildConfig {
    const clamped = Math.max(0, Math.min(100, Math.round(threshold)));
    const cfg = { ...this.configFor(guildId), threshold: clamped };
    this.state.guildConfigs[guildId] = cfg;
    this.save();
    return cfg;
  }

  // ----------------------------------------
  // 📊 匿名集計 (個人の内訳は構造上持たない)
  // ----------------------------------------
  recordAggregate(guildId: string, score: number): ServerAggregate {
    const cur: ServerAggregate = this.state.serverStats[guildId] ?? { count: 0, totalScore: 0 };
    cur.count += 1;
    cur.totalScore += score;
    this.state.serverStats[guildId] = cur;
    this.save();
    return cur;
  }

  aggregateFor(guildId: string): ServerAggregate {
    return this.state.serverStats[guildId] ?? { count: 0, totalScore: 0 };
  }

  // ------------------
  // 🚪 オプトアウト
  // ------------------
  isOptedOut(guildId: string, userId: string): boolean {
    return this.state.optOuts[guildId]?.includes(userId) ?? false;
  }

  addOptOut(guildId: string, userId: string): boolean {
    const list = (this.state.optOuts[guildId] ??= []);
    if (list.includes(userId)) return false;
    list.push(userId);
    this.save();
    return true;
  }

  removeOptOut(guildId: string, userId: string): boolean {
    const list = this.state.optOuts[guildId];
    if (!list) return false;
    const index = list.indexOf(userId);
    if (index < 0) return false;
    list.splice(index, 1);
    this.save();
    return true;
  }

  // -------------------
  // 📖 サーバー専用辞書
  // -------------------
  phrasesForGuild(guildId: string): CustomPhraseEntry[] {
    return this.state.customPhrases.filter((p) => p.guildId === guildId);
  }

  addPhrase(
    input: Omit<CustomPhraseEntry, "id" | "weight"> & { weight?: number },
  ): CustomPhraseEntry {
    const weight = Math.max(1, Math.min(MAX_CUSTOM_WEIGHT, Math.round(input.weight ?? 20)));
    const entry: CustomPhraseEntry = {
      id: `c${this.state.nextPhraseSeq}`,
      guildId: input.guildId,
      phrase: input.phrase,
      weight,
      addedBy: input.addedBy,
      addedById: input.addedById,
      addedAt: input.addedAt,
    };
    this.state.nextPhraseSeq += 1;
    this.state.customPhrases.push(entry);
    this.save();
    return entry;
  }

  // ------------------------------------------------------------
  // ID でも語句の完全一致でも削除できる。消せたらそのエントリ、なければ null
  // ------------------------------------------------------------
  removePhrase(guildId: string, query: string): CustomPhraseEntry | null {
    const index = this.state.customPhrases.findIndex(
      (p) => p.guildId === guildId && (p.id === query || p.phrase === query),
    );
    if (index < 0) return null;
    const [removed] = this.state.customPhrases.splice(index, 1);
    this.save();
    return removed;
  }

  // ------------------------
  // 🚩 誤判定申告 (件数だけ)
  // ------------------------
  recordFalsePositive(guildId: string): number {
    const next = (this.state.falsePositives[guildId] ?? 0) + 1;
    this.state.falsePositives[guildId] = next;
    this.save();
    return next;
  }

  falsePositivesFor(guildId: string): number {
    return this.state.falsePositives[guildId] ?? 0;
  }
}
