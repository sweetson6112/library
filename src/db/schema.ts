import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp, unique } from 'drizzle-orm/pg-core';

// Define the 'users' table.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'library_items' table.
export const libraryItems = pgTable('library_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  driveFileId: text('drive_file_id').notNull(),
  title: text('title').notNull(),
  author: text('author'),
  mimeType: text('mime_type'),
  fileSize: integer('file_size'),
  category: text('category').default('book'), // 'book' or 'magazine'
  coverUrl: text('cover_url'),
  importedAt: timestamp('imported_at').defaultNow(),
}, (table) => {
  return {
    userFileUnique: unique('user_file_unique').on(table.userId, table.driveFileId),
  };
});

// Define the 'reading_progress' table.
export const readingProgress = pgTable('reading_progress', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  itemId: integer('item_id')
    .references(() => libraryItems.id, { onDelete: 'cascade' })
    .notNull(),
  currentPage: text('current_page').notNull().default('1'), // string to support page numbers or EPUB CFI locators
  totalPages: integer('total_pages'),
  percentComplete: integer('percent_complete').default(0),
  lastReadAt: timestamp('last_read_at').defaultNow(),
  bookmarks: text('bookmarks'), // JSON string of bookmarks, highlights, etc.
}, (table) => {
  return {
    userItemUnique: unique('user_item_unique').on(table.userId, table.itemId),
  };
});

// Define relations for 'users'
export const usersRelations = relations(users, ({ many }) => ({
  libraryItems: many(libraryItems),
  readingProgress: many(readingProgress),
}));

// Define relations for 'libraryItems'
export const libraryItemsRelations = relations(libraryItems, ({ one, many }) => ({
  user: one(users, {
    fields: [libraryItems.userId],
    references: [users.id],
  }),
  progress: one(readingProgress, {
    fields: [libraryItems.id],
    references: [readingProgress.itemId],
  }),
}));

// Define relations for 'readingProgress'
export const readingProgressRelations = relations(readingProgress, ({ one }) => ({
  user: one(users, {
    fields: [readingProgress.userId],
    references: [users.id],
  }),
  item: one(libraryItems, {
    fields: [readingProgress.itemId],
    references: [libraryItems.id],
  }),
}));
