// تخزين محلي بسيط (IndexedDB) للعمل بدون إنترنت: المنتجات، طابور المزامنة، الفواتير المحلية.
const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open('nodeva-cashier', 1);
  r.onupgradeneeded = () => { const d = r.result; ['kv', 'outbox', 'products'].forEach((s) => d.objectStoreNames.contains(s) || d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' })); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async <T,>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await open(); return new Promise((res, rej) => { const q = f(d.transaction(store, mode).objectStore(store)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
};
export const put = <T,>(store: string, v: T) => tx(store, 'readwrite', (s) => s.put(v));
export const all = <T,>(store: string) => tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
export const del = (store: string, id: string) => tx(store, 'readwrite', (s) => s.delete(id));
