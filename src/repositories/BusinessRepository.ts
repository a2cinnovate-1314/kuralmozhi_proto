import { getApiBaseUrl, resolveApiUrl } from '../config/api';
import { kuralDb } from '../db/kuralDb';
import { createAllDemoSnapshots, createFreshDemoSnapshotById } from '../data/demoSeed';
import type { BusinessSnapshot } from '../types/business';

export interface IBusinessRepository {
  readonly mode: 'demo' | 'api';
  listBusinesses(): Promise<BusinessSnapshot[]>;
  getBusiness(businessId: string): Promise<BusinessSnapshot | null>;
  saveBusiness(snapshot: BusinessSnapshot): Promise<void>;
  createBusiness(snapshot: BusinessSnapshot): Promise<void>;
  resetDemoBusiness(businessId: string): Promise<BusinessSnapshot>;
  resetAllDemoData(): Promise<BusinessSnapshot[]>;
  exportBackup(): Promise<string>;
  importBackup(jsonText: string): Promise<BusinessSnapshot[]>;
}

/**
 * Local offline fallback DemoRepository powered by IndexedDB (Dexie.js).
 */
export class DemoRepository implements IBusinessRepository {
  readonly mode = 'demo' as const;

  async ensureSeeded(): Promise<BusinessSnapshot[]> {
    const existing = await kuralDb.businesses.toArray();
    if (existing.length > 0) {
      return existing.map((r) => r.snapshot);
    }
    const seeds = createAllDemoSnapshots();
    await kuralDb.businesses.bulkPut(
      seeds.map((snapshot) => ({
        id: snapshot.profile.id,
        updatedAt: new Date().toISOString(),
        snapshot,
      })),
    );
    return seeds;
  }

  async listBusinesses(): Promise<BusinessSnapshot[]> {
    return this.ensureSeeded();
  }

  async getBusiness(businessId: string): Promise<BusinessSnapshot | null> {
    await this.ensureSeeded();
    const rec = await kuralDb.businesses.get(businessId);
    return rec?.snapshot ?? null;
  }

  async saveBusiness(snapshot: BusinessSnapshot): Promise<void> {
    await kuralDb.businesses.put({
      id: snapshot.profile.id,
      updatedAt: new Date().toISOString(),
      snapshot,
    });
  }

  async createBusiness(snapshot: BusinessSnapshot): Promise<void> {
    await this.saveBusiness(snapshot);
  }

  async resetDemoBusiness(businessId: string): Promise<BusinessSnapshot> {
    const fresh = createFreshDemoSnapshotById(businessId);
    await this.saveBusiness(fresh);
    return fresh;
  }

  async resetAllDemoData(): Promise<BusinessSnapshot[]> {
    await kuralDb.businesses.clear();
    return this.ensureSeeded();
  }

  async exportBackup(): Promise<string> {
    const all = await this.listBusinesses();
    return JSON.stringify(
      {
        version: 'kuralmozhi-v2-backup-1',
        exportedAt: new Date().toISOString(),
        businesses: all,
      },
      null,
      2,
    );
  }

  async importBackup(jsonText: string): Promise<BusinessSnapshot[]> {
    const parsed = JSON.parse(jsonText) as { businesses?: BusinessSnapshot[] };
    if (!parsed.businesses || !Array.isArray(parsed.businesses) || parsed.businesses.length === 0) {
      throw new Error('Invalid KuralMozhi backup JSON file.');
    }
    await kuralDb.businesses.clear();
    await kuralDb.businesses.bulkPut(
      parsed.businesses.map((snapshot) => ({
        id: snapshot.profile.id,
        updatedAt: new Date().toISOString(),
        snapshot,
      })),
    );
    return parsed.businesses;
  }
}

/**
 * Authoritative FastAPI + SQLite/PostgreSQL REST API Repository.
 */
export class ApiRepository implements IBusinessRepository {
  readonly mode = 'api' as const;
  private readonly baseUrl: string;
  private readonly getToken: () => string | null;

  constructor(baseUrl = '', getToken: () => string | null = () => null) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.getToken = getToken;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = this.getToken();
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as T;
  }

  async listBusinesses(): Promise<BusinessSnapshot[]> {
    return this.request<BusinessSnapshot[]>('/api/v1/businesses');
  }

  async getBusiness(businessId: string): Promise<BusinessSnapshot | null> {
    return this.request<BusinessSnapshot | null>(`/api/v1/businesses/${businessId}`);
  }

  async saveBusiness(snapshot: BusinessSnapshot): Promise<void> {
    await this.request(`/api/v1/businesses/${snapshot.profile.id}`, {
      method: 'PUT',
      body: JSON.stringify(snapshot),
    });
  }

  async createBusiness(snapshot: BusinessSnapshot): Promise<void> {
    await this.request('/api/v1/businesses', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    });
  }

  async resetDemoBusiness(businessId: string): Promise<BusinessSnapshot> {
    return this.request<BusinessSnapshot>(`/api/v1/businesses/${businessId}/reset-demo`, {
      method: 'POST',
    });
  }

  async resetAllDemoData(): Promise<BusinessSnapshot[]> {
    const all = await this.listBusinesses();
    const fresh: BusinessSnapshot[] = [];
    for (const b of all) {
      fresh.push(await this.resetDemoBusiness(b.profile.id));
    }
    return fresh;
  }

  async exportBackup(): Promise<string> {
    const data = await this.request<unknown>('/api/v1/backup/export');
    return JSON.stringify(data, null, 2);
  }

  async importBackup(jsonText: string): Promise<BusinessSnapshot[]> {
    const parsed = JSON.parse(jsonText) as { businesses?: BusinessSnapshot[] };
    await this.request('/api/v1/backup/restore', {
      method: 'POST',
      body: JSON.stringify(parsed),
    });
    return this.listBusinesses();
  }
}

export const demoRepository = new DemoRepository();
export const apiRepository = new ApiRepository(getApiBaseUrl());

export async function resolveAuthoritativeRepository(): Promise<{
  repository: IBusinessRepository;
  backendOnline: boolean;
}> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(resolveApiUrl('/api/v1/health'), { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      return { repository: apiRepository, backendOnline: true };
    }
  } catch {
    // Offline fallback
  }
  return { repository: demoRepository, backendOnline: false };
}
