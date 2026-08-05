import { getApi } from "@/lib/utils";
import { useState, useEffect, useRef } from "react";

function transformChunk(chunk: string) {
  if (chunk === "[silence]") return "□";
  return chunk;
}

export function TranscriptPreview() {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const api = getApi();
    const unsub = [
      api.onTranscriptionChunk((chunk) => {
        console.log("Received chunk:", chunk);
        const transformed = transformChunk(chunk);
        setValue((prev) => prev + transformed + " ");
      }),
      api.onTranscriptionComplete((transcription) => {
        console.log("Transcription complete:", transcription);
        setValue(transcription);
      }),
      api.onTranscriptionStart(() => {
        console.log("Transcription started");
        setValue("");
      }),
    ];
    return () => {
      unsub.forEach((u) => u());
    };
  }, []);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [value]);

  return (
    <div className="flex flex-col gap-2">
      <p>Transcrizione</p>
      <textarea
        ref={textareaRef}
        className="w-full p-2 border rounded-md resize-none bg-muted text-sm text-muted-foreground leading-relaxed h-auto min-h-0"
        rows={2}
        readOnly
        value={value || "Qui apparirà la trascrizione dell'audio registrato..."}
      />
    </div>
  );
}
