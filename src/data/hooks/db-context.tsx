import { createContext, useContext, type ReactNode } from 'react';
import { db as appDb, type PayToolsDB } from '../db';

const DbContext = createContext<PayToolsDB | null>(null);

/** Injects the database: the app uses the real one, tests pass a fake-indexeddb instance. */
export function DbProvider({ db = appDb, children }: { db?: PayToolsDB; children: ReactNode }) {
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): PayToolsDB {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb must be used inside <DbProvider>');
  return db;
}
