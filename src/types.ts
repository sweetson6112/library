export interface User {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}

export interface LibraryItem {
  id: number;
  driveFileId: string;
  title: string;
  author: string | null;
  mimeType: string | null;
  fileSize: number | null;
  category: 'book' | 'magazine';
  coverUrl: string | null;
  importedAt: string;
  
  // Progress joined fields (may be null if unread)
  progressId: number | null;
  currentPage: string | null;
  totalPages: number | null;
  percentComplete: number | null;
  lastReadAt: string | null;
  bookmarks: string | null; // JSON string
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
  createdTime?: string;
}

export interface ReadingProgressData {
  itemId: number;
  currentPage: string;
  totalPages?: number;
  percentComplete?: number;
  bookmarks?: string;
}
