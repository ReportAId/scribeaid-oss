export type Recovery =
  /** The backup was transcribed: use its text, it covers the whole visit. */
  | { status: "recovered"; text: string }
  /** There is no backup (e.g. private mode): only the live text exists. */
  | { status: "no-backup"; text: string }
  /** A backup exists but could not be transcribed: the live text has gaps. */
  | { status: "failed"; text: string };

/**
 * Rebuild the transcript from the whole-visit audio backup. Never falls back
 * silently: the caller decides what to do when the backup cannot be used.
 */
export async function recoverTranscript(
  live: string,
  deps: {
    read: () => Promise<Blob | null>;
    transcribe: (recording: Blob) => Promise<string>;
  },
): Promise<Recovery> {
  let recording: Blob | null;
  try {
    recording = await deps.read();
  } catch {
    return { status: "no-backup", text: live };
  }
  if (!recording) return { status: "no-backup", text: live };
  try {
    const text = (await deps.transcribe(recording)).trim();
    if (text) return { status: "recovered", text };
  } catch {
    // Reported to the doctor as a failed recovery below.
  }
  return { status: "failed", text: live };
}
