import { useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { updateController, type UpdateController } from './register';

/** Banner shown when a new version is waiting. The page reloads only after the user clicks update. */
export function UpdatePrompt({ controller = updateController }: { controller?: UpdateController }) {
  const needRefresh = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-lg flex-wrap items-center gap-3 rounded-2xl bg-sidebar px-4 py-3 text-sm text-white shadow-xl"
    >
      <RefreshCw aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">نسخهٔ جدید برنامه آماده است. با به‌روزرسانی، صفحه دوباره بارگذاری می‌شود؛ اطلاعات شما حفظ می‌ماند.</span>
      <button type="button" onClick={() => controller.apply()} className="rounded-lg bg-primary px-3 py-1.5 font-medium">
        به‌روزرسانی
      </button>
      <button type="button" onClick={() => controller.dismiss()} className="rounded-lg px-3 py-1.5 hover:bg-sidebar-hover">
        بعداً
      </button>
    </div>
  );
}
