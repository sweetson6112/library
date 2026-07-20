import { db } from './index.ts';
import { libraryItems, readingProgress } from './schema.ts';
import { eq, and } from 'drizzle-orm';

// Get user library items with their reading progress
export async function getLibraryItems(userId: number) {
  try {
    // Left join reading progress to return all library items
    const results = await db
      .select({
        id: libraryItems.id,
        driveFileId: libraryItems.driveFileId,
        title: libraryItems.title,
        author: libraryItems.author,
        mimeType: libraryItems.mimeType,
        fileSize: libraryItems.fileSize,
        category: libraryItems.category,
        coverUrl: libraryItems.coverUrl,
        importedAt: libraryItems.importedAt,
        progressId: readingProgress.id,
        currentPage: readingProgress.currentPage,
        totalPages: readingProgress.totalPages,
        percentComplete: readingProgress.percentComplete,
        lastReadAt: readingProgress.lastReadAt,
        bookmarks: readingProgress.bookmarks,
      })
      .from(libraryItems)
      .leftJoin(
        readingProgress,
        and(
          eq(readingProgress.itemId, libraryItems.id),
          eq(readingProgress.userId, userId)
        )
      )
      .where(eq(libraryItems.userId, userId));

    return results;
  } catch (error) {
    console.error('Database query (getLibraryItems) failed:', error);
    throw new Error('Failed to retrieve library items.', { cause: error });
  }
}

// Add a new item to the user's library
export async function addLibraryItem(
  userId: number,
  item: {
    driveFileId: string;
    title: string;
    author?: string;
    mimeType?: string;
    fileSize?: number;
    category?: string;
    coverUrl?: string;
  }
) {
  try {
    const result = await db
      .insert(libraryItems)
      .values({
        userId,
        driveFileId: item.driveFileId,
        title: item.title,
        author: item.author || null,
        mimeType: item.mimeType || null,
        fileSize: item.fileSize || null,
        category: item.category || 'book',
        coverUrl: item.coverUrl || null,
      })
      .onConflictDoUpdate({
        target: [libraryItems.userId, libraryItems.driveFileId],
        set: {
          title: item.title,
          author: item.author || null,
          mimeType: item.mimeType || null,
          fileSize: item.fileSize || null,
          category: item.category || 'book',
          coverUrl: item.coverUrl || null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database insertion (addLibraryItem) failed:', error);
    throw new Error('Failed to import library item.', { cause: error });
  }
}

// Delete library item
export async function deleteLibraryItem(userId: number, itemId: number) {
  try {
    const result = await db
      .delete(libraryItems)
      .where(and(eq(libraryItems.id, itemId), eq(libraryItems.userId, userId)))
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database deletion (deleteLibraryItem) failed:', error);
    throw new Error('Failed to remove library item.', { cause: error });
  }
}

// Update or insert reading progress
export async function updateReadingProgress(
  userId: number,
  itemId: number,
  progress: {
    currentPage: string;
    totalPages?: number;
    percentComplete?: number;
    bookmarks?: string;
  }
) {
  try {
    const result = await db
      .insert(readingProgress)
      .values({
        userId,
        itemId,
        currentPage: progress.currentPage,
        totalPages: progress.totalPages || null,
        percentComplete: progress.percentComplete || 0,
        bookmarks: progress.bookmarks || null,
        lastReadAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [readingProgress.userId, readingProgress.itemId],
        set: {
          currentPage: progress.currentPage,
          totalPages: progress.totalPages || null,
          percentComplete: progress.percentComplete || 0,
          bookmarks: progress.bookmarks || null,
          lastReadAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database upsert (updateReadingProgress) failed:', error);
    throw new Error('Failed to update reading progress.', { cause: error });
  }
}
