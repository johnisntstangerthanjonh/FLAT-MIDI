import { useCallback, useEffect, useState } from 'react';
import {
  detectPwaPlatform,
  isPreviewEnvironment,
  type PwaPlatform,
} from '../utils/pwaStatus';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface UsePWAInstallResult {
  isInstallable: boolean;
  isInstalled: boolean;
  isPreview: boolean;
  platform: PwaPlatform;
  swReady: boolean;
  offlineReadyNotice: boolean;
  dismissOfflineReadyNotice: () => void;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): UsePWAInstallResult {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatform>('desktop');
  const [swReady, setSwReady] = useState(false);
  const [offlineReadyNotice, setOfflineReadyNotice] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);
    let embedded = false;
    try {
      embedded = window.self !== window.top;
    } catch {
      embedded = true;
    }
    setIsPreview(isPreviewEnvironment(window.location.hostname || '', embedded));
    setPlatform(detectPwaPlatform(window.navigator.userAgent || ''));

    // Reflect existing active service worker if already controlling or registered
    if ('serviceWorker' in navigator) {
      if (navigator.serviceWorker.controller) {
        setSwReady(true);
      }
      void navigator.serviceWorker.ready
        .then(() => {
          setSwReady(true);
        })
        .catch(() => {
          // Ignore if SW registration is unavailable in sandboxed context
        });
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOfflineReady = () => {
      setSwReady(true);
      setOfflineReadyNotice(true);
    };

    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa-offline-ready', handleOfflineReady);
    mql.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-offline-ready', handleOfflineReady);
      mql.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const dismissOfflineReadyNotice = useCallback(() => {
    setOfflineReadyNotice(false);
  }, []);

  return {
    isInstallable: deferredPrompt !== null,
    isInstalled,
    isPreview,
    platform,
    swReady,
    offlineReadyNotice,
    dismissOfflineReadyNotice,
    install,
  };
}
