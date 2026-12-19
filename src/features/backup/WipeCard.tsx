import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { wipeAllData } from '@/data/backup/restore';
import { toDataError } from '@/data/errors';
import { useDb } from '@/data/hooks/db-context';
import { Section } from '@/features/settings/SettingsPage';
import { AutoWriteWarning } from './AutoWriteCard';

const WORD = 'حذف';

export function WipeCard() {
  const db = useDb();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const close = () => { if (!busy) { setOpen(false); setText(''); setError(undefined); } };
  const run = async () => {
    if (busy || text.trim() !== WORD) return;
    setBusy(true);
    setError(undefined);
    try {
      await wipeAllData(db, new Date());
      setOpen(false);
      setText('');
      toast.show('همهٔ داده‌ها حذف شد. نسخهٔ ایمنی پیش از حذف در همین مرورگر مانده است.');
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="حذف همهٔ داده‌ها" hint="برنامه را به حالت اولیه برمی‌گرداند (دسته‌ها و ارزهای پیش‌فرض). قبل از حذف، یک نسخهٔ ایمنی ساخته می‌شود.">
      <Button className="bg-expense-solid hover:bg-expense-solid/90" onClick={() => setOpen(true)}>حذف همهٔ داده‌ها…</Button>
      <Dialog open={open} onClose={close} title="حذف همهٔ داده‌ها">
        <p className="text-sm leading-7">همهٔ تراکنش‌ها، سقف‌ها و تنظیمات پاک می‌شود. اگر فایل پشتیبان ندارید، فقط نسخهٔ ایمنی همین مرورگر می‌ماند.</p>
        <AutoWriteWarning />
        <form className="mt-4 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void run(); }}>
          <Field label={`برای تأیید، عبارت «${WORD}» را بنویسید`}>
            {(p) => <Input {...p} value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} />}
          </Field>
          {error && <p role="alert" className="text-sm text-expense">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={close}>انصراف</Button>
            <Button type="submit" className="bg-expense-solid hover:bg-expense-solid/90" disabled={busy || text.trim() !== WORD}>حذف همه</Button>
          </div>
        </form>
      </Dialog>
    </Section>
  );
}
