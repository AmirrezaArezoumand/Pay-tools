import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import type { createTestDb } from '@/data/test-utils';
import { SettingsPage } from './SettingsPage';

export type Db = ReturnType<typeof createTestDb>;
export function mount(db: Db) {
  return render(<MemoryRouter><DbProvider db={db}><ToastProvider><SettingsPage /></ToastProvider></DbProvider></MemoryRouter>);
}
