// handlers/message.js — the bot's command surface.
//
//   /remind <when> <text>   create a reminder
//   /list                   upcoming reminders in this chat
//   /cancel <id>            cancel one by its number
//   /help                   this text
//
// Times are read and shown in Asia/Seoul (UTC+9). Everything is stored as unix
// seconds; tasks/tick is what actually fires the reminder.

import { api } from 'sdk';
import { db, eq, and, isNull, asc } from 'sdk/db';
import { reminders } from '../schema.js';
import { parseWhen, formatWhen, formatIn } from '../lib/remind.js';

const MAX_TEXT = 500;

const HELP = [
  '⏰ Reminder bot — times are KST (UTC+9).',
  '',
  '/remind <when> <text> — set a reminder',
  '/list — upcoming reminders in this chat',
  '/cancel <id> — cancel a reminder',
  '',
  'When formats:',
  '  in 2h  •  in 45m  •  in 1h 30m  •  in 3 days',
  '  today 21:30  •  tomorrow 09:00',
  '  2026-12-24 18:00  •  21:30 (today, or tomorrow if passed)',
  '',
  'Examples:',
  '  /remind in 2h check the ReFind deployment',
  '  /remind tomorrow 09:00 submit OOP II lab',
  '  /remind 2026-12-24 18:00 call Mubina about the project',
].join('\n');

const USAGE = [
  'Usage: /remind <when> <text>',
  '  /remind in 2h check the ReFind deployment',
  '  /remind tomorrow 09:00 submit OOP II lab',
  '  /remind 2026-12-24 18:00 call Mubina about the project',
  'Times are KST. /help for all formats.',
].join('\n');

async function reply(chatId, text) {
  await api.sendMessage({ chat_id: chatId, text });
}

export default async function (message) {
  const raw = message.text?.trim();
  if (!raw || !raw.startsWith('/') || message.from?.is_bot) return;

  const chatId = message.chat.id;
  const userId = message.from.id;
  const [head, ...restParts] = raw.split(/\s+/);
  const cmd = head.slice(1).split('@')[0].toLowerCase();
  const rest = restParts.join(' ').trim();

  if (cmd === 'start' || cmd === 'help') {
    await reply(chatId, HELP);
    return;
  }

  if (cmd === 'remind') {
    const nowMs = Date.now();
    const parsed = parseWhen(rest, nowMs);
    if (parsed.error) {
      await reply(chatId, `Couldn't read the time (${parsed.error}).\n\n${USAGE}`);
      return;
    }
    const text = parsed.rest;
    if (!text) {
      await reply(chatId, `Missing the reminder text.\n\n${USAGE}`);
      return;
    }
    const dueAt = Math.floor(parsed.dueMs / 1000);
    const [row] = await db.insert(reminders).values({
      chatId,
      userId,
      text: text.slice(0, MAX_TEXT),
      dueAt,
      createdAt: Math.floor(nowMs / 1000),
    }).returning({ id: reminders.id });

    await reply(
      chatId,
      `✅ Reminder #${row.id} set for ${formatWhen(parsed.dueMs)} (${formatIn(parsed.dueMs, nowMs)}).\n${text.slice(0, MAX_TEXT)}`,
    );
    return;
  }

  if (cmd === 'list') {
    const rows = await db.select().from(reminders)
      .where(and(eq(reminders.chatId, chatId), isNull(reminders.sentAt), isNull(reminders.cancelledAt)))
      .orderBy(asc(reminders.dueAt))
      .limit(20)
      .all();

    if (rows.length === 0) {
      await reply(chatId, 'No upcoming reminders here.\nTry: /remind in 10m stretch');
      return;
    }
    const lines = rows.map((r) => {
      const body = r.text.length > 60 ? `${r.text.slice(0, 57)}...` : r.text;
      return `#${r.id}  ${formatWhen(r.dueAt * 1000)} — ${body}`;
    });
    await reply(chatId, `Upcoming reminders:\n\n${lines.join('\n')}\n\n/cancel <id> to remove one.`);
    return;
  }

  if (cmd === 'cancel') {
    const id = Number(rest);
    if (!Number.isInteger(id) || id <= 0) {
      await reply(chatId, 'Usage: /cancel <id> — see /list for the numbers.');
      return;
    }
    const res = await db.update(reminders)
      .set({ cancelledAt: Math.floor(Date.now() / 1000) })
      .where(and(eq(reminders.id, id), eq(reminders.chatId, chatId), isNull(reminders.sentAt), isNull(reminders.cancelledAt)))
      .run();

    if (res.rowsAffected === 0) {
      await reply(chatId, `No active reminder #${id} in this chat. Check /list.`);
      return;
    }
    await reply(chatId, `🗑 Cancelled reminder #${id}.`);
    return;
  }

  await reply(chatId, `Unknown command. /help for the list.`);
}
