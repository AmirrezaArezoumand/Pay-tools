import 'fake-indexeddb/auto';
import { createDb, type PayToolsDB } from './db';

let counter = 0;
/** A fresh, uniquely named database per call (fake-indexeddb). */
export function createTestDb(): PayToolsDB {
  counter += 1;
  return createDb(`paytools-test-${Date.now()}-${counter}`);
}
