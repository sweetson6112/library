// Utility to manage browser local IndexedDB for caching PDFs and EPUB files
// This enables full offline reading capabilities without size limits.

const DB_NAME = 'ScribdReaderOfflineDB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_files';

export interface CachedFile {
  fileId: string;
  title: string;
  mimeType: string;
  data: ArrayBuffer;
  savedAt: number;
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'fileId' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error || new Error('Failed to open offline database'));
    };
  });
}

// Save a file to local IndexedDB cache
export async function saveFileToCache(
  fileId: string,
  title: string,
  mimeType: string,
  data: ArrayBuffer
): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const cachedItem: CachedFile = {
        fileId,
        title,
        mimeType,
        data,
        savedAt: Date.now(),
      };

      const request = store.put(cachedItem);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Failed to write to IndexedDB:', error);
    throw error;
  }
}

// Retrieve a file from local IndexedDB cache
export async function getFileFromCache(fileId: string): Promise<CachedFile | null> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(fileId);

      request.onsuccess = () => {
        resolve(request.result || null);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.error('Failed to read from IndexedDB:', error);
    return null;
  }
}

// List all file IDs currently cached offline
export async function getCachedFileIds(): Promise<string[]> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAllKeys();

      request.onsuccess = () => {
        resolve((request.result as string[]) || []);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.error('Failed to read keys from IndexedDB:', error);
    return [];
  }
}

// Delete a cached file from IndexedDB
export async function removeFileFromCache(fileId: string): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(fileId);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Failed to delete from IndexedDB:', error);
    throw error;
  }
}
