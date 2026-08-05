import { cn, getApi } from "@/lib/utils";
import { Mic, Pause, Play, Square as Stop } from "lucide-react";
import { useEffect, useState } from "react";
import { AudioInputPreview } from "./AudioInputPreview";

export function AudioRecorder({ locked }: { locked?: boolean }) {
  const [recordingState, setRecordingState] = useState<
    "idle" | "recording" | "paused"
  >("idle");
  const isRecording = recordingState === "recording";
  const isPaused = recordingState === "paused";
  const isIdle = recordingState === "idle";

  useEffect(() => {
    const api = getApi();
    const unsub = api.onRecordedChunk((chunk, mime) => {
      try {
        api.sendTranscriptionAudioChunk(chunk, mime);
      } catch (e) {
        console.error(
          "Failed to send audio chunk for transcription",
          e instanceof Error ? e.message : e,
        );
      }
    });
    return () => {
      unsub();
    };
  }, []);

  const startRecording = async () => {
    const api = getApi();
    setRecordingState("recording");
    const [recordingResult, transcriptResult] = await Promise.allSettled([
      api.startRecording(),
      api.startTranscription(),
    ]);

    if (recordingResult.status === "rejected") {
      console.error("Failed to start recording", recordingResult.reason);
      setRecordingState("idle");
    }
    if (transcriptResult.status === "rejected") {
      console.error("Failed to start transcription", transcriptResult.reason);
      setRecordingState("idle");
    }
  };

  const pauseRecording = async () => {
    const api = getApi();
    setRecordingState("paused");
    const [pauseResult] = await Promise.allSettled([api.pauseRecording()]);
    if (pauseResult.status === "rejected") {
      console.error("Failed to pause recording", pauseResult.reason);
      setRecordingState("recording");
    }
  };

  const stopRecording = async () => {
    const api = getApi();
    setRecordingState("idle");
    const [transcriptResult, recordingResult] = await Promise.allSettled([
      api.endTranscription(),
      api.stopRecording(),
    ]);

    if (transcriptResult.status === "rejected") {
      console.error("Failed to end transcription", transcriptResult.reason);
    }
    if (recordingResult.status === "rejected") {
      console.error("Failed to stop recording", recordingResult.reason);
    }
    // Keep the state as idle since we want to stop anyway
  };

  const resumeRecording = async () => {
    const api = getApi();
    setRecordingState("recording");
    const [resumeResult] = await Promise.allSettled([api.resumeRecording()]);

    if (resumeResult.status === "rejected") {
      console.error("Failed to resume recording", resumeResult.reason);
      setRecordingState("paused");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <p>Registra Visita</p>
      <div
        className={cn(
          "flex items-center gap-2 border rounded-md p-4 relative overflow-clip",
          isRecording
            ? "ring-2 ring-inset ring-[var(--brand-primary)] ring-opacity-40"
            : "border-muted-foreground/10",
        )}
      >
        <AudioInputPreview />
        {isIdle && <IdleState onClick={startRecording} locked={locked} />}
        {isRecording && (
          <RecordingState onPause={pauseRecording} onStop={stopRecording} />
        )}
        {isPaused && (
          <PausedState onResume={resumeRecording} onStop={stopRecording} />
        )}
      </div>
    </div>
  );
}

function IconButton({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="p-3 rounded-full bg-muted-foreground/10 hover:bg-primary/10 transition-colors duration-200 text-muted-foreground hover:text-primary"
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
    >
      <Icon />
    </button>
  );
}

function IdleState({
  onClick,
  locked,
}: {
  onClick: () => void;
  locked?: boolean;
}) {
  return (
    <>
      <IconButton
        icon={Mic}
        label="Start Recording"
        onClick={onClick}
        disabled={locked}
      />
      <p className="text-sm sm:text-base">
        Clicca il microfono per iniziare a registrare
      </p>
    </>
  );
}

function RecordingState({
  onPause,
  onStop,
}: {
  onPause: () => void;
  onStop: () => void;
}) {
  return (
    <>
      <IconButton icon={Pause} label="Pause Recording" onClick={onPause} />
      <IconButton icon={Stop} label="Stop Recording" onClick={onStop} />
      <p className="text-sm sm:text-base">Registrazione in corso...</p>
    </>
  );
}

function PausedState({
  onResume,
  onStop,
}: {
  onResume: () => void;
  onStop: () => void;
}) {
  return (
    <>
      <IconButton icon={Play} label="Resume Recording" onClick={onResume} />
      <IconButton icon={Stop} label="Stop Recording" onClick={onStop} />
      <p className="text-sm sm:text-base">Registrazione in pausa</p>
    </>
  );
}
