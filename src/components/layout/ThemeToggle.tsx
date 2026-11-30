import { Moon } from 'lucide-react';
import { resolveDark, useUiStore } from '@/stores/ui.store';
import { cn } from '@/lib/cn';

export function ThemeToggle() {
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const dark = resolveDark(theme);

  return (
    <button
      type="button"
      aria-pressed={dark}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-sidebar-fg hover:bg-sidebar-hover"
    >
      <span>حالت تاریک</span>
      <span
        aria-hidden
        className={cn(
          'flex size-9 items-center justify-center rounded-full transition-colors',
          dark ? 'bg-primary text-white' : 'bg-white/10 text-sidebar-fg',
        )}
      >
        <Moon />
      </span>
    </button>
  );
}
