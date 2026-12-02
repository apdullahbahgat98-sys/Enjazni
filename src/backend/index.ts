// Backend singleton + React hook. The service is created once per page load;
// on the server (SSR) it uses the memory adapter, in the browser IndexedDB.
import { useEffect, useSyncExternalStore } from "react";
import { createDefaultAdapter, MemoryAdapter, type StorageAdapter } from "./storage";
import { EnjazniService } from "./service";

let singleton: EnjazniService | null = null;
let initPromise: Promise<EnjazniService> | null = null;

export function getService(adapter?: StorageAdapter): EnjazniService {
  if (!singleton) {
    singleton = new EnjazniService(adapter ?? createDefaultAdapter());
  }
  return singleton;
}

/** Test helper: build a fresh service on a memory adapter. */
export function createTestService(now?: () => number): EnjazniService {
  return new EnjazniService(new MemoryAdapter(), now ? { now } : undefined);
}

export function initService(): Promise<EnjazniService> {
  if (!initPromise) {
    const svc = getService();
    initPromise = svc.init().then(() => svc);
  }
  return initPromise;
}

/** Subscribe to service changes; re-renders the component on every mutation. */
export function useBackend(): EnjazniService {
  const svc = getService();
  // Third argument is the server snapshot — required for SSR, otherwise the
  // server render throws and the page ships an empty shell.
  useSyncExternalStore(svc.subscribe, svc.getVersion, svc.getVersion);
  useEffect(() => {
    void initService();
  }, []);
  return svc;
}

export { EnjazniService };
export type { StorageAdapter };
