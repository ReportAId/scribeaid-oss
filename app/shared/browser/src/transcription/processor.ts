import type { ITranscriptionProcessor } from "shared-types";
import { AudioRepository } from "../audio/repository";
import { resolveApiBaseUrl } from "../backend-url";

export class TranscriptionProcessor implements ITranscriptionProcessor {
  private audioRepository: AudioRepository;

  constructor(
    deps: { audioRepository: AudioRepository } = {
      audioRepository: new AudioRepository(),
    },
  ) {
    this.audioRepository = deps.audioRepository;
  }

  injectDeps(deps: { audioRepository?: AudioRepository }) {
    if (deps.audioRepository) this.audioRepository = deps.audioRepository;
  }

  private _url(path: string): string {
    return resolveApiBaseUrl() + path;
  }

  async process(input: {
    transcription: string;
    doctorNotes: string;
    skipStructuredData?: boolean;
  }): Promise<any> {
    const res = await fetch(this._url("/transcription/process"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    return res.json();
  }

  async reprocess(
    transcription: string,
    originalSummary = null,
    domInfo = null,
  ) {
    const res = await fetch(this._url("/transcription/reprocess"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcription, originalSummary, domInfo }),
    });
    if (!res.ok)
      throw new Error(
        `reprocessTranscription failed: ${res.status} ${res.statusText}`,
      );
    return await res.json();
  }

  async summarize(input: {
    transcription: string;
    doctorNotes?: string;
  }): Promise<any> {
    const res = await fetch(this._url("/text/summarize"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcriptionText: input.transcription,
        doctorNotes: input.doctorNotes || "",
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    return res.json();
  }

  async processAudio(input: {
    filePath: string;
    doctorNotes: string;
  }): Promise<any> {
    const buffer = await this.audioRepository.getFromFile(input.filePath);
    const form = new FormData();
    form.append("file", new Blob([buffer]), "audio.wav");

    const res = await fetch(this._url("/audio/process"), {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

  async generateStructuredDataLazy(
    transcription: string,
    doctorNotes: string,
    domInfo = null,
  ) {
    const res = await fetch(this._url("/transcription/structured-data-lazy"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcription, doctorNotes, domInfo }),
    });
    if (!res.ok)
      throw new Error(
        `generateStructuredDataLazy failed: ${res.status} ${res.statusText}`,
      );
    return await res.json();
  }
}
