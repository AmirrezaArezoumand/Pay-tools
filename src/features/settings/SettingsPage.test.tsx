import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { getSettings } from '@/data/repos/settings.repo';
import { createTestDb } from '@/data/test-utils';
import { useUiStore } from '@/stores/ui.store';
import { SettingsPage } from './SettingsPage';

export type Db = ReturnType<typeof createTestDb>;
export function mount(db: Db) {
  return render(<MemoryRouter><DbProvider db={db}><ToastProvider><SettingsPage /></ToastProvider></DbProvider></MemoryRouter>);
}

describe('SettingsPage — appearance, calendar and unit', () => {
  beforeEach(() => useUiStore.setState({ theme: 'system' }));

  it('saves the calendar and the display unit at once', async () => {
    const db = createTestDb();
    mount(db);
    const cal = await screen.findByRole('radiogroup', { name: 'تقویم' });
    expect(within(cal).getByRole('radio', { name: 'شمسی' })).toBeChecked();
    fireEvent.click(within(cal).getByRole('radio', { name: 'میلادی' }));
    await waitFor(async () => expect((await getSettings(db)).calendar).toBe('gregorian'));
    const unit = screen.getByRole('radiogroup', { name: 'واحد نمایش مبلغ' });
    expect(within(unit).getByRole('radio', { name: 'تومان' })).toBeChecked();
    fireEvent.click(within(unit).getByRole('radio', { name: 'ریال' }));
    await waitFor(async () => expect((await getSettings(db)).displayUnit).toBe('rial'));
    expect(within(unit).getByRole('radio', { name: 'ریال' })).toBeChecked();
  });

  it('explains that the period of an open report is read in the new calendar', async () => {
    mount(createTestDb());
    expect(await screen.findByText(/ماه و سالِ گزارش بر اساس تقویم جدید خوانده می‌شود/)).toBeInTheDocument();
  });

  it('theme is a three-way choice stored in the UI store, not the database', async () => {
    const db = createTestDb();
    mount(db);
    const theme = await screen.findByRole('radiogroup', { name: 'ظاهر برنامه' });
    expect(within(theme).getByRole('radio', { name: 'مطابق سیستم' })).toBeChecked();
    fireEvent.click(within(theme).getByRole('radio', { name: 'تاریک' }));
    expect(useUiStore.getState().theme).toBe('dark');
    expect(within(theme).getByRole('radio', { name: 'تاریک' })).toBeChecked();
    fireEvent.click(within(theme).getByRole('radio', { name: 'روشن' }));
    expect(useUiStore.getState().theme).toBe('light');
    expect((await getSettings(db)).theme).toBe('system'); // untouched
  });

  it('shows a loading state before the settings arrive and sets the page title', async () => {
    mount(createTestDb());
    expect(screen.getByText('در حال بارگذاری…')).toBeInTheDocument();
    await screen.findByRole('heading', { name: 'تنظیمات' });
    expect(document.title).toBe('تنظیمات — حسابداری شخصی');
  });
});
