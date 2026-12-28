import { pgTable, text } from 'drizzle-orm/pg-core';

export const messages = pgTable('messages', {
  key: text().primaryKey(),
  text: text().notNull(),
});
