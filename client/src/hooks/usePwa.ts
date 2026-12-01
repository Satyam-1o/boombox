import { useCallback, useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** Register the app-shell service worker in production builds. */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* Registration failures are non-fatal; the app still works online. */
    });
  });
}

/**
 * The install prompt is captured once per page and shared across components, so
 * the button stays available when moving from the entry screen into a room.
 */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches;
const subscribers = new Set<() => void>();

function emit(): void {
  for (const notify of subscribers) notify();
}

function subscribe(notify: () => void): () => void {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    emit();
  });
}

/**
 * Exposes the browser install prompt. `canInstall` is false on browsers that do
 * not support programmatic install (e.g. iOS Safari), where users install from
 * the share menu instead.
 */
export function useInstallPrompt() {
  const prompt = useSyncExternalStore(
    subscribe,
    () => deferredPrompt,
    () => null,
  );
  const isInstalled = useSyncExternalStore(
    subscribe,
    () => installed,
    () => false,
  );

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => undefined);
    deferredPrompt = null;
    emit();
  }, []);

  return { canInstall: Boolean(prompt) && !isInstalled, promptInstall };
}
