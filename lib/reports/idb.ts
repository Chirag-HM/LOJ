"use client";

import { KEYS } from "@/lib/storage";

const IDB_STORE = "images";
let idbPromise: Promise<IDBDatabase> | null = null;
const imgCache = new Map<string, { url: string; name: string }>();

function openMediaDB(): Promise<IDBDatabase> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(KEYS.IDB_REPORT_MEDIA, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return idbPromise;
}

export async function putReportImage(id: string, blob: Blob, name: string): Promise<string> {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put({ blob, name: name || "report.png", ts: Date.now() }, id);
    tx.oncomplete = () => {
      const cached = imgCache.get(id);
      if (cached) {
        URL.revokeObjectURL(cached.url);
        imgCache.delete(id);
      }
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function getReportImageUrl(id: string | null | undefined): Promise<{ url: string; name: string } | null> {
  if (!id) return null;
  if (imgCache.has(id)) return imgCache.get(id)!;
  try {
    const db = await openMediaDB();
    const rec = await new Promise<{ blob?: Blob; name?: string } | undefined>((res, rej) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const r = tx.objectStore(IDB_STORE).get(id);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    if (!rec?.blob) return null;
    const entry = { url: URL.createObjectURL(rec.blob), name: rec.name || "report.png" };
    imgCache.set(id, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function deleteReportImage(id: string | null | undefined): Promise<void> {
  if (!id) return;
  const cached = imgCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached.url);
    imgCache.delete(id);
  }
  try {
    const db = await openMediaDB();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Ignore IDB errors
  }
}

export async function clearAllReportImages(): Promise<void> {
  imgCache.forEach((v) => URL.revokeObjectURL(v.url));
  imgCache.clear();
  try {
    const db = await openMediaDB();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Ignore IDB errors
  }
}
