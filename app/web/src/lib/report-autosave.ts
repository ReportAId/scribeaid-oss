import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "error";

// Every mounted report section registers how to save its pending edit, so
// printing can wait until what is on screen is also what is stored.
const flushers = new Set<() => Promise<void>>();

export async function flushReportEdits(): Promise<void> {
  await Promise.all([...flushers].map((flush) => flush()));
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
  const saved = useRef(savedContent);
  const saveRef = useRef(save);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | null>(null);

  useEffect(() => {
    latest.current = content;
    saveRef.current = save;
  });

  const flush = useCallback(() => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    chain.current = chain.current.then(async () => {
      const value = latest.current;
      if (value === saved.current) return;
      setState("saving");
      try {
        await saveRef.current(value);
        saved.current = value;
        setState(latest.current === value ? "saved" : "saving");
      } catch {
        setState("error");
      }
    });
    return chain.current;
  }, []);

  useEffect(() => {
    if (content === saved.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), delayMs);
  }, [content, delayMs, flush]);

  useEffect(() => {
    flushers.add(flush);
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current === saved.current) return;
      void flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      flushers.delete(flush);
      window.removeEventListener("beforeunload", onBeforeUnload);
      void flush();
    };
  }, [flush]);

  return { state, flush };
}
