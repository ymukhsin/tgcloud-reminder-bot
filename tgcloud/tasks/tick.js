// tasks/tick.js — runs every minute via the "tick" schedule in tgcloud.jsonc.
// Finds reminders that are due, sends them, and marks them sent.
//
// A task runs at most once with no retries, so the send is idempotent: each
// reminder is marked sentAt whether or not the send succeeded. A failed send
// (user blocked the bot, chat deleted) is logged and dropped instead of being
// retried every minute forever.

import { api } from 'sdk';
import { db, eq, and, isNull, lte, asc } from 'sdk/db';
import { reminders } from '../schema.js';

const BATCH = 25;

export default async function () {
  const now = Math.floor(Date.now() / 1000);

  const due = await db.select().from(reminders)
    .where(and(
      isNull(reminders.sentAt),
      isNull(reminders.cancelledAt),
      lte(reminders.dueAt, now),
    ))
    .orderBy(asc(reminders.dueAt))
    .limit(BATCH)
    .all();

  for (const r of due) {
    try {
      await api.sendMessage({
        chat_id: r.chatId,
        text: `⏰ Reminder #${r.id}: ${r.text}`,
      });
    } catch (e) {
      console.error(`reminder #${r.id} failed: ${e?.description ?? e?.message ?? e}`);
    }
    await db.update(reminders).set({ sentAt: now }).where(eq(reminders.id, r.id)).run();
  }

  if (due.length > 0) {
    console.log(`tick: sent ${due.length} reminder(s) at ${now}`);
  }
}
