import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  organizerName: text('organizer_name'),
  giftDate: text('gift_date'),
  budget: text('budget'),
  message: text('message'),
  inviteTokenHash: text('invite_token_hash').notNull().unique(),
  adminTokenHash: text('admin_token_hash').notNull().unique(),
  registrationsOpen: integer('registrations_open').notNull().default(1),
  organizerSeesAssignments: integer('organizer_sees_assignments').notNull().default(0),
  drawnAt: text('drawn_at'),
  createdAt: text('created_at').notNull(),
});

export const participants = sqliteTable(
  'participants',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    normalizedName: text('normalized_name').notNull(),
    wish: text('wish'),
    tokenHash: text('token_hash').notNull().unique(),
    receiverId: text('receiver_id'),
    stayAnonymous: integer('stay_anonymous').notNull().default(1),
    giftGivenAt: text('gift_given_at'),
    remindedAt: text('reminded_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('participants_event_name_unique').on(table.eventId, table.normalizedName)],
);

export type EventRow = typeof events.$inferSelect;
export type ParticipantRow = typeof participants.$inferSelect;
