import Dexie, { type Table } from 'dexie';
import type { BusinessSnapshot } from '../types/business';

export interface StoredBusinessRecord {
  id: string;
  updatedAt: string;
  snapshot: BusinessSnapshot;
}

class KuralMozhiDatabase extends Dexie {
  businesses!: Table<StoredBusinessRecord, string>;

  constructor() {
    super('kuralmozhi_v2_db');
    this.version(1).stores({
      businesses: 'id, updatedAt',
    });
  }
}

export const kuralDb = new KuralMozhiDatabase();
