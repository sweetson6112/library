import React, { useState, useEffect } from 'react';
import { LogOut, BookOpen, Wifi, WifiOff, RefreshCw, Plus } from 'lucide-react';
import { User } from '../types.ts';

interface NavbarProps {
  user: User | null;
  onLogout: () => void;
  onOpenImport: () => void;
  isSyncing: boolean;
  onSync: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  onLogout,
  onOpenImport,
  isSyncing,
  onSync,
}) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header id="app-navbar" className="bg-white border-b border-slate-200/80 text-slate-800 h-16 flex items-center justify-between px-6 sticky top-0 z-40 shadow-xs">
      <div className="flex items-center space-x-3.5">
        <div className="bg-teal-600 p-2 rounded-xl text-white shadow-sm shadow-teal-600/10">
          <BookOpen id="nav-logo" className="w-5.5 h-5.5" />
        </div>
        <div>
          <h1 className="font-serif font-bold text-xl tracking-tight text-slate-900">
            Sweetsons <span className="text-teal-600 font-semibold font-sans text-lg">Library 1.2b</span>
          </h1>
          <p className="font-sans font-medium text-[9px] text-teal-600/80 uppercase tracking-widest -mt-0.5">Scribd Companion</p>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        {/* Connection Status Badge */}
        <div
          id="conn-status-badge"
          className={`flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold font-mono border transition-all duration-300 ${
            isOnline
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              <span>Online</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
              <span>Offline</span>
            </>
          )}
        </div>

        {user && (
          <div className="flex items-center space-x-3">
            {/* Sync Progress Indicator */}
            {isOnline && (
              <button
                id="sync-btn"
                onClick={onSync}
                disabled={isSyncing}
                title="Sync library and reading progress"
                className="p-2 text-slate-500 hover:text-teal-600 hover:bg-slate-50 rounded-xl transition-all duration-200 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4.5 h-4.5 ${isSyncing ? 'animate-spin text-teal-600' : ''}`} />
              </button>
            )}

            {/* Import Button */}
            {isOnline && (
              <button
                id="open-import-btn"
                onClick={onOpenImport}
                className="flex items-center space-x-1.5 bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-xl text-sm font-semibold tracking-wide transition-all duration-200 shadow-sm shadow-teal-600/10 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Import Book</span>
              </button>
            )}

            {/* User Profile */}
            <div className="flex items-center space-x-2.5 pl-2.5 border-l border-slate-200">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border border-slate-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-600">
                  {user.email.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="hidden md:block text-left">
                <p className="text-xs font-semibold text-slate-800 max-w-[120px] truncate">
                  {user.displayName || user.email.split('@')[0]}
                </p>
                <p className="text-[10px] text-slate-500 max-w-[120px] truncate">{user.email}</p>
              </div>
            </div>

            {/* Logout Button */}
            <button
              id="logout-btn"
              onClick={onLogout}
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all duration-200 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

