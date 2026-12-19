import { createBrowserRouter } from 'react-router';
import { routerBasename } from '@/pwa/manifest';
import { AppLayout } from './AppLayout';
import { NAV_ITEMS } from './nav';
import { BackupPage } from '@/features/backup/BackupPage';
import { PlaceholderPage } from './PlaceholderPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { RangeReportPage } from '@/features/reports/RangeReportPage';
import { YearlyReportPage } from '@/features/reports/YearlyReportPage';
import { MonthlyReportPage } from '@/features/reports/MonthlyReportPage';
import { BudgetPage } from '@/features/budget/BudgetPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { HistoryPage } from '@/features/transactions/HistoryPage';

// Each placeholder is replaced by its feature page in the phase that builds it.
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      ...NAV_ITEMS.map(({ path, label }) => ({
        path,
        element: path === '/' ? <DashboardPage /> : path === '/transactions' ? <HistoryPage /> : path === '/reports/monthly' ? <MonthlyReportPage /> : path === '/reports/yearly' ? <YearlyReportPage /> : path === '/reports/range' ? <RangeReportPage /> : path === '/settings' ? <SettingsPage /> : path === '/budget' ? <BudgetPage /> : path === '/backup' ? <BackupPage /> : <PlaceholderPage title={label} />,
      })),
      { path: '*', element: <PlaceholderPage title="صفحه پیدا نشد" /> },
    ],
  },
], { basename: routerBasename(import.meta.env.BASE_URL) });
