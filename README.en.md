# 🥶 Reishou Detector Bot (reishou-bot)

[日本語](README.md) | [English](README.en.md)

A Discord bot for checking yourself — before or after sending — whether your
own message might come across as "reishou" (cold, sneering, dismissive).
It scores dismissiveness, mockery, sarcasm, and provocation with a
rule-based engine.

Note: the bot's user-facing messages and the detection dictionary are in
Japanese; the examples below are Japanese sentences.

| Item           | Detail                                             |
| -------------- | -------------------------------------------------- |
| Version        | v1.0.0                                             |
| Status         | Not deployed (waiting on Discord app creation)     |
| Hosted at      | –                                                  |
| Implementation | TypeScript (Node.js >= 22 and < 27, discord.js 14) |
| Changelog      | [CHANGELOG.md](CHANGELOG.md)                       |

## 📖 Overview

- **The main feature is self-checking.** Put your own sentence into
  `/reishou-check` and it returns a reishou score (0-100) with reasons. The
  result is visible only to you and is not recorded.
- **Detection is rule-based and deterministic.** The same sentence always
  gets the same score, and the reasons (which elements scored how much) are
  always shown. No LLM is used.
- The score is the sum of matches in 5 categories (dismissive / mockery /
  sarcasm / provocation / attitude) plus structural bonuses (dismissiveness
  in a short sentence, cross-category synergy), minus softening elements
  (sentences with congratulations, gratitude, or encouragement score lower).
- 「笑」or「草」(laughter markers) alone do not reach the detection line.
  The design makes the score grow when they combine with other reishou
  elements.

Example scores (measured):

| Sentence                       | Score | Verdict |
| ------------------------------ | ----- | ------- |
| はいはい、すごいすごい笑       | 84    | Strong  |
| で？                           | 60    | Reishou |
| 知らんけど草                   | 54    | Slight  |
| それめっちゃ面白い笑           | 10    | None    |
| 合格おめでとう！本当にすごいね | 0     | None    |

This table is pinned as a golden test (`tests/detector.test.ts`). Changing
rules or weights makes the table and the test fail together, so divergence
is noticed.

## 🧭 Design principles

This bot is based on the author's design philosophy ("do not build things
that get distorted by misuse", "not fixing something even when told it is
unpleasant is no different from bullying", "moving toward monitoring
everyone as a countermeasure against malice burdens all users"), and its
design was fundamentally rethought in v0.2.0. The v0.1.0 form — "monitor
all messages, call people out publicly, and publish per-person rankings" —
was abolished because it conflicts with that philosophy.

1. **No monitoring by default**: automatic message scoring (self
   notification) is disabled by default. It only runs when a server admin
   explicitly enables it.
2. **No public shaming**: no public reactions or replies. When there is a
   notification, it is a DM to the author only. Other members never see the
   result.
3. **No labels left behind**: per-person detection records are not stored.
   Only server-wide anonymous aggregates (counts and averages) and the count
   of false-positive reports remain.
4. **A tool for yourself**: scoring is used only for your own self-checks
   and notifications to yourself. There is no command to score someone
   else. Even if you paste someone else's sentence into the self-check, they
   are never notified.
5. **Leave at any time**: self notifications can be opted out of instantly
   with `/reishou-optout` and rejoined with `/reishou-optin`. Only the list
   needed to honor the opt-out is stored.
6. **Do not let the dictionary be abused**: adding/removing entries in the
   server dictionary is admin-only. Uses such as registering phrases to
   target a specific person are not intended.

## ✨ Features

- **Self-check** (`/reishou-check`): result shown only to you, not recorded.
- **Self notification** (optional, disabled by default): only in servers
  where an admin has enabled it, posts scoring over the line (default 60)
  are reported to the author by DM. The DM has a false-positive report
  button, and the cooldown is 10 minutes. If DMs are closed, nothing
  happens (nothing is posted to public channels).
- **Anonymous aggregates** (`/reishou-server`): shows only server-wide counts
  and averages. Per-person breakdowns structurally do not exist.
- **Server dictionary**: admins can register phrases and weights, which are
  reflected in scoring.

## 📝 Commands

| Command                                     | Permission                     | Description                                                                     |
| ------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| `/reishou-check <text>`                     | Everyone                       | Self-check your sentence's reishou score (visible only to you, not recorded)    |
| `/reishou-server`                           | Everyone                       | Server-wide anonymous aggregates and settings (visible only to you)             |
| `/reishou-config [threshold] [self-notify]` | View: everyone / change: admin | View/change the self-notification line and on/off                               |
| `/reishou-optout`                           | Everyone                       | Opt yourself out of self notifications                                          |
| `/reishou-optin`                            | Everyone                       | Cancel your self-notification opt-out                                           |
| `/reishou-dict-add <phrase> [weight]`       | Manage Guild                   | Add a phrase to the server dictionary (weight 1-40, default 20, max 50 entries) |
| `/reishou-dict-list`                        | Everyone                       | List the server dictionary (visible only to you)                                |
| `/reishou-dict-remove <text>`               | Manage Guild                   | Remove from the dictionary, by exact text or ID                                 |

## 🚀 Setup

Discord-side setup:

1. Create an application in the
   [Discord Developer Portal](https://discord.com/developers/applications)
   and add a bot.
2. **In the Bot tab, enable "Message Content Intent" under Privileged
   Gateway Intents.** Reading message bodies is needed for self
   notifications (see also "Decision record"). Even if you only use the
   self-check, the current implementation requires this intent.
3. Invite the bot to your server. Scopes are `bot` and
   `applications.commands`; the permissions View Channel, Send Messages,
   and Read Message History are sufficient (reaction permission is no
   longer needed).

Environment variables (copy `.env.example` to `.env` and configure):

| Variable        | Required | Description                                                              |
| --------------- | -------- | ------------------------------------------------------------------------ |
| `DISCORD_TOKEN` | ✅       | Bot token                                                                |
| `CLIENT_ID`     | ✅       | Application client ID                                                    |
| `GUILD_ID`      | –        | When set, registers commands instantly to that server only (development) |
| `STATE_PATH`    | –        | State file path (default `data/state.json`)                              |

Start (commands are registered automatically at startup):

```bash
npm ci
npm run build
npm start
```

## 🔄 Operations

Running under pm2:

```bash
pm2 start ecosystem.config.cjs
pm2 startup   # run the command it prints
pm2 save
```

Stored data:

- State (server settings, anonymous aggregates, opt-out list, custom
  dictionary, false-positive report count) is stored in `data/state.json`.
  See "Specification notes" for details.

## 🧪 Tests

```bash
./build.sh      # dependency resolution + build + unit tests (detection engine / store / command definitions / watchdog)
```

There are 42 tests (as of v1.0.0; 5 of them are the README example goldens).

## 📁 File layout

| Path                     | Role                                        |
| ------------------------ | ------------------------------------------- |
| `src/`                   | The bot (detection engine, commands, store) |
| `tests/`                 | Unit tests                                  |
| `data/`                  | State file directory (created at runtime)   |
| `ecosystem.config.cjs`   | pm2 process definition                      |
| `build.sh` / `build.bat` | One-command build (including tests)         |

## 📋 Specification notes

- State writes are atomic (tmp file + rename); on corruption, the original
  file is set aside and the bot starts with empty state.
- **Message bodies are not stored.** What is stored is only server-wide
  anonymous aggregates, phrases added to the dictionary, the
  false-positive report count, and the opt-out list needed to honor
  self-notification opt-outs. Execution logs do not include bodies either,
  and self-notification logs do not include user IDs (shown as anonymous).
- v0.1.x state files are migrated automatically. The old threshold setting
  is carried over, but the old "always-on monitoring enabled" flag is not;
  self notification starts disabled. Old per-person statistics are not read
  and are discarded.
- All sends by the bot disable mention pings
  (`allowedMentions: { parse: [] }`), and registering mention syntax
  (`@everyone` etc.) in the dictionary is rejected.

## 🧭 Decision record

Design decisions are collected in [DESIGN.md](DESIGN.md) (both those
inherited from the previous version and those made when recreating it as
v1.0.0).

## 📚 Related documents

- Design decisions: [DESIGN.md](DESIGN.md) (Japanese)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Contributing: [CONTRIBUTING.en.md](CONTRIBUTING.en.md)
- Security: [SECURITY.en.md](SECURITY.en.md)

## ⚖️ License

MIT ([LICENSE](LICENSE)).

## ⚠️ Notes

- This bot is a tool for reviewing your own expression. Do not use it to
  judge, call out, or rank other people. Features for that are deliberately
  not provided.
- Unverified: operation in a real server (to be confirmed after creating the
  Discord app and configuring `.env`).
