// ============================================================
// 🏁 エントリポイント
// 📝 役割は 3 つだけ: コマンド登録、スラッシュコマンドの処理、そして
// 「本人通知」。メッセージへの公開の反応 (リアクション・返信) はしない。
//
// 📩 本人通知について:
// - サーバー管理者が明示的に有効化したサーバーでのみ動く (既定は無効)。
// - ラインを超えた投稿について、投稿者本人へ DM でだけ知らせる。
// 公開チャンネルへのフォールバックはしない (晒しになるため)。
// - 残る記録はサーバー全体の匿名集計だけで、個人の記録は残さない。
// - 本人は /reishou-optout でいつでも離脱できる。
//
// 🔑 メッセージ本文を読むため Message Content Intent (特権) が必要。
// 本文は判定にのみ使い、保存も転送もしない。
// ============================================================
import {
  ActionRowBuilder,
  ActivityType,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  REST,
  Routes,
  type Message,
} from "discord.js";
import { commandData, handleCommand } from "./commands.js";
import { loadConfig } from "./config.js";
import { analyze, formatDetection } from "./detector.js";
import { logExecution } from "./execution-log.js";
import { Store } from "./store.js";
import { attachReadyWatchdog } from "./watchdog.js";

const config = loadConfig();
const store = new Store(config.statePath);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  // ---------------------------------------
  // 📣 Bot の送信でメンションを発火させない
  // ---------------------------------------
  allowedMentions: { parse: [] },
});

attachReadyWatchdog(client);

// ------------------------
// 🚀 コマンド登録 (起動時)
// ------------------------
async function registerCommands(): Promise<void> {
  const rest = new REST({ version: "10" }).setToken(config.token);
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), {
      body: commandData,
    });
    console.log(`コマンドをギルド ${config.guildId} に登録しました`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commandData });
    console.log("コマンドをグローバルに登録しました");
  }
}

// -----------------------------------------------------------
// 📩 本人通知のクールダウン
// ⏱️ 同一ユーザーへの DM が続くと負担になるため間隔を空ける。
// この Map はメモリ上だけに置き、永続化しない。
// -----------------------------------------------------------
export const NOTIFY_COOLDOWN_MS = 10 * 60_000;
const lastNotifyAt = new Map<string, number>();

export function shouldNotify(key: string, now: number): boolean {
  const last = lastNotifyAt.get(key);
  return last === undefined || now - last >= NOTIFY_COOLDOWN_MS;
}

// ------------------------------------------------------------
// 🔘 誤判定申告ボタンの customId の接頭辞 (reishou-fp:<guildId>)
// ------------------------------------------------------------
export const FALSE_POSITIVE_PREFIX = "reishou-fp:";

// ----------------------------------------
// 📩 投稿 1 件に対する本人通知の判定と送信
// ----------------------------------------
async function handleMessage(message: Message): Promise<void> {
  if (message.author.bot) return;
  if (!message.guildId) return;
  const content = message.content?.trim();
  if (!content) return;
  // ----------------------
  // URL のみの投稿は対象外
  // ----------------------
  if (/^https?:\/\/\S+$/.test(content)) return;

  const cfg = store.configFor(message.guildId);
  // ----------------------------
  // 無効なサーバーでは何もしない
  // ----------------------------
  if (!cfg.selfNotify) return;
  // ------------------
  // 本人の離脱を尊重
  // ------------------
  if (store.isOptedOut(message.guildId, message.author.id)) return;

  const customs = store
    .phrasesForGuild(message.guildId)
    .map((p) => ({ phrase: p.phrase, weight: p.weight }));
  const result = analyze(content, customs);
  if (result.score < cfg.threshold) return;

  // ------------------------------------------------------------
  // 📊 残すのはサーバー全体の匿名集計だけ (誰の投稿かは記録しない)
  // ------------------------------------------------------------
  store.recordAggregate(message.guildId, result.score);
  logExecution({
    cmd: "self-notify",
    route: "message",
    guildId: message.guildId,
    channelId: message.channelId,
    userId: "anonymous",
    ok: true,
    score: result.score,
  });

  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  if (!shouldNotify(key, now)) return;
  lastNotifyAt.set(key, now);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${FALSE_POSITIVE_PREFIX}${message.guildId}`)
      .setLabel("誤判定です")
      .setStyle(ButtonStyle.Secondary),
  );
  const dmText = [
    "あなたの投稿について、あなたにだけお知らせします。",
    "このサーバーでは本人通知が有効なため、冷笑っぽく見えるかもしれない表現が検出されました。",
    "他のメンバーには通知されず、あなたの個人記録も残りません (残るのはサーバー全体の件数だけです)。",
    "",
    formatDetection(result),
    "",
    "通知が不要な場合は /reishou-optout でいつでも止められます。",
  ].join("\n");
  // ------------------------------------------------------------
  // 📪 DM が閉じられている場合はそこで終わる。公開先へは出さない
  // ------------------------------------------------------------
  await message.author
    .send({ content: dmText, components: [row], allowedMentions: { parse: [] } })
    .catch(() => undefined);
}

// ------------------
// ▶️ イベント配線
// ------------------
client.once(Events.ClientReady, (c) => {
  const applyPresence = () => {
    c.user?.setActivity(`/reishou-check | ${Math.max(0, Math.round(c.ws.ping))}ms`, {
      type: ActivityType.Watching,
    });
  };
  applyPresence();
  setInterval(applyPresence, 5 * 60 * 1000).unref();
  console.log(`ログインしました: ${c.user.tag}`);
});

client.on(Events.MessageCreate, (message) => {
  void handleMessage(message).catch((err) => {
    console.error("メッセージ処理でエラーが発生しました:", err);
  });
});

client.on(Events.InteractionCreate, async (interaction) => {
  // ---------------------------------
  // 🔘 本人通知 DM の誤判定申告ボタン
  // ---------------------------------
  if (interaction.isButton() && interaction.customId.startsWith(FALSE_POSITIVE_PREFIX)) {
    const guildId = interaction.customId.slice(FALSE_POSITIVE_PREFIX.length);
    try {
      const total = store.recordFalsePositive(guildId);
      logExecution({
        cmd: "false-positive",
        route: "button",
        guildId,
        channelId: interaction.channelId,
        userId: interaction.user.id,
        ok: true,
      });
      await interaction.reply({
        content: `申告を受け付けました。ありがとうございます (このサーバーの累計 ${total} 件)。辞書やルールの見直しに使います。`,
        ephemeral: true,
        allowedMentions: { parse: [] },
      });
    } catch (err) {
      console.error("誤判定申告の処理でエラーが発生しました:", err);
      await interaction
        .reply({
          content: "申告の記録に失敗しました。時間をおいて再度お試しください。",
          ephemeral: true,
        })
        .catch(() => undefined);
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;
  const meta = {
    cmd: interaction.commandName,
    route: "slash" as const,
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    userId: interaction.user.id,
  };
  try {
    await handleCommand(interaction, store);
    logExecution({ ...meta, ok: true });
  } catch (err) {
    logExecution({ ...meta, ok: false, error: err });
    console.error("コマンド処理でエラーが発生しました:", err);
    const msg = "処理中にエラーが発生しました。時間をおいて再度お試しください。";
    if (interaction.deferred || interaction.replied) {
      await interaction
        .editReply({ content: msg, allowedMentions: { parse: [] } })
        .catch(() => undefined);
    } else {
      await interaction
        .reply({ content: msg, ephemeral: true, allowedMentions: { parse: [] } })
        .catch(() => undefined);
    }
  }
});

// ------------------------------------------------------------
// 🚀 登録が失敗してもログインは続行する (登録とログインは分離)
// ------------------------------------------------------------
try {
  await registerCommands();
} catch (err) {
  console.error("コマンド登録に失敗しました (ログインは続行します):", err);
}
await client.login(config.token);
