// The ledger lives in this browser's IndexedDB as one record. Every change reads and writes it
// inside one transaction, so a batch is saved whole, once, even with two tabs open.

import { seedLedger } from "./seed";
import type { Ledger } from "./types";

const DB = "kharcha-paani";
const STORE = "ledger";
const KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(change: (current: Ledger) => Ledger): Promise<Ledger> {
  const db = await open();
  return new Promise<Ledger>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    let result: Ledger;
    let failure: unknown;
    const read = store.get(KEY);
    read.onsuccess = () => {
      try {
        const saved = read.result as Ledger | undefined;
        const current = saved?.version === 1 ? saved : seedLedger();
        result = change(current);
        if (result !== saved) store.put(result, KEY);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error);
    tx.onerror = () => reject(tx.error);
  }).finally(() => db.close());
}

export const loadLedger = () => transact((current) => current);
export const updateLedger = (change: (current: Ledger) => Ledger) => transact(change);
export const resetLedger = () => transact(() => seedLedger());
