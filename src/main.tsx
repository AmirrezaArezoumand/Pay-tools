import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './app/router';
import { applyTheme, useUiStore } from './stores/ui.store';
import './styles/globals.css';

// Apply persisted theme before first paint to avoid a light→dark flash.
applyTheme(useUiStore.getState().theme);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
