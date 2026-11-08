import { cn, getApi } from "@/lib/utils";
import { AlertTriangle, Mic, Pause, Play, Square as Stop } from "lucide-react";
import { useEffect, useState } from "react";
import { AudioInputPreview } from "./AudioInputPreview";
import { Alert, AlertDescription } from "@/components/ui/alert";

function microphoneErrorMessage(reason: unknown) {
  // getUserMedia rejects with a DOMException; read its name defensively.
  const name = (reason as { name?: unknown } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Accesso al microfono negato. Consenti il microfono per questo sito (icona a sinistra dell'indirizzo) e riprova.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Nessun microfono trovato. Collega un microfono e riprova.";
  }
  if (name === "NotReadableError") {
    return "Il microfono è usato da un'altra applicazione. Chiudila e riprova.";
  }
  return "Impossibile avviare la registrazione. Riprova.";
}

export function AudioRecorder({ locked }: { locked?: boolean }) {
  const [recordingState, setRecordingState] = useState<
    "idle" | "recording" | "paused"
  >("idle");
  const isRecording = recordingState === "recording";
  const isPaused = recordingState === "paused";
  const isIdle = recordingState === "idle";
  // Blocking: the recording could not start.
  const [startError, setStartError] = useState<string | null>(null);
  // Non-blocking: part of the audio may be missing from the transcript.
  const [transcriptionWarning, setTranscriptionWarning] = useState(false);

  useEffect(() => {
    return getApi().onTranscriptionError(() => setTranscriptionWarning(true));
  }, []);

  // Closing or reloading the tab mid-visit loses the recording: ask first.
  useEffect(() => {
    if (isIdle) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isIdle]);

  useEffect(() => {
    const api = getApi();
    const unsub = api.onRecordedChunk((chunk, mime) => {
      try {
        api.sendTranscriptionAudioChunk(chunk, mime);
      } catch {
        console.error("Failed to send audio chunk for transcription");
      }
    });
    return () => {
      unsub();
    };
  }, []);

  const startRecording = async () => {
    const api = getApi();
    setStartError(null);
    setTranscriptionWarning(false);
    setRecordingState("recording");

    // Microphone first: if it is denied, no transcription session is opened.
    try {
      await api.startRecording();
    } catch (error) {
      console.error("Failed to start recording");
      setRecordingState("idle");
      setStartError(microphoneErrorMessage(error));
      return;
    }
    try {
      await api.startTranscription();
    } catch {
      // Do not record audio that cannot be transcribed: release the mic.
      console.error("Failed to start transcription");
      setRecordingState("idle");
      setStartError(
        "Impossibile collegarsi al server di trascrizione. Controlla la connessione a internet e riprova.",
      );
      await api.stopRecording().catch(() => {});
    }
  };

  const pauseRecording = async () => {
    const api = getApi();
    setRecordingState("paused");
    const [pauseResult] = await Promise.allSettled([api.pauseRecording()]);
    if (pauseResult.status === "rejected") {
      console.error("Failed to pause recording");
      setRecordingState("recording");
    }
  };

  const stopRecording = async () => {
    const api = getApi();
    setRecordingState("idle");
    // Stop the recorder first: it resolves after the last chunk was sent, so
    // the final seconds reach the server before the transcription is closed.
    const [recordingResult] = await Promise.allSettled([api.stopRecording()]);
    const [transcriptResult] = await Promise.allSettled([
      api.endTranscription(),
    ]);

    if (transcriptResult.status === "rejected") {
      console.error("Failed to end transcription");
    }
    if (recordingResult.status === "rejected") {
      console.error("Failed to stop recording");
    }
    // Keep the state as idle since we want to stop anyway
  };

  const resumeRecording = async () => {
    const api = getApi();
    setRecordingState("recording");
    const [resumeResult] = await Promise.allSettled([api.resumeRecording()]);

    if (resumeResult.status === "rejected") {
      console.error("Failed to resume recording");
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
      {startError && (
        <Alert variant="destructive" role="alert">
          <AlertTriangle />
          <AlertDescription>{startError}</AlertDescription>
        </Alert>
      )}
      {!startError && transcriptionWarning && (
        <Alert role="status">
          <AlertTriangle />
          <AlertDescription>
            La trascrizione in tempo reale ha avuto un problema. Continua pure:
            alla fine verrà usata la registrazione completa.
          </AlertDescription>
        </Alert>
      )}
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
