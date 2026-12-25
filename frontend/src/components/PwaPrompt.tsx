import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, WifiOff, X, Share } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'highphaus_pwa_install_dismissed_at';
const DISMISS_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const isStandaloneMode = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
};

const isIosSafari = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isWebKit && !isOtherIosBrowser;
};

const wasRecentlyDismissed = (): boolean => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_DAYS_MS;
  } catch {
    return false;
  }
};

export const PwaPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (isStandaloneMode() || wasRecentlyDismissed()) return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowInstallBanner(true);
    };

    const handleAppInstalled = () => {
      setShowInstallBanner(false);
      setShowIosHint(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Show subtle iOS Add-to-Home-Screen hint on Safari mobile when not installed
    if (isIosSafari() && !isStandaloneMode() && !wasRecentlyDismissed()) {
      const t = window.setTimeout(() => setShowIosHint(true), 2500);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
        window.removeEventListener('appinstalled', handleAppInstalled);
      };
    }

    // Listen for service worker updates dispatched from main.tsx
    const handleSwUpdate = (e: Event) => {
      const detail = (e as CustomEvent<ServiceWorker>).detail;
      if (detail) setUpdateWaiting(detail);
    };
    window.addEventListener('highphaus-sw-update', handleSwUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('highphaus-sw-update', handleSwUpdate);
    };
  }, []);

  const dismissInstall = () => {
    setShowInstallBanner(false);
    setShowIosHint(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage error
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowInstallBanner(false);
      setDeferredPrompt(null);
    } else {
      dismissInstall();
    }
  };

  const handleApplyUpdate = () => {
    if (!updateWaiting) return;
    updateWaiting.postMessage({ type: 'SKIP_WAITING' });
    setUpdateWaiting(null);
    window.location.reload();
  };

  return (
    <>
      {/* Offline Indicator */}
      {isOffline && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: '0.75rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9998,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 0.9rem',
            borderRadius: '999px',
            background: '#18181b',
            color: '#fbbf24',
            border: '1px solid rgba(245, 158, 11, 0.45)',
            boxShadow: 'var(--shadow-md)',
            fontSize: '0.78rem',
            fontWeight: 700,
          }}
        >
          <WifiOff size={14} />
          <span>You are offline — cached view active</span>
        </div>
      )}

      {/* Update Available Banner */}
      {updateWaiting && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '4.5rem',
            right: '1rem',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.65rem 0.9rem',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-card)',
            border: '1px solid var(--primary-color)',
            boxShadow: 'var(--shadow-lg)',
            maxWidth: '340px',
          }}
        >
          <RefreshCw size={16} color="var(--primary-color)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', flex: 1 }}>
            <strong>Update available</strong>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Reload to get the latest version.
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleApplyUpdate}>
            Reload
          </button>
        </div>
      )}

      {/* Install App Prompt (Chrome / Edge / Android) */}
      {showInstallBanner && !updateWaiting && (
        <div
          style={{
            position: 'fixed',
            bottom: '4.5rem',
            right: '1rem',
            zIndex: 9997,
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.7rem 0.85rem',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-lg)',
            maxWidth: '340px',
          }}
        >
          <img
            src="/pwa-192x192.png"
            alt="Highphaus"
            style={{ width: '36px', height: '36px', borderRadius: '8px', flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Install Highphaus App
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Fast access on your home screen or desktop
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleInstallClick}>
            <Download size={13} />
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={dismissInstall}
            className="btn-icon"
            style={{ width: '26px', height: '26px', flexShrink: 0 }}
            aria-label="Dismiss install prompt"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Hint */}
      {showIosHint && !showInstallBanner && !updateWaiting && (
        <div
          style={{
            position: 'fixed',
            bottom: '4.5rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9997,
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            boxShadow: 'var(--shadow-lg)',
            width: 'calc(100% - 2rem)',
            maxWidth: '360px',
          }}
        >
          <Share size={16} color="var(--primary-color)" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, fontSize: '0.75rem', color: 'var(--text-primary)' }}>
            Install app: tap <strong>Share</strong> then <strong>Add to Home Screen</strong>.
          </div>
          <button
            type="button"
            onClick={dismissInstall}
            className="btn-icon"
            style={{ width: '24px', height: '24px', flexShrink: 0 }}
            aria-label="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </>
  );
};
