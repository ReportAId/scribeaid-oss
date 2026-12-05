import { resolveApiBaseUrl } from "../backend-url";

/**
 * Backup of the whole current visit's audio, kept in IndexedDB so it survives
 * a dropped transcription connection or a crashed tab. It is used only when
 * the live transcription lost pieces. A single slot: starting a new
 * recording replaces it.
 */
const DB_NAME = "scribeaid-audio-backup";
const STORE = "chunks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function appendAudioBackup(chunk: Blob): Promise<void> {
  await withStore("readwrite", (store) => store.add(chunk));
}

export async function clearAudioBackup(): Promise<void> {
  await withStore("readwrite", (store) => store.clear());
}

export async function readAudioBackup(): Promise<Blob | null> {
  const chunks = (await withStore("readonly", (store) =>
    store.getAll(),
  )) as Blob[];
  if (chunks.length === 0) return null;
  return new Blob(chunks, { type: chunks[0].type || "audio/webm" });
}

/** Transcribe the whole backup on the server (split there into parts). */
export async function transcribeAudioBackup(recording: Blob): Promise<string> {
  const form = new FormData();
  const extension = recording.type.includes("mp4") ? "mp4" : "webm";
  form.append("file", recording, `visit.${extension}`);
  const res = await fetch(resolveApiBaseUrl() + "/audio/transcribe-recording", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`transcribe-recording failed: ${res.status}`);
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}
