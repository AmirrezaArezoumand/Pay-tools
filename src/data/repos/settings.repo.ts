import { settingsSchema } from '@/domain/schemas';
import type { Settings } from '@/domain/types';
import type { PayToolsDB } from '../db';
import { withDataErrors } from '../errors';
import { DEFAULT_SETTINGS } from '../seed';

export function getSettings(db: PayToolsDB): Promise<Settings> {
  return withDataErrors(async () => {
    const rows = await db.settings.toArray();
    return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) } as Settings;
  });
}

export function setSetting<K extends keyof Settings>(db: PayToolsDB, key: K, value: Settings[K]): Promise<void> {
  return withDataErrors(async () => {
    const parsed = settingsSchema.parse({ [key]: value });
    await db.settings.put({ key, value: parsed[key] as Settings[K] });
  });
}
