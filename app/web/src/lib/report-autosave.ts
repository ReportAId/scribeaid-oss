import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "error";

// Every mounted report section registers how to save its pending edit, so
// printing can wait until what is on screen is also what is stored.
const flushers = new Set<() => Promise<boolean>>();

export function registerReportFlusher(flush: () => Promise<boolean>) {
  flushers.add(flush);
  return () => void flushers.delete(flush);
}

/** Saves every pending edit; false when any of them could not be saved. */
export async function flushReportEdits(): Promise<boolean> {
  const results = await Promise.all([...flushers].map((flush) => flush()));
  return results.every(Boolean);
}

/**
 * Runs saves one at a time, in order. Each call saves the latest content
 * unless it is already stored, and resolves to whether it is stored now. A
 * failed save does not stop later ones, which retry the same content.
 */
export function createSaveQueue(
  getLatest: () => string,
  savedContent: string,
  save: (content: string) => Promise<unknown>,
  onState: (state: SaveState) => void = () => {},
) {
  let saved = savedContent;
  let chain = Promise.resolve(true);
  const isSaved = (value: string) => value === saved;
  const flush = () => {
    chain = chain.then(async () => {
      const value = getLatest();
      if (value === saved) return true;
      onState("saving");
      try {
        await save(value);
        saved = value;
        onState(getLatest() === value ? "saved" : "saving");
        return true;
      } catch {
        onState("error");
        return false;
      }
    });
    return chain;
  };
  return { flush, isSaved };
}

/** Resolves after React has re-rendered and the browser has painted. */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) =>
    setTimeout(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
  );
}

/**
 * Saves `content` about a second after the doctor stops typing, right away on
 * `flush()` (blur, Salva, print), before the page unloads and on unmount.
 * Saves run one at a time, in order.
 */
export function useAutosave(
  content: string,
  savedContent: string,
  save: (content: string) => Promise<unknown>,
  delayMs = 1000,
) {
  const [state, setState] = useState<SaveState>("idle");
  const latest = useRef(content);
  const saveRef = useRef(save);
  const timer = useRef<number | null>(null);
  const [queue] = useState(() =>
    createSaveQueue(
      () => latest.current,
      savedContent,
      (value) => saveRef.current(value),
      setState,
    ),
  );
  useEffect(() => {
    latest.current = content;
    saveRef.current = save;
  });

  const flush = useCallback(() => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    return queue.flush();
  }, [queue]);

  useEffect(() => {
    if (queue.isSaved(content)) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), delayMs);
  }, [content, delayMs, flush, queue]);

  useEffect(() => {
    const unregister = registerReportFlusher(flush);
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (queue.isSaved(latest.current)) return;
      void flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      unregister();
      window.removeEventListener("beforeunload", onBeforeUnload);
      void flush();
    };
  }, [flush, queue]);

  return { state, flush };
}
