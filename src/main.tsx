import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { DbGuard } from './app/DbGuard';
import { router } from './app/router';
import { ToastProvider } from './components/ui/toast';
import { DbProvider } from './data/hooks/db-context';
import { applyTheme, useUiStore } from './stores/ui.store';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { startServiceWorker } from './pwa/register';
import './styles/globals.css';

// Apply persisted theme before first paint to avoid a light→dark flash.
applyTheme(useUiStore.getState().theme);
startServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DbProvider>
      <ToastProvider>
        <DbGuard>
          <RouterProvider router={router} />
          <UpdatePrompt />
        </DbGuard>
      </ToastProvider>
    </DbProvider>
  </StrictMode>,
);
