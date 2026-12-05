import { createBrowserRouter } from 'react-router';
import { AppLayout } from './AppLayout';
import { NAV_ITEMS } from './nav';
import { PlaceholderPage } from './PlaceholderPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { HistoryPage } from '@/features/transactions/HistoryPage';

// Each placeholder is replaced by its feature page in the phase that builds it.
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      ...NAV_ITEMS.map(({ path, label }) => ({
        path,
        element: path === '/' ? <DashboardPage /> : path === '/transactions' ? <HistoryPage /> : <PlaceholderPage title={label} />,
      })),
      { path: '*', element: <PlaceholderPage title="صفحه پیدا نشد" /> },
    ],
  },
]);
