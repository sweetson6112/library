import React, { useState, useEffect } from 'react';
import { X, Search, FileText, CheckCircle, ArrowRight, BookOpen, AlertCircle, Loader2 } from 'lucide-react';
import { DriveFile, LibraryItem } from '../types.ts';

interface DrivePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  googleDriveToken: string;
  firebaseToken: string;
  libraryItems: LibraryItem[];
  onImportItem: (file: DriveFile, category: 'book' | 'magazine') => Promise<void>;
}

export const DrivePickerModal: React.FC<DrivePickerModalProps> = ({
  isOpen,
  onClose,
  googleDriveToken,
  firebaseToken,
  libraryItems,
  onImportItem,
}) => {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [importingFileId, setImportingFileId] = useState<string | null>(null);

  const fetchDriveFiles = async (isLoadMore = false) => {
    if (!isOpen || !googleDriveToken) return;
    setLoading(true);
    setError(null);

    try {
      let url = `/api/drive/files?search=${encodeURIComponent(search)}`;
      if (isLoadMore && nextPageToken) {
        url += `&pageToken=${encodeURIComponent(nextPageToken)}`;
      }

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${firebaseToken}`,
          'X-Google-Drive-Token': googleDriveToken,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to list Google Drive files');
      }

      const data = await response.json();
      const fetchedFiles: DriveFile[] = data.files || [];

      if (isLoadMore) {
        setFiles((prev) => [...prev, ...fetchedFiles]);
      } else {
        setFiles(fetchedFiles);
      }
      setNextPageToken(data.nextPageToken || null);
    } catch (err: any) {
      console.error('Error fetching drive files:', err);
      setError(err.message || 'Error communicating with Google Drive');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDriveFiles();
    } else {
      setFiles([]);
      setSearch('');
      setNextPageToken(null);
      setError(null);
    }
  }, [isOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDriveFiles();
  };

  const handleImport = async (file: DriveFile, category: 'book' | 'magazine') => {
    setImportingFileId(file.id);
    try {
      await onImportItem(file, category);
    } catch (err) {
      console.error('Failed to import file:', err);
    } finally {
      setImportingFileId(null);
    }
  };

  const formatBytes = (bytesStr?: string) => {
    if (!bytesStr) return 'Unknown size';
    const bytes = parseInt(bytesStr, 10);
    if (isNaN(bytes)) return 'Unknown size';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!isOpen) return null;

  return (
    <div id="drive-picker-overlay" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div id="drive-picker-container" className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="font-sans font-bold text-lg text-white">Import Ebooks & Magazines</h2>
            <p className="text-xs text-slate-400">Select PDF and EPUB files hosted in your Google Drive</p>
          </div>
          <button
            id="close-picker-btn"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="p-4 border-b border-slate-800 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-slate-500" />
            <input
              id="drive-search-input"
              type="text"
              placeholder="Search PDF and EPUB files on Google Drive..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
          <button
            id="drive-search-btn"
            type="submit"
            className="bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            Search
          </button>
        </form>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div id="picker-error-banner" className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-4 rounded-xl flex items-start gap-3 mb-4">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Google Drive Connection Error</p>
                <p className="text-xs opacity-90 mt-1">{error}</p>
                <button
                  onClick={() => fetchDriveFiles()}
                  className="mt-2 text-xs font-semibold text-rose-400 underline hover:text-rose-300"
                >
                  Retry Connection
                </button>
              </div>
            </div>
          )}

          {files.length === 0 && !loading && !error && (
            <div className="text-center py-16 flex flex-col items-center justify-center">
              <div className="bg-slate-800/50 p-4 rounded-full mb-4">
                <BookOpen className="w-8 h-8 text-slate-500" />
              </div>
              <h3 className="text-slate-300 font-semibold mb-1">No matching files found</h3>
              <p className="text-slate-500 text-xs max-w-md">
                We couldn't find any PDF or EPUB files in your Google Drive. Upload your books or magazines to Google Drive first, then import them here.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {files.map((file) => {
              const isImported = libraryItems.some((item) => item.driveFileId === file.id);
              const isEpub = file.name.endsWith('.epub') || file.mimeType === 'application/epub+zip';
              const fileCategory = isEpub ? 'book' : 'magazine'; // default to magazine for PDFs, book for EPUBs, can be toggled!

              return (
                <div
                  key={file.id}
                  className="bg-slate-950/40 border border-slate-800/60 rounded-xl p-4 flex items-center justify-between hover:bg-slate-950/80 hover:border-slate-800 transition-all duration-200"
                >
                  <div className="flex items-center gap-3.5 flex-1 min-w-0 mr-4">
                    <div className={`p-2.5 rounded-lg ${isEpub ? 'bg-indigo-500/10 text-indigo-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-200 truncate" title={file.name}>
                        {file.name}
                      </p>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="font-mono text-[10px] text-slate-500 uppercase bg-slate-800 px-1.5 py-0.5 rounded">
                          {isEpub ? 'EPUB' : 'PDF'}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isImported ? (
                      <div className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold px-3 py-1.5 rounded-lg">
                        <CheckCircle className="w-4 h-4" />
                        <span>Saved</span>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          id={`import-book-${file.id}`}
                          onClick={() => handleImport(file, 'book')}
                          disabled={importingFileId !== null}
                          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                        >
                          {importingFileId === file.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ArrowRight className="w-3 h-3" />
                          )}
                          <span>Book</span>
                        </button>
                        <button
                          id={`import-mag-${file.id}`}
                          onClick={() => handleImport(file, 'magazine')}
                          disabled={importingFileId !== null}
                          className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                        >
                          {importingFileId === file.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ArrowRight className="w-3 h-3" />
                          )}
                          <span>Magazine</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {loading && (
            <div className="flex justify-center items-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
            </div>
          )}

          {nextPageToken && !loading && (
            <div className="flex justify-center mt-6">
              <button
                id="load-more-btn"
                onClick={() => fetchDriveFiles(true)}
                className="text-slate-400 hover:text-white text-xs font-semibold hover:bg-slate-800 border border-slate-800 px-4 py-2 rounded-lg transition-all"
              >
                Load More Files
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
