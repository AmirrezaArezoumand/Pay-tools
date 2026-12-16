import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getStorageStatus, requestPersistence, type StorageStatus as Status } from '@/data/persistence';
import { Section } from '@/features/settings/SettingsPage';
import { formatBytes } from './format';

export function StorageStatus() {
  const [status, setStatus] = useState<Status>();
  const [denied, setDenied] = useState(false);
  useEffect(() => { void getStorageStatus().then(setStatus); }, []);

  const ask = async () => {
    setDenied((await requestPersistence()) !== 'granted');
    setStatus(await getStorageStatus());
  };

  return (
    <Section title="وضعیت ذخیره‌سازی">
      <ul className="space-y-1 text-sm">
        <li>
          ذخیرهٔ پایدار:{' '}
          {status?.persisted === true ? 'فعال' : status?.persisted === false ? 'غیرفعال (مرورگر در کمبود فضا می‌تواند داده را پاک کند)' : 'نامشخص'}
        </li>
        {status?.usage != null && status.quota != null && <li>فضای مصرفی: {formatBytes(status.usage)} از {formatBytes(status.quota)}</li>}
      </ul>
      {status?.persisted === false && <Button className="mt-3" variant="outline" size="sm" onClick={() => void ask()}>درخواست ذخیرهٔ پایدار</Button>}
      {denied && <p role="status" className="mt-2 text-xs text-muted">مرورگر درخواست را نپذیرفت.</p>}
      <p className="mt-3 text-xs leading-6 text-muted">
        داده‌های شما فقط در همین مرورگر ذخیره می‌شود و رمزنگاری نشده است. حتی با ذخیرهٔ پایدار، پاک کردن داده‌های سایت، پر شدن دیسک یا حالت خصوصی می‌تواند آن را از بین ببرد؛ فقط فایل پشتیبان بیرونی محافظت واقعی است.
      </p>
    </Section>
  );
}
