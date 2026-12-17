import { table, integer, text, index } from 'sdk/db';

// Reminders live in one table. Times are unix seconds (UTC); the bot displays
// them in Asia/Seoul. There are no foreign keys on this platform, so chat/user
// ids are plain integers.
export const reminders = table('reminders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chatId: integer('chat_id').notNull(),
  userId: integer('user_id').notNull(),
  text: text('text').notNull(),
  dueAt: integer('due_at').notNull(),
  createdAt: integer('created_at').notNull(),
  sentAt: integer('sent_at'),        // set by tasks/tick once delivered
  cancelledAt: integer('cancelled_at'), // set by /cancel
}, (t) => ({
  // The tick query: unsent, uncancelled, due.
  dueIdx: index('idx_reminders_due').on(t.sentAt, t.cancelledAt, t.dueAt),
  // /list: one chat's upcoming reminders.
  chatIdx: index('idx_reminders_chat').on(t.chatId, t.sentAt),
}));
