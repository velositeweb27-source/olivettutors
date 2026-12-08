import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#132945] transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-[#C89B3C]/50 bg-[#C89B3C]/10 px-3 py-1.5 text-xs font-semibold text-[#0B192C] hover:bg-[#C89B3C]/20 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4 text-[#9A7422]" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          variant === 'card'
            ? 'w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B192C] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Smartphone className="w-4 h-4 text-[#0B192C]" />
        <span className="hidden sm:inline">{isIOS ? 'Install on iOS' : 'Install App'}</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0B192C]">Install Olivet Tutors on Mobile</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> icon in your Safari browser toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> in the top-right corner to launch as a standalone app.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
                <li>Open Chrome&apos;s menu (<strong className="font-mono">⋮</strong>) in the top-right corner.</li>
                <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                <li>Confirm to install Olivet Tutors directly onto your Android home screen.</li>
              </ol>
            )}
            <p className="mt-4 text-xs text-slate-500">
              Note: Live Google Sheets syncing and fee mutations require an active internet connection.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-lg bg-[#0B192C] text-white text-sm font-semibold hover:bg-[#132945] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 no-print">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>You are offline. Google Sheets synchronization requires an active internet connection.</span>
    </div>
  );
};
