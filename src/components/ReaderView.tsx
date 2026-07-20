import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Bookmark, Pocket, Info, Loader2, Save, AlertCircle, RefreshCw } from 'lucide-react';
import { LibraryItem } from '../types.ts';
import { getFileFromCache, saveFileToCache } from '../lib/offline-cache.ts';

interface ReaderViewProps {
  item: LibraryItem;
  googleDriveToken: string;
  firebaseToken: string;
  onClose: () => void;
  onSaveProgress: (itemId: number, currentPage: string, totalPages?: number, bookmarks?: string) => Promise<void>;
}

export const ReaderView: React.FC<ReaderViewProps> = ({
  item,
  googleDriveToken,
  firebaseToken,
  onClose,
  onSaveProgress,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isOfflineCached, setIsOfflineCached] = useState(false);

  // Reader progress state
  const [currentPage, setCurrentPage] = useState<number>(() => {
    const pageNum = parseInt(item.currentPage || '1', 10);
    return isNaN(pageNum) ? 1 : pageNum;
  });
  const [totalPages, setTotalPages] = useState<number>(item.totalPages || 100);
  const [noteText, setNoteText] = useState('');
  const [savedNotes, setSavedNotes] = useState<{ page: number; text: string }[]>(() => {
    try {
      return item.bookmarks ? JSON.parse(item.bookmarks) : [];
    } catch {
      return [];
    }
  });

  const [savingProgress, setSavingProgress] = useState(false);

  // Fetch or load file content
  useEffect(() => {
    let isMounted = true;
    const loadFile = async () => {
      setLoading(true);
      setError(null);

      try {
        // 1. Check local IndexedDB cache first
        const cached = await getFileFromCache(item.driveFileId);
        if (cached && isMounted) {
          console.log('[READER] Loaded from IndexedDB local cache!');
          setIsOfflineCached(true);
          const blob = new Blob([cached.data], { type: cached.mimeType || 'application/pdf' });
          const url = URL.createObjectURL(blob);
          setObjectUrl(url);
          setLoading(false);
          return;
        }

        // 2. If not offline, we fetch it from our backend proxy
        if (!navigator.onLine) {
          throw new Error('This file is not cached for offline reading. Please connect to the internet to load it.');
        }

        console.log('[READER] Fetching file from backend proxy...');
        const fileUrl = `/api/drive/file/${item.driveFileId}`;
        const response = await fetch(fileUrl, {
          headers: {
            Authorization: `Bearer ${firebaseToken}`,
            'X-Google-Drive-Token': googleDriveToken,
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to load book from Google Drive (Status: ${response.status})`);
        }

        const arrayBuffer = await response.arrayBuffer();

        // Save to IndexedDB cache for next time
        await saveFileToCache(
          item.driveFileId,
          item.title,
          item.mimeType || 'application/pdf',
          arrayBuffer
        );

        if (isMounted) {
          setIsOfflineCached(true);
          const blob = new Blob([arrayBuffer], { type: item.mimeType || 'application/pdf' });
          const url = URL.createObjectURL(blob);
          setObjectUrl(url);
          setLoading(false);
        }
      } catch (err: any) {
        console.error('[READER] Failed to load file:', err);
        if (isMounted) {
          setError(err.message || 'Failed to open document.');
          setLoading(false);
        }
      }
    };

    loadFile();

    return () => {
      isMounted = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [item.driveFileId]);

  // Sync / save progress
  const handleSaveProgress = async (targetPage = currentPage, targetTotal = totalPages, targetNotes = savedNotes) => {
    setSavingProgress(true);
    try {
      const notesJson = JSON.stringify(targetNotes);
      await onSaveProgress(item.id, String(targetPage), targetTotal, notesJson);
    } catch (err) {
      console.error('[READER] Failed to save progress:', err);
    } finally {
      setSavingProgress(false);
    }
  };

  const handlePageChange = (newPage: number) => {
    const validPage = Math.max(1, Math.min(newPage, totalPages));
    setCurrentPage(validPage);
    handleSaveProgress(validPage, totalPages, savedNotes);

    // Update current note view if any notes exist for this page
    const existingNote = savedNotes.find(n => n.page === validPage);
    setNoteText(existingNote ? existingNote.text : '');
  };

  const handleAddNote = () => {
    if (!noteText.trim()) return;

    // Filter out previous note for this page
    const updatedNotes = savedNotes.filter(n => n.page !== currentPage);
    updatedNotes.push({ page: currentPage, text: noteText.trim() });
    
    // Sort notes by page
    updatedNotes.sort((a, b) => a.page - b.page);

    setSavedNotes(updatedNotes);
    handleSaveProgress(currentPage, totalPages, updatedNotes);
  };

  const handleDeleteNote = (page: number) => {
    const updatedNotes = savedNotes.filter(n => n.page !== page);
    setSavedNotes(updatedNotes);
    if (page === currentPage) {
      setNoteText('');
    }
    handleSaveProgress(currentPage, totalPages, updatedNotes);
  };

  // Setup note on page render
  useEffect(() => {
    const currentNote = savedNotes.find(n => n.page === currentPage);
    setNoteText(currentNote ? currentNote.text : '');
  }, [currentPage]);

  const percent = Math.min(100, Math.max(0, Math.round((currentPage / totalPages) * 100)));

  return (
    <div id="reader-fullscreen" className="fixed inset-0 bg-slate-950 z-50 flex flex-col overflow-hidden text-slate-100 font-sans">
      {/* Header Controls */}
      <div className="bg-slate-900 border-b border-slate-800 h-16 flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center space-x-4 min-w-0">
          <button
            id="close-reader-btn"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate pr-4 text-white" title={item.title}>
              {item.title}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">{item.author || 'Unknown Author'}</p>
          </div>
        </div>

        {/* Navigation & Progress bar */}
        <div className="hidden md:flex items-center space-x-6">
          <div className="flex items-center space-x-2">
            <button
              id="prev-page-btn"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 rounded text-slate-200 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center space-x-1 text-xs">
              <span className="font-semibold text-white">Page</span>
              <input
                id="current-page-input"
                type="number"
                min="1"
                max={totalPages}
                value={currentPage}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) handlePageChange(val);
                }}
                className="w-12 bg-slate-950 border border-slate-800 text-center rounded py-0.5 px-1 font-semibold text-slate-200 focus:outline-none focus:border-emerald-500 font-mono"
              />
              <span className="text-slate-500">of</span>
              <input
                id="total-pages-input"
                type="number"
                min="1"
                value={totalPages}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) {
                    setTotalPages(val);
                    handleSaveProgress(currentPage, val, savedNotes);
                  }
                }}
                className="w-12 bg-slate-950 border border-slate-800 text-center rounded py-0.5 px-1 text-slate-400 focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
            <button
              id="next-page-btn"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 rounded text-slate-200 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mini progress line */}
          <div className="flex items-center space-x-2">
            <div className="w-24 bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div className="bg-emerald-400 h-full rounded-full transition-all duration-300" style={{ width: `${percent}%` }}></div>
            </div>
            <span className="text-xs font-semibold text-slate-400 font-mono">{percent}%</span>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* Status Indicators */}
          {savingProgress ? (
            <span className="text-slate-500 text-xs flex items-center gap-1">
              <RefreshCw className="w-3 h-3 animate-spin text-emerald-400" />
              <span>Syncing...</span>
            </span>
          ) : (
            <span className="text-emerald-400/80 text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-mono">
              Synced
            </span>
          )}

          {isOfflineCached && (
            <span
              id="offline-badge"
              className="text-indigo-400 text-[10px] bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20 font-mono"
              title="This book is saved locally for offline reading"
            >
              Offline Ready
            </span>
          )}

          <button
            id="close-reader-btn-top"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content Pane */}
      <div className="flex-1 flex overflow-hidden">
        {/* Document Viewer Column */}
        <div className="flex-1 bg-slate-950 flex items-center justify-center relative">
          {loading && (
            <div className="absolute inset-0 bg-slate-950 z-10 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-emerald-400" />
              <p className="text-slate-400 text-sm">Opening document...</p>
            </div>
          )}

          {error && (
            <div className="max-w-md text-center p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center">
              <AlertCircle className="w-12 h-12 text-rose-500 mb-4" />
              <h3 className="text-white font-bold mb-2">Could Not Open Document</h3>
              <p className="text-slate-400 text-sm mb-6">{error}</p>
              <button
                onClick={onClose}
                className="bg-slate-800 hover:bg-slate-700 text-white px-5 py-2 rounded-lg font-semibold text-sm transition-colors cursor-pointer"
              >
                Go Back to Library
              </button>
            </div>
          )}

          {objectUrl && !loading && !error && (
            <div id="pdf-viewer-frame-container" className="w-full h-full p-2 md:p-4">
              {/* Load PDF directly in an iframe from the object URL, with toolbar disabled for security */}
              <iframe
                id="pdf-reader-frame"
                src={`${objectUrl}#toolbar=0&navpanes=0`}
                className="w-full h-full rounded-xl border border-slate-850 shadow-2xl bg-slate-900"
                title="Ebook PDF Viewer"
                allow="fullscreen"
              />
            </div>
          )}
        </div>

        {/* Sync panel: Bookmarks & Reader Companion Column */}
        <div className="w-80 bg-slate-900 border-l border-slate-800 flex flex-col shrink-0 hidden lg:flex">
          {/* Companion header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">Reader Notes & Sync</span>
            <Bookmark className="w-4 h-4 text-emerald-400" />
          </div>

          {/* Quick Stats */}
          <div className="p-4 bg-slate-950/40 border-b border-slate-800/80">
            <div className="flex justify-between items-center text-xs text-slate-400 mb-2">
              <span>Read progress</span>
              <span className="font-mono text-slate-200">{currentPage} / {totalPages} pages</span>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div className="bg-emerald-400 h-full rounded-full transition-all duration-300" style={{ width: `${percent}%` }}></div>
            </div>
          </div>

          {/* Saved bookmarks / notes */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-300 mb-2">Bookmarks & Annotations</h3>
            {savedNotes.length === 0 ? (
              <div className="text-center py-8 text-slate-600">
                <p className="text-xs">No annotations on this book yet.</p>
                <p className="text-[10px] opacity-75 mt-1">Type in the box below to save key points.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {savedNotes.map((note) => (
                  <div
                    key={note.page}
                    className={`p-3 rounded-lg text-xs border transition-all ${
                      note.page === currentPage
                        ? 'bg-emerald-500/10 border-emerald-500/20'
                        : 'bg-slate-950/40 border-slate-800/60 hover:bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <button
                        onClick={() => handlePageChange(note.page)}
                        className="font-semibold text-emerald-400 font-mono hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Pocket className="w-3.5 h-3.5" />
                        <span>Page {note.page}</span>
                      </button>
                      <button
                        onClick={() => handleDeleteNote(note.page)}
                        className="text-slate-500 hover:text-rose-400 font-bold px-1 rounded transition-colors"
                        title="Delete note"
                      >
                        ×
                      </button>
                    </div>
                    <p className="text-slate-300 leading-relaxed whitespace-pre-line">{note.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add annotation form */}
          <div className="p-4 bg-slate-950 border-t border-slate-850">
            <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5 font-mono">
              Add Note for Page {currentPage}
            </label>
            <textarea
              id="note-textarea"
              rows={3}
              placeholder="Write a thought, insight or quote..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
            <button
              id="save-note-btn"
              onClick={handleAddNote}
              disabled={!noteText.trim()}
              className="w-full mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs py-2 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Page Note</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile control footer */}
      <div className="bg-slate-900 border-t border-slate-800 h-14 flex md:hidden items-center justify-between px-6 shrink-0">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="text-xs font-semibold text-slate-300 disabled:opacity-40"
        >
          Previous
        </button>
        <div className="text-xs font-semibold text-slate-200">
          Page {currentPage} of {totalPages}
        </div>
        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="text-xs font-semibold text-slate-300 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
};
