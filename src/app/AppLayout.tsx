import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { X } from 'lucide-react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { AutoWriteProvider } from '@/features/backup/AutoWriteProvider';
import { AppShortcuts, TransactionDialog } from '@/features/transactions/TransactionDialog';
import { useFocusTrap } from '@/lib/focus-trap';
import { applyTheme, useIsDark } from '@/stores/ui.store';

export function AppLayout() {
  const dark = useIsDark();
  // The drawer is remembered together with the page it was opened on, so navigating closes it without an effect.
  const location = useLocation();
  const [menu, setMenu] = useState({ open: false, path: location.pathname });
  const menuOpen = menu.open && menu.path === location.pathname;
  const setMenuOpen = (open: boolean) => setMenu({ open, path: location.pathname });
  const drawer = useRef<HTMLDivElement>(null);
  useFocusTrap(drawer, menuOpen);

  useEffect(() => applyTheme(dark ? 'dark' : 'light'), [dark]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu({ open: false, path: location.pathname });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, location.pathname]);

  return (
    <AutoWriteProvider>
    <a
      href="#main"
      onClick={(e) => {
        e.preventDefault(); // a hash link would fight the router's URL; just move focus
        document.getElementById('main')?.focus();
      }}
      className="fixed start-2 top-2 z-[60] -translate-y-20 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg shadow-lg focus:translate-y-0"
    >
      پرش به محتوا
    </a>
    <div className="flex min-h-dvh">
      {/* Desktop sidebar (start side = right in RTL) */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="منو">
          <button
            type="button"
            aria-label="بستن منو"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMenuOpen(false)}
          />
          <div ref={drawer} className="absolute inset-y-0 start-0 w-72 shadow-xl">
            <button
              type="button"
              aria-label="بستن منو"
              className="absolute end-2 top-2 z-10 rounded-lg p-2 text-sidebar-fg hover:bg-sidebar-hover"
              onClick={() => setMenuOpen(false)}
            >
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <AppShortcuts />
      <TransactionDialog />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMenuOpen(true)} />
        <main id="main" tabIndex={-1} className="flex-1 p-3 outline-none lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
    </AutoWriteProvider>
  );
}
