import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Library,
  FileText,
  Search,
  CloudLightning,
  Trash2,
  Bookmark,
  CheckCircle,
  TrendingUp,
  Download,
  DownloadCloud,
  ChevronRight,
  Info,
  Loader2,
  BookMarked,
  HelpCircle,
  LogOut,
  RefreshCw
} from 'lucide-react';
import { User, LibraryItem, DriveFile } from './types.ts';
import { initAuth, googleSignIn, logout } from './lib/firebase.ts';
import { GSIButton } from './components/GSIButton.tsx';
import { Navbar } from './components/Navbar.tsx';
import { DrivePickerModal } from './components/DrivePickerModal.tsx';
import { ReaderView } from './components/ReaderView.tsx';
import { getCachedFileIds, saveFileToCache, removeFileFromCache } from './lib/offline-cache.ts';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseToken, setFirebaseToken] = useState<string | null>(null);
  const [googleDriveToken, setGoogleDriveToken] = useState<string | null>(null);
  
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [cachedFileIds, setCachedFileIds] = useState<string[]>([]);
  
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'book' | 'magazine'>('all');
  
  // Modals / Overlays
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [activeReaderItem, setActiveReaderItem] = useState<LibraryItem | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);

  // Initialize Auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      async (firebaseUser, gToken) => {
        try {
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
          });
          setGoogleDriveToken(gToken);
          
          const token = await firebaseUser.getIdToken();
          setFirebaseToken(token);
          
          setIsAuthChecking(false);
        } catch (err: any) {
          console.error('Error during auth verification:', err);
          setAppError('Authentication error. Please try logging in again.');
          setIsAuthChecking(false);
        }
      },
      () => {
        // User logged out
        setUser(null);
        setFirebaseToken(null);
        setGoogleDriveToken(null);
        setLibraryItems([]);
        setIsAuthChecking(false);
      }
    );

    // Load offline cache records
    loadOfflineFileList();

    return () => unsubscribe();
  }, []);

  // Fetch library items whenever authentication is established
  useEffect(() => {
    if (firebaseToken) {
      fetchLibrary();
    }
  }, [firebaseToken]);

  // Load list of file IDs currently stored in IndexedDB
  const loadOfflineFileList = async () => {
    try {
      const ids = await getCachedFileIds();
      setCachedFileIds(ids);
    } catch (err) {
      console.error('Failed to retrieve offline file list:', err);
    }
  };

  const fetchLibrary = async () => {
    if (!firebaseToken) return;
    setIsSyncing(true);
    setAppError(null);
    try {
      const response = await fetch('/api/library', {
        headers: {
          Authorization: `Bearer ${firebaseToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to retrieve library items');
      }

      const data = await response.json();
      setLibraryItems(data.items || []);
    } catch (err: any) {
      console.error('Error retrieving library:', err);
      setAppError(err.message || 'Failed to sync library contents');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogin = async () => {
    setIsActionLoading(true);
    setAppError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        const idToken = await result.user.getIdToken();
        setFirebaseToken(idToken);
        setGoogleDriveToken(result.accessToken);
        setUser({
          uid: result.user.uid,
          email: result.user.email || '',
          displayName: result.user.displayName,
          photoURL: result.user.photoURL,
        });
      }
    } catch (err: any) {
      console.error('Sign in failed:', err);
      setAppError(err.message || 'Login failed. Please verify browser popup blocker configurations.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsActionLoading(true);
    try {
      await logout();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setIsActionLoading(false);
    }
  };

  // Import a Google Drive file to our Postgres Library
  const handleImportItem = async (file: DriveFile, category: 'book' | 'magazine') => {
    if (!firebaseToken) return;
    try {
      const response = await fetch('/api/library', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${firebaseToken}`,
        },
        body: JSON.stringify({
          driveFileId: file.id,
          title: file.name,
          mimeType: file.mimeType,
          fileSize: file.size ? parseInt(file.size, 10) : undefined,
          category: category,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to import item into library database');
      }

      await fetchLibrary(); // Refresh library list
    } catch (err: any) {
      console.error('Import item error:', err);
      throw err;
    }
  };

  // Delete an item from library database
  const handleDeleteItem = async (itemId: number, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid triggering open reader
    const confirmed = window.confirm('Are you sure you want to remove this item from Sweetsons Library 1.2b? Note: This does NOT delete the original file from your Google Drive.');
    if (!confirmed || !firebaseToken) return;

    try {
      const response = await fetch(`/api/library/${itemId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${firebaseToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete library item');
      }

      // Check if we also have it cached locally and remove it if so
      const item = libraryItems.find(i => i.id === itemId);
      if (item && cachedFileIds.includes(item.driveFileId)) {
        await removeFileFromCache(item.driveFileId);
        await loadOfflineFileList();
      }

      await fetchLibrary(); // Refresh library list
    } catch (err: any) {
      console.error('Delete item error:', err);
      alert('Failed to delete item: ' + err.message);
    }
  };

  // Toggle offline cache for a file
  const handleToggleOffline = async (item: LibraryItem, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid opening book
    if (!googleDriveToken || !firebaseToken) return;

    const isCurrentlyCached = cachedFileIds.includes(item.driveFileId);

    if (isCurrentlyCached) {
      // Delete from cache
      try {
        await removeFileFromCache(item.driveFileId);
        await loadOfflineFileList();
      } catch (err) {
        console.error('Failed to remove from cache:', err);
      }
    } else {
      // Fetch and save to cache
      setDownloadingFileId(item.driveFileId);
      try {
        const fileUrl = `/api/drive/file/${item.driveFileId}`;
        const response = await fetch(fileUrl, {
          headers: {
            Authorization: `Bearer ${firebaseToken}`,
            'X-Google-Drive-Token': googleDriveToken,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to download file data from Google Drive');
        }

        const buffer = await response.arrayBuffer();
        await saveFileToCache(item.driveFileId, item.title, item.mimeType || 'application/pdf', buffer);
        await loadOfflineFileList();
      } catch (err: any) {
        console.error('Offline caching failed:', err);
        alert('Could not download book for offline use: ' + err.message);
      } finally {
        setDownloadingFileId(null);
      }
    }
  };

  // Sync / save reading progress from ReaderView
  const handleSaveProgress = async (
    itemId: number,
    currentPage: string,
    totalPages?: number,
    bookmarks?: string
  ) => {
    if (!firebaseToken) return;
    try {
      const response = await fetch('/api/progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${firebaseToken}`,
        },
        body: JSON.stringify({
          itemId,
          currentPage,
          totalPages,
          percentComplete: totalPages ? Math.round((parseInt(currentPage, 10) / totalPages) * 100) : 0,
          bookmarks,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to synchronize reading progress');
      }

      // Update local state directly so progress reflects instantly
      setLibraryItems((prev) =>
        prev.map((item) => {
          if (item.id === itemId) {
            return {
              ...item,
              currentPage,
              totalPages: totalPages || item.totalPages,
              percentComplete: totalPages ? Math.round((parseInt(currentPage, 10) / totalPages) * 100) : item.percentComplete,
              bookmarks: bookmarks || item.bookmarks,
              lastReadAt: new Date().toISOString(),
            };
          }
          return item;
        })
      );
    } catch (err) {
      console.error('Save progress error:', err);
    }
  };

  // Format File Size
  const formatBytes = (bytes: number | null) => {
    if (bytes === null) return '';
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // State to filter sidebar
  // 'home' | 'books' | 'magazines' | 'offline' | 'notes'
  const [sidebarFilter, setSidebarFilter] = useState<'home' | 'books' | 'magazines' | 'offline' | 'notes'>('home');

  // Filtered items based on active sidebar tab AND search query
  const filteredItems = libraryItems.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.author && item.author.toLowerCase().includes(searchQuery.toLowerCase()));
    
    let matchesTab = true;
    if (sidebarFilter === 'books') {
      matchesTab = item.category === 'book';
    } else if (sidebarFilter === 'magazines') {
      matchesTab = item.category === 'magazine';
    } else if (sidebarFilter === 'offline') {
      matchesTab = cachedFileIds.includes(item.driveFileId);
    } else if (sidebarFilter === 'notes') {
      // Books containing custom annotations or page markers
      matchesTab = !!(item.bookmarks && item.bookmarks.trim().length > 0);
    }
    
    return matchesSearch && matchesTab;
  });

  // Calculate stats
  const totalBooks = libraryItems.filter(i => i.category === 'book').length;
  const totalMags = libraryItems.filter(i => i.category === 'magazine').length;
  const offlineCount = cachedFileIds.length;
  const continueReadingItems = libraryItems.filter(
    item => item.percentComplete !== null && item.percentComplete > 0 && item.percentComplete < 100
  ).sort((a, b) => {
    const dateA = a.lastReadAt ? new Date(a.lastReadAt).getTime() : 0;
    const dateB = b.lastReadAt ? new Date(b.lastReadAt).getTime() : 0;
    return dateB - dateA; // Most recently read first
  });

  // Helper to get a stable, beautiful cover palette for a book based on its ID or Title
  const getCoverPalette = (item: LibraryItem) => {
    const palettes = [
      { bg: 'from-emerald-800 to-slate-900', text: 'text-emerald-100', spine: 'bg-emerald-500/30' },
      { bg: 'from-amber-800 to-amber-950', text: 'text-amber-100', spine: 'bg-amber-400/30' },
      { bg: 'from-indigo-900 to-slate-950', text: 'text-indigo-100', spine: 'bg-indigo-400/30' },
      { bg: 'from-rose-900 to-stone-900', text: 'text-rose-100', spine: 'bg-rose-400/30' },
      { bg: 'from-teal-800 to-teal-950', text: 'text-teal-100', spine: 'bg-teal-400/30' },
      { bg: 'from-cyan-900 to-slate-900', text: 'text-cyan-100', spine: 'bg-cyan-400/30' }
    ];
    const index = Math.abs(item.title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)) % palettes.length;
    return palettes[index];
  };

  if (isAuthChecking) {
    return (
      <div id="auth-loading-screen" className="min-h-screen bg-[#FBF9F6] flex flex-col items-center justify-center text-slate-800">
        <Loader2 className="w-10 h-10 animate-spin text-teal-600 mb-4" />
        <p className="font-serif text-lg text-slate-800 font-bold">Sweetsons Library</p>
        <p className="font-mono text-[10px] text-slate-400 uppercase tracking-widest mt-1">Scribd Companion Interface...</p>
      </div>
    );
  }

  // Not signed in layout (Elegant Scribd branding landing card)
  if (!user) {
    return (
      <div id="landing-screen" className="min-h-screen bg-[#FBF9F6] text-slate-800 font-sans flex flex-col justify-between p-6 md:p-12 relative overflow-hidden">
        {/* Subtle decorative circles for high-fidelity paper background */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-teal-500/5 rounded-full filter blur-3xl -z-10" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-500/5 rounded-full filter blur-3xl -z-10" />

        <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col justify-center items-center text-center">
          <div className="bg-teal-600 p-4.5 rounded-3xl shadow-xl shadow-teal-600/10 mb-6 flex items-center justify-center text-white">
            <BookOpen className="w-12 h-12" />
          </div>
          
          <h1 className="font-serif font-extrabold text-4xl md:text-6xl tracking-tight text-slate-900 mb-4">
            Sweetsons <span className="text-teal-600 font-semibold font-sans text-3xl md:text-5xl block md:inline">Library 1.2b</span>
          </h1>
          
          <p className="text-slate-600 text-sm md:text-lg max-w-xl mb-10 font-normal leading-relaxed">
            A premium book & magazine reader with offline access and automatic bookmark synchronization.
            Synchronize your personal EPUB and PDF library hosted on <strong className="text-slate-800">Google Drive</strong>.
          </p>

          <div className="bg-white border border-slate-200 p-8 rounded-3xl max-w-md w-full shadow-xl shadow-stone-200/50">
            <h2 className="text-slate-900 font-serif font-bold text-xl mb-2.5">Access Your Shelf</h2>
            <p className="text-slate-500 text-xs mb-8 leading-relaxed">
              Connect via Google Authentication to read books privately. All annotations, saved reading history, and bookmarks are hosted safely in your private repository.
            </p>

            <div className="flex justify-center">
              <GSIButton onClick={handleLogin} disabled={isActionLoading} />
            </div>

            {isActionLoading && (
              <div className="flex items-center justify-center space-x-2 mt-4 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                <span>Opening Google secure sign-in...</span>
              </div>
            )}

            {appError && (
              <p className="text-rose-600 text-xs mt-4 bg-rose-50 border border-rose-100 px-3 py-2 rounded-xl">
                {appError}
              </p>
            )}
          </div>
        </div>

        {/* Feature Grid Banner */}
        <div className="max-w-4xl mx-auto w-full border-t border-slate-200/80 pt-8 mt-12 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <BookMarked className="w-6 h-6 text-teal-600 mb-2.5" />
            <h3 className="text-slate-800 font-serif font-bold text-sm">Personal Book vault</h3>
            <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">Host documents in Google Drive. Stream EPUBs and PDFs on-demand securely.</p>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <CloudLightning className="w-6 h-6 text-amber-600 mb-2.5" />
            <h3 className="text-slate-800 font-serif font-bold text-sm">Progress Autocase</h3>
            <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">Synchronize current reading pages and notes across devices in real time.</p>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <DownloadCloud className="w-6 h-6 text-indigo-600 mb-2.5" />
            <h3 className="text-slate-800 font-serif font-bold text-sm">Offline Cache System</h3>
            <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">Pre-download books onto your phone or laptop for seamless reading without an active internet connection.</p>
          </div>
        </div>
      </div>
    );
  }

  // Signed-in Scribd dashboard
  return (
    <div id="main-dashboard-wrapper" className="min-h-screen bg-[#FBF9F6] text-slate-800 font-sans flex flex-col">
      <Navbar
        user={user}
        onLogout={handleLogout}
        onOpenImport={() => setIsImportOpen(true)}
        isSyncing={isSyncing}
        onSync={fetchLibrary}
      />

      {/* Main Multi-Column Content Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 md:py-8 flex flex-col md:flex-row gap-8">
        
        {/* Left Side Navigation Pane - Scribd Style */}
        <aside className="w-full md:w-64 shrink-0 flex flex-col gap-6">
          {/* Main Navigation List */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
            <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-3 mb-2">My Library</p>
            <nav className="space-y-1">
              <button
                onClick={() => setSidebarFilter('home')}
                className={`w-full flex items-center justify-between text-left text-sm px-3.5 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                  sidebarFilter === 'home'
                    ? 'bg-teal-50 text-teal-800 font-semibold border-l-3 border-teal-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <Library className={`w-4 h-4 ${sidebarFilter === 'home' ? 'text-teal-600' : 'text-slate-400'}`} />
                  <span>Home Shelf</span>
                </div>
                <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold font-mono">
                  {libraryItems.length}
                </span>
              </button>

              <button
                onClick={() => setSidebarFilter('books')}
                className={`w-full flex items-center justify-between text-left text-sm px-3.5 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                  sidebarFilter === 'books'
                    ? 'bg-teal-50 text-teal-800 font-semibold border-l-3 border-teal-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <BookMarked className={`w-4 h-4 ${sidebarFilter === 'books' ? 'text-teal-600' : 'text-slate-400'}`} />
                  <span>Ebooks</span>
                </div>
                <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold font-mono">
                  {totalBooks}
                </span>
              </button>

              <button
                onClick={() => setSidebarFilter('magazines')}
                className={`w-full flex items-center justify-between text-left text-sm px-3.5 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                  sidebarFilter === 'magazines'
                    ? 'bg-teal-50 text-teal-800 font-semibold border-l-3 border-teal-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <FileText className={`w-4 h-4 ${sidebarFilter === 'magazines' ? 'text-teal-600' : 'text-slate-400'}`} />
                  <span>Magazines</span>
                </div>
                <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold font-mono">
                  {totalMags}
                </span>
              </button>

              <button
                onClick={() => setSidebarFilter('offline')}
                className={`w-full flex items-center justify-between text-left text-sm px-3.5 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                  sidebarFilter === 'offline'
                    ? 'bg-teal-50 text-teal-800 font-semibold border-l-3 border-teal-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <DownloadCloud className={`w-4 h-4 ${sidebarFilter === 'offline' ? 'text-teal-600' : 'text-slate-400'}`} />
                  <span>Offline Saved</span>
                </div>
                <span className="text-[10px] bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded font-bold font-mono">
                  {offlineCount}
                </span>
              </button>

              <button
                onClick={() => setSidebarFilter('notes')}
                className={`w-full flex items-center justify-between text-left text-sm px-3.5 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                  sidebarFilter === 'notes'
                    ? 'bg-teal-50 text-teal-800 font-semibold border-l-3 border-teal-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <Bookmark className={`w-4 h-4 ${sidebarFilter === 'notes' ? 'text-teal-600' : 'text-slate-400'}`} />
                  <span>Bookmarks & Notes</span>
                </div>
                <span className="text-[10px] bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded font-bold font-mono">
                  {libraryItems.filter(item => item.bookmarks && item.bookmarks.trim().length > 0).length}
                </span>
              </button>
            </nav>
          </div>

          {/* Quick Stats Summary widget */}
          <div className="bg-[#FAF6EE] border border-[#E9E4D6] rounded-2xl p-4 shadow-xs">
            <h4 className="font-serif font-bold text-xs text-stone-800 mb-2">Reading Quick Insight</h4>
            <div className="space-y-2 text-xs text-stone-600">
              <div className="flex justify-between items-center">
                <span>Completed Books</span>
                <span className="font-mono font-bold text-slate-800">
                  {libraryItems.filter(item => item.percentComplete === 100).length}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span>In Progress</span>
                <span className="font-mono font-bold text-slate-800">
                  {libraryItems.filter(item => item.percentComplete && item.percentComplete > 0 && item.percentComplete < 100).length}
                </span>
              </div>
              <div className="pt-2 border-t border-[#E3DEC9] flex justify-between items-center text-[10px] uppercase font-mono text-stone-500">
                <span>Cloud Sync status</span>
                <span className="text-teal-600 font-bold flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" />
                  Live
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Dashboard Content Panel */}
        <main className="flex-1 flex flex-col gap-6">
          {/* Error Banner */}
          {appError && (
            <div className="bg-rose-50 border border-rose-100 text-rose-800 p-4 rounded-xl flex justify-between items-center text-sm">
              <span>{appError}</span>
              <button onClick={() => setAppError(null)} className="text-xs font-bold hover:underline">Dismiss</button>
            </div>
          )}

          {/* Header Area with Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif font-bold text-2xl text-slate-900 capitalize">
                {sidebarFilter === 'home' ? 'Good Reading, Sweetson' : sidebarFilter + ' catalog'}
              </h2>
              <p className="text-xs text-slate-500">
                {sidebarFilter === 'home' 
                  ? "Here is your customized reading shelf."
                  : `Browse documents filtered inside ${sidebarFilter}`}
              </p>
            </div>

            {/* Scribd styled search input */}
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-slate-400" />
              <input
                id="library-search-input"
                type="text"
                placeholder="Search authors, titles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9.5 pr-4 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/10 focus:border-teal-500 transition-all shadow-xs"
              />
            </div>
          </div>

          {/* 1. CONTINUE READING CAROUSEL SHELF (Only on home tab) */}
          {sidebarFilter === 'home' && continueReadingItems.length > 0 && (
            <section id="continue-reading-shelf" className="bg-gradient-to-r from-teal-50/40 via-teal-50/20 to-white border border-teal-100 rounded-3xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5 text-teal-600 animate-pulse" />
                  <h3 className="font-serif font-bold text-lg text-slate-900">Continue Reading</h3>
                </div>
                <span className="text-xs font-semibold text-teal-700 bg-teal-100/60 px-2 py-0.5 rounded-full font-mono">
                  {continueReadingItems.length} active
                </span>
              </div>

              {/* Horizontal Slider container */}
              <div className="flex gap-4 overflow-x-auto pb-3 snap-x scrollbar-thin">
                {continueReadingItems.map((item) => {
                  const cover = getCoverPalette(item);
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveReaderItem(item)}
                      className="flex-none w-72 snap-start bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 cursor-pointer transition-all duration-300 shadow-xs hover:shadow-md flex space-x-3 group relative overflow-hidden"
                    >
                      {/* Physical book spine cover overlay */}
                      <div className={`w-14 h-20 bg-gradient-to-br ${cover.bg} rounded-md relative flex flex-col justify-between p-1.5 shrink-0 shadow`}>
                        <div className={`absolute left-0 top-0 w-1 h-full ${cover.spine} rounded-l`} />
                        <div className="text-[6px] uppercase font-bold text-white/55 tracking-wider truncate">
                          {item.category === 'book' ? 'Ebook' : 'Mag'}
                        </div>
                        <span className="font-serif text-[7px] text-white/90 font-bold leading-tight line-clamp-2">
                          {item.title}
                        </span>
                      </div>

                      {/* Info */}
                      <div className="flex-1 flex flex-col justify-between min-w-0">
                        <div>
                          <h4 className="font-serif font-bold text-xs text-slate-900 group-hover:text-teal-600 transition-colors truncate">
                            {item.title}
                          </h4>
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">{item.author || 'Drive Source'}</p>
                        </div>
                        
                        <div className="mt-2">
                          <div className="flex justify-between items-center text-[9px] text-slate-400 mb-1 font-medium font-mono">
                            <span>Page {item.currentPage}</span>
                            <span>{item.percentComplete}% complete</span>
                          </div>
                          <div className="w-full bg-slate-100 h-1 rounded-full overflow-hidden">
                            <div className="bg-teal-600 h-full rounded-full" style={{ width: `${item.percentComplete}%` }}></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. CATALOGUE GRID */}
          <section className="flex-1">
            <div className="flex items-center justify-between mb-4.5 border-b border-slate-200 pb-2">
              <h3 className="font-serif font-bold text-md text-slate-800">
                {sidebarFilter === 'home' ? 'All Shelf Items' : `${sidebarFilter} items`}
              </h3>
              <p className="text-xs text-slate-500">{filteredItems.length} listed</p>
            </div>

            {libraryItems.length === 0 ? (
              <div className="text-center py-20 bg-white border border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center p-6 shadow-xs">
                <div className="bg-slate-50 p-4.5 rounded-full mb-4">
                  <Library className="w-8 h-8 text-slate-300" />
                </div>
                <h3 className="text-slate-800 font-serif font-bold text-lg">Your Library Shelf is Empty</h3>
                <p className="text-slate-500 text-xs max-w-sm mt-2 mb-6 leading-relaxed">
                  Import PDF & EPUB books directly from your private Google Drive files to initialize your personalized reading catalog.
                </p>
                <button
                  id="library-import-helper-btn"
                  onClick={() => setIsImportOpen(true)}
                  className="bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl shadow-md shadow-teal-600/10 transition-all cursor-pointer"
                >
                  Connect Drive Files
                </button>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="text-center py-16 bg-white border border-slate-150 rounded-3xl p-6">
                <p className="text-slate-400 text-sm">No documents found matching this filter or search index.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredItems.map((item) => {
                  const isCached = cachedFileIds.includes(item.driveFileId);
                  const isDownloading = downloadingFileId === item.driveFileId;
                  const cover = getCoverPalette(item);
                  
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveReaderItem(item)}
                      className="group bg-white border border-slate-200 hover:border-teal-400 rounded-2xl p-4.5 flex space-x-4 transition-all duration-300 shadow-xs hover:shadow-md cursor-pointer relative"
                    >
                      {/* Interactive visual book cover */}
                      <div className={`w-20 h-28 bg-gradient-to-br ${cover.bg} rounded-xl relative flex flex-col justify-between p-2.5 shrink-0 shadow-sm group-hover:scale-102 group-hover:shadow transition-all`}>
                        {/* Book Spine design */}
                        <div className={`absolute left-0 top-0 w-1.5 h-full ${cover.spine} rounded-l`} />
                        
                        {/* Book tag category */}
                        <span className="text-[7px] uppercase font-bold text-white/50 tracking-widest truncate">
                          {item.category === 'book' ? 'Ebook' : 'Magazine'}
                        </span>

                        <div className="min-h-0">
                          <h4 className="font-serif font-bold text-[9px] text-white leading-snug line-clamp-3">
                            {item.title}
                          </h4>
                          <p className="text-[7px] text-white/70 italic truncate mt-1">
                            {item.author || 'Google Drive'}
                          </p>
                        </div>
                      </div>

                      {/* Text content details */}
                      <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className={`text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded font-mono ${
                              item.category === 'book'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}>
                              {item.category === 'book' ? 'Ebook' : 'Magazine'}
                            </span>

                            {/* Download / Bookmark control actions */}
                            <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                id={`offline-toggle-${item.id}`}
                                onClick={(e) => handleToggleOffline(item, e)}
                                disabled={isDownloading}
                                title={isCached ? 'Remove downloaded files' : 'Download for offline flight mode'}
                                className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                  isCached
                                    ? 'bg-teal-50 border-teal-200 text-teal-600 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600'
                                    : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600 hover:border-slate-300'
                                }`}
                              >
                                {isDownloading ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isCached ? (
                                  <CheckCircle className="w-3 h-3" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                              </button>

                              <button
                                id={`delete-library-${item.id}`}
                                onClick={(e) => handleDeleteItem(item.id, e)}
                                className="p-1.5 bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                                title="Remove from Library"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <h3 className="font-serif font-bold text-slate-900 text-sm leading-snug group-hover:text-teal-600 transition-colors line-clamp-2">
                            {item.title}
                          </h3>
                          <p className="text-slate-500 text-[11px] truncate">
                            {item.author || 'Drive Document'}
                          </p>
                        </div>

                        {/* Progress slider / start reading link */}
                        <div className="pt-2 border-t border-slate-100">
                          {item.percentComplete !== null && item.percentComplete > 0 ? (
                            <div>
                              <div className="flex justify-between text-[10px] text-slate-400 mb-1 font-mono">
                                <span>{item.percentComplete}% progress</span>
                                <span>p. {item.currentPage}</span>
                              </div>
                              <div className="w-full bg-slate-100 h-1 rounded-full overflow-hidden">
                                <div className="bg-teal-600 h-full rounded-full transition-all duration-300" style={{ width: `${item.percentComplete}%` }}></div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between text-slate-400 text-[10px] font-medium">
                              <span>Unread</span>
                              <span className="flex items-center gap-0.5 text-teal-600 group-hover:translate-x-0.5 transition-transform">
                                <span>Read Book</span>
                                <ChevronRight className="w-3 h-3" />
                              </span>
                            </div>
                          )}

                          {/* File detail / date metadata row */}
                          <div className="flex justify-between text-[9px] text-slate-400 mt-2 font-mono">
                            <span>{formatBytes(item.fileSize)}</span>
                            {item.lastReadAt && (
                              <span>Last read {new Date(item.lastReadAt).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Google Drive Import Picker overlay */}
      <DrivePickerModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        googleDriveToken={googleDriveToken || ''}
        firebaseToken={firebaseToken || ''}
        libraryItems={libraryItems}
        onImportItem={handleImportItem}
      />

      {/* Full screen document Reader overlay */}
      {activeReaderItem && (
        <ReaderView
          item={activeReaderItem}
          googleDriveToken={googleDriveToken || ''}
          firebaseToken={firebaseToken || ''}
          onClose={() => {
            setActiveReaderItem(null);
            fetchLibrary(); // Refresh library stats and reading progress
          }}
          onSaveProgress={handleSaveProgress}
        />
      )}

      {/* Footer */}
      <footer id="dashboard-footer" className="bg-[#FAF8F5] border-t border-slate-200/80 py-8 text-center text-xs text-slate-500 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-4">
          <p>© {new Date().getFullYear()} Sweetsons Library 1.2b. Inspired by Scribd's premium interface. Read offline privately.</p>
          <div className="flex items-center space-x-3">
            <span className="flex items-center gap-1 text-[10px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200/50 font-mono">
              IndexedDB Storage Cache
            </span>
            <span className="flex items-center gap-1 text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200/50 font-mono">
              Cloud SQL Sync
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

