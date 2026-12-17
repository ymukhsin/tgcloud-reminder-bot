# tgcloud-reminder-bot

A small reminder bot for **Telegram Serverless** (`tgcloud`) — no VPS, no webhook
to manage. All times are Asia/Seoul (KST, UTC+9).

## Commands

| Command | What it does |
|---|---|
| `/remind <when> <text>` | set a reminder |
| `/list` | upcoming reminders in this chat |
| `/cancel <id>` | cancel one by its number |
| `/help` | usage |

**When formats**

- `in 2h`, `in 45m`, `in 1h 30m`, `in 2h30m`, `in 3 days`
- `today 21:30`, `tomorrow 09:00`
- `2026-12-24 18:00`
- `21:30` — today, or tomorrow if that time already passed

```
/remind in 2h check the ReFind deployment
/remind tomorrow 09:00 submit OOP II lab
/remind 2026-12-24 18:00 call Mubina about the project
```

## How it works

- `tgcloud/handlers/message.js` — command parsing; inserts rows into the
  `reminders` table (`tgcloud/schema.js`).
- `tgcloud/lib/remind.js` — pure time parsing/formatting (KST, no sdk imports,
  unit-tested in `test/`).
- `tgcloud/tasks/tick.js` — runs every minute via the `tick` schedule in
  `tgcloud.jsonc`, sends due reminders, marks them `sentAt`. Failed sends are
  logged and dropped (no endless retries).
- `/cancel` doesn't delete the row — it sets `cancelledAt`, and `tick` skips it.

Platform limits that shaped the design: cron is UTC-only, minimum one minute;
a scheduled task runs at most once and might start late within its minute, so a
reminder can fire up to ~60 s after its set time. Times are stored as unix
seconds, so any date works (not just the next 24 h).

## Deploy

```bash
npm install
npx tgcloud login     # CLI access token from @BotFather -> your bot -> Serverless -> CLI Access
npx tgcloud push      # upload code + schedule (also creates the table schema plan)
npx tgcloud migrate   # apply the schema (creates `reminders`)
npx tgcloud tasks     # check the tick schedule and its next run (UTC)
```

In `@BotFather -> your bot -> Serverless` you can also edit handlers and trigger
a test run from the phone; its console output shows up in the chat.

## Local tests

```bash
npm test              # node --test test/ — parsing, validation, formatting
```

No platform access is needed for the tests; the handler and task are exercised
with `npx tgcloud run handlers/message '{ text: "/help", chat: { id: 1 }, from: { id: 1 } }'`
after `login`.
