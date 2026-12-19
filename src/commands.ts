// ============================================================
// 💬 スラッシュコマンド定義とハンドラ
// 📝 設計上の約束 (README「設計原則」):
// - 結果は原則 ephemeral で、実行した本人にだけ見える。
// - 他人を判定対象に指定するコマンドは置かない。ランキングや個人統計の
// 表示もしない。
// - 辞書の追加・削除はサーバー管理者だけ (サーバー全体の判定に効くため)。
// ============================================================
import {
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { analyze, formatDetection, MAX_CUSTOM_WEIGHT } from "./detector.js";
import { MAX_CUSTOM_PHRASES_PER_GUILD, type Store } from "./store.js";

// ---------------------------------
// 📏 セルフチェック対象の最大文字数
// ---------------------------------
export const MAX_CHECK_TEXT_LENGTH = 500;
// -------------------------
// 📏 辞書の語句の最大文字数
// -------------------------
export const MAX_PHRASE_LENGTH = 30;

// ------------------------------------------------------------
// 🚫 辞書経由のメンション注入を防ぐ: メンション記法を含む語句は登録不可
// ------------------------------------------------------------
export function containsForbiddenMention(text: string): boolean {
  return text.includes("@everyone") || text.includes("@here") || text.includes("<@");
}

// ------------------------------------------------
// 🔐 サーバー管理権限 (ManageGuild) を持っているか
// ------------------------------------------------
function canManageGuild(interaction: ChatInputCommandInteraction): boolean {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
}

// ------------------
// 📋 コマンド定義
// ------------------
export const commandBuilders = [
  new SlashCommandBuilder()
    .setName("reishou-check")
    .setDescription(
      "自分の文の冷笑度をセルフチェックします (結果はあなただけに見え、記録されません)",
    )
    .addStringOption((o) =>
      o
        .setName("text")
        .setDescription("チェックしたい自分の文")
        .setRequired(true)
        .setMaxLength(MAX_CHECK_TEXT_LENGTH),
    ),
  new SlashCommandBuilder()
    .setName("reishou-server")
    .setDescription("このサーバーの匿名集計を表示します (個人の情報は含まれません)"),
  new SlashCommandBuilder()
    .setName("reishou-config")
    .setDescription("冷笑検出の設定を表示・変更します (変更はサーバー管理者のみ)")
    .addIntegerOption((o) =>
      o
        .setName("threshold")
        .setDescription("本人通知のライン (0〜100)")
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(100),
    )
    .addBooleanOption((o) =>
      o
        .setName("self-notify")
        .setDescription("本人通知 (投稿者本人への DM のみ) の有効 / 無効。既定は無効")
        .setRequired(false),
    ),
  new SlashCommandBuilder()
    .setName("reishou-optout")
    .setDescription("本人通知から自分を除外します"),
  new SlashCommandBuilder().setName("reishou-optin").setDescription("本人通知の除外を解除します"),
  new SlashCommandBuilder()
    .setName("reishou-dict-add")
    .setDescription("サーバー専用の冷笑辞書に語句を追加します (サーバー管理者のみ)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o
        .setName("phrase")
        .setDescription("追加する語句")
        .setRequired(true)
        .setMaxLength(MAX_PHRASE_LENGTH),
    )
    .addIntegerOption((o) =>
      o
        .setName("weight")
        .setDescription(`重み 1〜${MAX_CUSTOM_WEIGHT} (既定 20)`)
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(MAX_CUSTOM_WEIGHT),
    ),
  new SlashCommandBuilder()
    .setName("reishou-dict-list")
    .setDescription("サーバー専用の冷笑辞書を表示します"),
  new SlashCommandBuilder()
    .setName("reishou-dict-remove")
    .setDescription("サーバー専用の冷笑辞書から語句を削除します (サーバー管理者のみ)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o
        .setName("text")
        .setDescription("削除する語句 (完全一致) または ID")
        .setRequired(true)
        .setMaxLength(MAX_PHRASE_LENGTH),
    ),
];

// ------------------
// 📤 登録用 JSON
// ------------------
export const commandData = commandBuilders.map((b) => b.toJSON());

// ------------------
// 🎛️ ディスパッチ
// ------------------
export async function handleCommand(
  interaction: ChatInputCommandInteraction,
  store: Store,
): Promise<void> {
  switch (interaction.commandName) {
    case "reishou-check":
      return handleCheck(interaction, store);
    case "reishou-server":
      return handleServer(interaction, store);
    case "reishou-config":
      return handleConfig(interaction, store);
    case "reishou-optout":
      return handleOptOut(interaction, store);
    case "reishou-optin":
      return handleOptIn(interaction, store);
    case "reishou-dict-add":
      return handleDictAdd(interaction, store);
    case "reishou-dict-list":
      return handleDictList(interaction, store);
    case "reishou-dict-remove":
      return handleDictRemove(interaction, store);
  }
}

// --------------------------------------------------
// 👤 本人にだけ見える返信 (メンションは発火させない)
// --------------------------------------------------
async function replyEphemeral(
  interaction: ChatInputCommandInteraction,
  content: string,
): Promise<void> {
  await interaction.reply({ content, ephemeral: true, allowedMentions: { parse: [] } });
}

// ------------------------------------------
// 🔍 /reishou-check: セルフチェック (無記録)
// ------------------------------------------
async function handleCheck(interaction: ChatInputCommandInteraction, store: Store): Promise<void> {
  const text = interaction.options.getString("text", true);
  const customs = interaction.guildId
    ? store
        .phrasesForGuild(interaction.guildId)
        .map((p) => ({ phrase: p.phrase, weight: p.weight }))
    : [];
  const result = analyze(text, customs);
  // ------------------------------------------------------------
  // 他人の文を入れても相手へ通知は飛ばない。結果は本人だけが見て、記録も残らない
  // ------------------------------------------------------------
  await replyEphemeral(
    interaction,
    `${formatDetection(result)}\n\nこの結果はあなただけに見えています。記録はされません。`,
  );
}

// ----------------------------------
// 📊 /reishou-server: 匿名集計の表示
// ----------------------------------
async function handleServer(interaction: ChatInputCommandInteraction, store: Store): Promise<void> {
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const cfg = store.configFor(interaction.guildId);
  const agg = store.aggregateFor(interaction.guildId);
  const avg = agg.count ? Math.round(agg.totalScore / agg.count) : 0;
  const lines = [
    "**このサーバーの状況 (匿名集計)**",
    `本人通知: ${cfg.selfNotify ? "有効" : "無効"} / ライン: 冷笑度 ${cfg.threshold}% 以上`,
    agg.count
      ? `本人通知での検出: 累計 ${agg.count} 件 / 平均 ${avg}%`
      : "本人通知での検出: まだありません",
    `サーバー専用辞書: ${store.phrasesForGuild(interaction.guildId).length} 件`,
    `誤判定申告: 累計 ${store.falsePositivesFor(interaction.guildId)} 件`,
    "",
    "個人別の記録は保存していないため、誰が何回かは分からない設計です。",
  ];
  await replyEphemeral(interaction, lines.join("\n"));
}

// ---------------------------------------------------------
// ⚙️ /reishou-config: 設定の表示 (全員) と変更 (管理者のみ)
// ---------------------------------------------------------
async function handleConfig(interaction: ChatInputCommandInteraction, store: Store): Promise<void> {
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const threshold = interaction.options.getInteger("threshold");
  const selfNotify = interaction.options.getBoolean("self-notify");
  const wantsChange = threshold !== null || selfNotify !== null;
  if (wantsChange) {
    if (!canManageGuild(interaction)) {
      return replyEphemeral(
        interaction,
        "設定の変更はサーバー管理権限 (ManageGuild) を持つメンバーだけが行えます。",
      );
    }
    if (threshold !== null) store.setThreshold(interaction.guildId, threshold);
    if (selfNotify !== null) store.setSelfNotify(interaction.guildId, selfNotify);
  }
  const cfg = store.configFor(interaction.guildId);
  await replyEphemeral(
    interaction,
    [
      "**冷笑検出の設定**",
      `本人通知: ${cfg.selfNotify ? "有効" : "無効"} (有効でも通知は投稿者本人への DM だけです)`,
      `本人通知のライン: 冷笑度 ${cfg.threshold}% 以上`,
      `あなたの本人通知: ${store.isOptedOut(interaction.guildId, interaction.user.id) ? "除外中 (/reishou-optin で解除)" : "対象 (除外したい場合は /reishou-optout)"}`,
      wantsChange
        ? "設定を更新しました。"
        : "変更するには threshold / self-notify オプションを指定してください (管理者のみ)。",
    ].join("\n"),
  );
}

// ------------------------------------------------------------
// 🚪 /reishou-optout / /reishou-optin: 本人通知からの離脱と復帰
// ------------------------------------------------------------
async function handleOptOut(interaction: ChatInputCommandInteraction, store: Store): Promise<void> {
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const added = store.addOptOut(interaction.guildId, interaction.user.id);
  await replyEphemeral(
    interaction,
    added
      ? "本人通知からあなたを除外しました。このサーバーでは、あなたの投稿に対する DM 通知は送られません。"
      : "あなたは既に本人通知から除外されています。",
  );
}

async function handleOptIn(interaction: ChatInputCommandInteraction, store: Store): Promise<void> {
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const removed = store.removeOptOut(interaction.guildId, interaction.user.id);
  await replyEphemeral(
    interaction,
    removed
      ? "本人通知の除外を解除しました (サーバー側で本人通知が有効な場合のみ、あなたにも DM が届くようになります)。"
      : "あなたは本人通知から除外されていませんでした。",
  );
}

// -------------------------
// 📖 辞書の追加・一覧・削除
// -------------------------
async function handleDictAdd(
  interaction: ChatInputCommandInteraction,
  store: Store,
): Promise<void> {
  // ------------------------------------------------------------
  // 辞書はサーバー全体の判定に効くため管理者限定。個人を狙った語句登録の
  // 転用を防ぐ意味もある
  // ------------------------------------------------------------
  if (!canManageGuild(interaction)) {
    return replyEphemeral(
      interaction,
      "辞書への追加はサーバー管理権限 (ManageGuild) を持つメンバーだけが行えます。",
    );
  }
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const phrase = interaction.options.getString("phrase", true).trim();
  const weight = interaction.options.getInteger("weight") ?? 20;
  if (!phrase) return replyEphemeral(interaction, "語句が空です。");
  if (containsForbiddenMention(phrase)) {
    return replyEphemeral(
      interaction,
      "メンション (@everyone / @here / <@...> など) を含む語句は追加できません。",
    );
  }
  const existing = store.phrasesForGuild(interaction.guildId);
  if (existing.length >= MAX_CUSTOM_PHRASES_PER_GUILD) {
    return replyEphemeral(
      interaction,
      `辞書が上限 (${MAX_CUSTOM_PHRASES_PER_GUILD} 件) に達しています。不要な語句を /reishou-dict-remove で削除してください。`,
    );
  }
  if (existing.some((p) => p.phrase === phrase)) {
    return replyEphemeral(interaction, "その語句は既に辞書に登録されています。");
  }
  const addedBy = interaction.user.displayName ?? interaction.user.username;
  const entry = store.addPhrase({
    guildId: interaction.guildId,
    phrase,
    weight,
    addedBy,
    addedById: interaction.user.id,
    addedAt: new Date().toISOString(),
  });
  await replyEphemeral(
    interaction,
    `辞書に追加しました: 「${entry.phrase}」 (重み ${entry.weight} / ${entry.id})`,
  );
}

async function handleDictList(
  interaction: ChatInputCommandInteraction,
  store: Store,
): Promise<void> {
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const list = store.phrasesForGuild(interaction.guildId);
  if (list.length === 0) {
    return replyEphemeral(
      interaction,
      "サーバー専用の辞書はまだ空です。/reishou-dict-add (管理者) で追加できます。",
    );
  }
  const lines = [`**サーバー専用 冷笑辞書 (${list.length} 件)**`];
  for (const p of list)
    lines.push(`・${p.id}: 「${p.phrase}」 重み ${p.weight} (追加: ${p.addedBy})`);
  await replyEphemeral(interaction, lines.join("\n"));
}

async function handleDictRemove(
  interaction: ChatInputCommandInteraction,
  store: Store,
): Promise<void> {
  if (!canManageGuild(interaction)) {
    return replyEphemeral(
      interaction,
      "辞書の削除はサーバー管理権限 (ManageGuild) を持つメンバーだけが行えます。",
    );
  }
  if (!interaction.guildId) return replyEphemeral(interaction, "サーバー内で実行してください。");
  const query = interaction.options.getString("text", true).trim();
  const removed = store.removePhrase(interaction.guildId, query);
  if (!removed) {
    return replyEphemeral(
      interaction,
      "その語句は辞書に見つかりませんでした。語句 (完全一致) または ID を指定してください。",
    );
  }
  await replyEphemeral(interaction, `辞書から削除しました: 「${removed.phrase}」 (${removed.id})`);
}
