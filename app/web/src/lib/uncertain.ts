// The report prompt marks words the transcription made unclear (a drug,
// a dose, a number) with "[?]" instead of guessing them.
const UNCERTAIN_MARK = /\[\?\]/g;

export function countUncertain(text: string | null | undefined): number {
  return (text ?? "").match(UNCERTAIN_MARK)?.length ?? 0;
}

export type Excerpt = { before: string; match: string; after: string };

export type UncertainContext = {
  /** The report text around the "[?]", with the uncertain words as `match`. */
  report: Excerpt;
  /** Where those words seem to come from in the transcript, if found. */
  transcript: Excerpt | null;
};

const WORD = /[\p{L}\p{N}'’-]+/gu;

function excerpt(
  text: string,
  start: number,
  end: number,
  radius: number,
): Excerpt {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  return {
    before: (from > 0 ? "…" : "") + text.slice(from, start),
    match: text.slice(start, end),
    after: text.slice(end, to) + (to < text.length ? "…" : ""),
  };
}

// Lower-case without accents; keeps one character per character, so indexes
// in the normalized text are indexes in the original.
const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

function allIndexes(haystack: string, needle: string): number[] {
  const found: number[] = [];
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    found.push(at);
    at = haystack.indexOf(needle, at + 1);
  }
  return found;
}

function findInTranscript(
  transcript: string,
  words: string[],
  nearby: string[],
): Excerpt | null {
  // Try the most specific search first: the last two words before "[?]",
  // then the last one, then the word before it as an anchor. When a word
  // occurs several times, pick the occurrence surrounded by the same words
  // as the report sentence.
  const last = words.length - 1;
  const candidates = [
    words.slice(Math.max(0, last - 1)).join(" "),
    words[last],
    words[last - 1],
  ].filter(
    (candidate): candidate is string => !!candidate && candidate.length >= 3,
  );
  const haystack = normalize(transcript);
  const context = nearby.map(normalize).filter((word) => word.length >= 3);
  // Words near the "[?]" in the report, minus the searched ones themselves.
  for (const candidate of candidates) {
    const needle = normalize(candidate);
    const hits = allIndexes(haystack, needle);
    if (!hits.length) continue;
    const score = (at: number) => {
      const window = haystack.slice(
        Math.max(0, at - 60),
        at + needle.length + 60,
      );
      return context.filter(
        (word) => !word.includes(needle) && window.includes(word),
      ).length;
    };
    const best = hits.reduce((top, at) => (score(at) > score(top) ? at : top));
    return excerpt(transcript, best, best + needle.length, 120);
  }
  return null;
}

/** For each "[?]" in a report section, its context in the report and the transcript. */
export function findUncertainContexts(
  content: string,
  transcript: string | null | undefined,
): UncertainContext[] {
  const contexts: UncertainContext[] = [];
  for (const mark of content.matchAll(UNCERTAIN_MARK)) {
    const markAt = mark.index ?? 0;
    const markEnd = markAt + mark[0].length;
    const lineStart = content.lastIndexOf("\n", markAt - 1) + 1;
    const lineEnd = content.indexOf("\n", markEnd);
    const line = content.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    const words = [...content.slice(lineStart, markAt).matchAll(WORD)].slice(
      -3,
    );
    const lastWord = words.at(-1);
    const start = lastWord ? (lastWord.index ?? 0) : markAt - lineStart;
    const nearby = [...line.matchAll(WORD)].map((word) => word[0]);
    contexts.push({
      report: excerpt(line, start, markEnd - lineStart, 80),
      transcript:
        transcript && words.length
          ? findInTranscript(
              transcript,
              words.map((word) => word[0]),
              nearby,
            )
          : null,
    });
  }
  return contexts;
}
