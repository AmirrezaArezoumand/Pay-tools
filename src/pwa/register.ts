import { Workbox } from 'workbox-window';

/**
 * Service-worker registration with a *prompted* update flow.
 * A new version is never activated or reloaded behind the user's back: the page keeps running the version it
 * loaded (so an open form is safe) until the user clicks «به‌روزرسانی».
 */
export interface WbLike {
  addEventListener(type: 'waiting' | 'controlling', cb: () => void): void;
  register(): Promise<unknown>;
  messageSkipWaiting(): void;
}

export function createUpdateController(create: () => WbLike, reload: () => void) {
  let wb: WbLike | undefined;
  let needRefresh = false;
  let applying = false;
  const listeners = new Set<() => void>();
  const set = (v: boolean) => {
    if (needRefresh === v) return;
    needRefresh = v;
    listeners.forEach((l) => l());
  };

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    getSnapshot: () => needRefresh,
    async start(): Promise<void> {
      if (wb) return;
      try {
        wb = create();
        wb.addEventListener('waiting', () => set(true));
        // Other tabs also see 'controlling'; only the tab where the user clicked update reloads.
        wb.addEventListener('controlling', () => {
          if (applying) reload();
        });
        await wb.register();
      } catch {
        // No service worker (unsupported, blocked, insecure context): the app works online as before.
      }
    },
    apply() {
      applying = true;
      wb?.messageSkipWaiting();
    },
    dismiss() {
      set(false);
    },
  };
}

export type UpdateController = ReturnType<typeof createUpdateController>;

/** The app-wide controller (production only; dev has no service worker). */
export const updateController = createUpdateController(
  () => new Workbox(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }),
  () => window.location.reload(),
);

export function startServiceWorker() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) void updateController.start();
}
