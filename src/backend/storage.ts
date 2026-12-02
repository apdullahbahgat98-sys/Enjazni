// Storage adapter interface. The service layer only talks to this interface,
// so a remote adapter can replace IndexedDB later without touching business logic.
// Default on Vercel: IndexedDB in the browser, in-memory fallback for SSR.

export interface StorageAdapter {
  get<T>(store: string, key: string): Promise<T | undefined>;
  put<T extends { id: string }>(store: string, value: T): Promise<void>;
  del(store: string, key: string): Promise<void>;
  list<T>(store: string): Promise<T[]>;
}

export const STORES = [
  "users",
  "requests",
  "chat",
  "ledger",
  "ratings",
  "reports",
  "blocks",
  "otp",
  "session",
  "settings",
] as const;

export class MemoryAdapter implements StorageAdapter {
  private data = new Map<string, Map<string, { id: string }>>();

  private map(store: string): Map<string, { id: string }> {
    let m = this.data.get(store);
    if (!m) {
      m = new Map();
      this.data.set(store, m);
    }
    return m;
  }

  async get<T>(store: string, key: string): Promise<T | undefined> {
    return this.map(store).get(key) as T | undefined;
  }

  async put<T extends { id: string }>(store: string, value: T): Promise<void> {
    this.map(store).set(value.id, { ...value });
  }

  async del(store: string, key: string): Promise<void> {
    this.map(store).delete(key);
  }

  async list<T>(store: string): Promise<T[]> {
    return [...this.map(store).values()] as T[];
  }
}

const DB_NAME = "enjazni";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES) {
        if (!req.result.objectStoreNames.contains(s)) {
          req.result.createObjectStore(s, { keyPath: "id" });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(db: IDBDatabase, store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class IndexedDBAdapter implements StorageAdapter {
  private db: Promise<IDBDatabase> | null = null;
  private conn(): Promise<IDBDatabase> {
    if (!this.db) this.db = openDb();
    return this.db;
  }

  async get<T>(store: string, key: string): Promise<T | undefined> {
    const db = await this.conn();
    return tx(db, store, "readonly", (s) => s.get(key));
  }

  async put<T extends { id: string }>(store: string, value: T): Promise<void> {
    const db = await this.conn();
    await tx(db, store, "readwrite", (s) => s.put({ ...value }));
  }

  async del(store: string, key: string): Promise<void> {
    const db = await this.conn();
    await tx(db, store, "readwrite", (s) => s.delete(key));
  }

  async list<T>(store: string): Promise<T[]> {
    const db = await this.conn();
    return tx(db, store, "readonly", (s) => s.getAll());
  }
}

export function isIndexedDBAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined";
  } catch {
    return false;
  }
}

/** Browser default: IndexedDB when available, memory otherwise (SSR / private mode). */
export function createDefaultAdapter(): StorageAdapter {
  return isIndexedDBAvailable() ? new IndexedDBAdapter() : new MemoryAdapter();
}
