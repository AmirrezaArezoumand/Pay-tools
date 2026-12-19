import { NavLink } from 'react-router';
import { Heart, Wallet } from 'lucide-react';
import { NAV_ITEMS } from '@/app/nav';
import { cn } from '@/lib/cn';
import { APP_VERSION } from '@/lib/app-version';
import { faDigits } from '@/domain/periods';
import { ThemeToggle } from './ThemeToggle';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-sidebar px-4 py-6 text-sidebar-fg">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg [&_svg]:size-7">
          <Wallet />
        </span>
        <p className="text-lg font-bold text-white">حسابداری شخصی</p>
        <p className="text-xs text-sidebar-muted">مدیریت هوشمند مالی شما</p>
      </div>

      <nav aria-label="منوی اصلی" className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors [&_svg]:size-5',
                isActive ? 'bg-primary font-medium text-white shadow-md' : 'hover:bg-sidebar-hover',
              )
            }
          >
            <Icon aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6">
        <ThemeToggle />
      </div>

      <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-sm text-sidebar-muted">
        <p>نسخه {faDigits(APP_VERSION).replaceAll('.', '٫')}</p>
        <p className="mt-1 flex items-center justify-center gap-1">
          برای شما <Heart aria-hidden className="size-4 fill-expense text-expense" />
        </p>
      </div>
    </div>
  );
}
