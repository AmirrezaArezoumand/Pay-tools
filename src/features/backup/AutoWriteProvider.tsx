import { liveQuery } from 'dexie';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { browserAutoWriteEnv, createAutoWriter, type AutoWriteState, type AutoWriter } from '@/data/backup/autowrite';
import { contentChecksum, ensureDailySnapshot } from '@/data/backup/restore';
import { readBackupData } from '@/data/backup/serialize';
import { useDb } from '@/data/hooks/db-context';

const Ctx = createContext<AutoWriter | null>(null);

/**
 * Lives for the whole session: takes the daily safety snapshot once the app opens, and rewrites the chosen
 * backup file (if any) a few seconds after the data changes.
 */
export function AutoWriteProvider({ children, writer: injected }: { children: ReactNode; writer?: AutoWriter }) {
  const db = useDb();
  const writer = useMemo(() => injected ?? createAutoWriter(db, browserAutoWriteEnv()), [db, injected]);

  useEffect(() => {
    void writer.init();
    void ensureDailySnapshot(db, new Date());
    let first = true;
    let last = '';
    const sub = liveQuery(async () => contentChecksum(await readBackupData(db))).subscribe({
      next: (sum) => {
        if (first) { first = false; last = sum; return; } // the state we started from is not a change
        if (sum !== last) { last = sum; writer.notifyChange(); }
      },
      error: () => {},
    });
    return () => sub.unsubscribe();
  }, [db, writer]);

  return <Ctx.Provider value={writer}>{children}</Ctx.Provider>;
}

const NONE: AutoWriteState = { status: 'unsupported' };
export function useAutoWrite(): { state: AutoWriteState; writer: AutoWriter | null } {
  const writer = useContext(Ctx);
  const state = useSyncExternalStore(
    (l) => (writer ? writer.subscribe(l) : () => {}),
    () => (writer ? writer.getState() : NONE),
  );
  return { state, writer };
}
