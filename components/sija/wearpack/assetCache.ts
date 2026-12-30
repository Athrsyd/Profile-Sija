// One record per asset. Rebuilds replace the old bytes under the same key.
// Only immutable model/runtime files pass through this module, never camera data.
interface Asset {
  url: string;
  hash: string;
  fallback?: string;
}

const STORE = "assets";
let database: Promise<IDBDatabase> | undefined;

function openCache() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("sija-wearpack", 1);
    // A locked or unavailable database must not block camera startup.
    const timer = setTimeout(() => reject(new Error("Cache unavailable")), 2000);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error);
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
  });
}

async function read(key: string) {
  const db = await openCache();
  return new Promise<ArrayBuffer | undefined>((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function write(key: string, bytes: ArrayBuffer) {
  const db = await openCache();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put(bytes, key);
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

async function valid(bytes: ArrayBuffer, hash: string) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("") === hash;
}

export async function assetBytes(asset: Asset, signal: AbortSignal): Promise<ArrayBuffer> {
  const { url, hash, fallback } = asset;
  const key = url.split("?")[0];
  const cached = globalThis.crypto?.subtle ? await read(key).catch(() => undefined) : undefined;
  signal.throwIfAborted();
  if (cached instanceof ArrayBuffer && await valid(cached, hash)) return cached;

  async function download(path: string) {
    const response = await fetch(path, { signal });
    if (!response.ok) throw new Error(`Cannot load ${path} (${response.status})`);
    const data = await response.arrayBuffer();
    if (globalThis.crypto?.subtle && !await valid(data, hash)) {
      throw new Error(`Unexpected asset content: ${path}`);
    }
    return data;
  }

  const data = await download(url).catch(error => {
    if (!fallback || signal.aborted) throw error;
    return download(fallback);
  });
  if (globalThis.crypto?.subtle) {
    // Full quota and private browsing are non-fatal. Avoid waiting for disk I/O.
    void write(key, data).catch(() => {});
  }
  return data;
}
