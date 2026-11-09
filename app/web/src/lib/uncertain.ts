// The report prompt marks words the transcription made unclear (a drug,
// a dose, a number) with "[?]" instead of guessing them.
const UNCERTAIN_MARK = /\[\?\]/g;

export function countUncertain(text: string | null | undefined): number {
  return (text ?? "").match(UNCERTAIN_MARK)?.length ?? 0;
}
