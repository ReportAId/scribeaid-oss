import { Link, useParams } from "react-router";
import { AudioRecorder } from "./VisitRecording/AudioRecorder";
import { TranscriptPreview } from "./VisitRecording/TranscriptPreview";
import { useCallback, useEffect, useRef, useState } from "react";
import { getApi } from "@/lib/utils";
import { PatientView } from "@/components/PatientView";
import { PageSection } from "@/components/PageSection";
import { useVisitById } from "@/lib/queries/visit-by-id";
import { PageShell } from "@/components/PageShell";
import { useNewReport } from "@/lib/mutations/new-report";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ReportData, VisitCheck } from "shared-types";
import { Button } from "@/components/ui/button";
import { VisitNotes } from "./VisitRecording/VisitNotes";
import {
  ReportProgress,
  type ReportProgressState,
} from "./VisitRecording/ReportProgress";

// Measured on scribe with gpt-5: ~20 s for a short visit, ~85 s for a
// 30-minute one (28k characters of transcript).
function estimateReportSeconds(transcription: string) {
  return Math.round(15 + transcription.length / 400);
}
import {
  NotMedicalContentError,
  ReportGenerationError,
  VisitCheckWarningError,
  clearAudioBackup,
  readAudioBackup,
  transcribeAudioBackup,
} from "shared-browser";

// The live transcript has gaps: rebuild it from the whole-visit backup.
// Falls back to the live text if the backup is missing or fails.
async function transcriptFromBackup(live: string) {
  try {
    const recording = await readAudioBackup();
    if (!recording) return live;
    return (await transcribeAudioBackup(recording)) || live;
  } catch {
    console.error("Could not transcribe the audio backup");
    return live;
  }
}

export default function VisitRecording() {
  const params = useParams();

  const { data: visit, isError, isLoading } = useVisitById(params.visitId!);
  const {
    mutate: newReport,
    data: createdReport,
    isPending: reportPending,
  } = useNewReport();
  const [waitModalOpen, setWaitModalOpen] = useState(false);
  // Steps shown between Stop and the finished report.
  const [progress, setProgress] = useState<ReportProgressState | null>(null);
  // Set when live transcription reported a problem during this recording.
  const liveProblem = useRef(false);
  // A transcription session is open, so Stop will lead to a report.
  const transcribing = useRef(false);
  const [notVisitReason, setNotVisitReason] = useState<string | null>(null);
  const [warning, setWarning] = useState<{
    visitCheck: VisitCheck;
    transcription: string;
  } | null>(null);
  // Report generation failed for another reason (network, server, timeout).
  const [failure, setFailure] = useState<{
    transcription: string;
    confirmed: boolean;
    empty: boolean;
    message?: string;
  } | null>(null);

  // Lock edits when there is already a pending or existing report
  const locked =
    reportPending || createdReport != null || visit?.reportId != null;

  const visitId = visit?.id;
  const createReport = useCallback(
    (transcription: string, confirmed: boolean) => {
      if (!visitId) return;
      setWaitModalOpen(true);
      setProgress((previous) => ({
        phase: "writing",
        recovered: previous?.recovered ?? false,
        writingSince: Date.now(),
        estimateSeconds: estimateReportSeconds(transcription),
      }));
      newReport(
        { visitId, recordingUrl: null, transcription, confirmed },
        {
          onSuccess: () => {
            setProgress(null);
            clearAudioBackup().catch(() => {});
          },
          onError: (error) => {
            setProgress(null);
            setWaitModalOpen(false);
            if (error instanceof NotMedicalContentError) {
              setNotVisitReason(error.message);
            } else if (error instanceof VisitCheckWarningError) {
              setWarning({ visitCheck: error.visitCheck, transcription });
            } else {
              setFailure({
                transcription,
                confirmed,
                empty: !transcription.trim(),
                message:
                  error instanceof ReportGenerationError
                    ? error.message
                    : undefined,
              });
            }
          },
        },
      );
    },
    [visitId, newReport],
  );

  useEffect(() => {
    const api = getApi();
    const unsub = [
      api.onTranscriptionStart(() => {
        liveProblem.current = false;
        transcribing.current = true;
      }),
      // Show the wait dialog from the moment Stop is pressed, not only once
      // the final transcription arrives a few seconds later.
      api.onRecordingStop(() => {
        if (!transcribing.current) return;
        setProgress({ phase: "closing", recovered: false });
        setWaitModalOpen(true);
      }),
      api.onTranscriptionError(() => {
        liveProblem.current = true;
      }),
      api.onTranscriptionComplete(async (content) => {
        transcribing.current = false;
        let transcription = content;
        if (liveProblem.current || !content.trim()) {
          setProgress({ phase: "recovering", recovered: true });
          setWaitModalOpen(true);
          transcription = await transcriptFromBackup(content);
        }
        createReport(transcription, false);
      }),
    ];
    return () => unsub.forEach((u) => u());
  }, [createReport]);

  if (isLoading) {
    return <PageShell>Caricamento della visita...</PageShell>;
  }
  if (isError) {
    return <PageShell>Errore nel caricamento della visita.</PageShell>;
  }
  if (!visitId) {
    return <PageShell>Visita non trovata.</PageShell>;
  }

  return (
    <PageShell>
      <WaitModalOpen
        open={waitModalOpen}
        onOpenChange={setWaitModalOpen}
        createdReport={createdReport}
        progress={progress}
      />
      <NotMedicalModal
        reason={notVisitReason}
        onClose={() => setNotVisitReason(null)}
      />
      <VisitCheckWarningModal
        visitCheck={warning?.visitCheck ?? null}
        onCancel={() => setWarning(null)}
        onConfirm={() => {
          if (!warning) return;
          setWarning(null);
          createReport(warning.transcription, true);
        }}
      />
      <ReportFailedModal
        empty={failure?.empty ?? false}
        message={failure?.message}
        open={failure != null}
        onClose={() => setFailure(null)}
        onRetry={() => {
          if (!failure) return;
          setFailure(null);
          createReport(failure.transcription, failure.confirmed);
        }}
      />
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[1fr_2fr] justify-start">
        <div className="flex flex-col gap-4">
          <RecordingSection locked={locked} />
          <PatientSection visitId={visitId} />
        </div>
        <div>
          <NotesSection
            visitId={visitId}
            locked={locked}
            initialNotes={visit.notes ?? null}
          />
        </div>
      </div>
    </PageShell>
  );
}

function WaitModalOpen({
  open,
  onOpenChange,
  createdReport,
  progress,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  createdReport?: ReportData & { visitCheck?: VisitCheck };
  progress: ReportProgressState | null;
}) {
  let content;
  if (progress) {
    content = (
      <DialogContent
        // Closing it mid-way would hide the progress, not stop the work.
        className="[&>button:last-child]:hidden"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Creazione del referto in corso</DialogTitle>
          <DialogDescription className="sr-only">
            Avanzamento della creazione del referto
          </DialogDescription>
        </DialogHeader>
        <ReportProgress state={progress} />
      </DialogContent>
    );
  } else if (createdReport) {
    content = (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Creazione del referto completata</DialogTitle>
          <DialogDescription>
            Il referto è stato creato con successo.
          </DialogDescription>
          {createdReport.visitCheck?.verdict === "dictation" && (
            <p className="text-sm text-amber-700">
              La registrazione sembra una dettatura senza il paziente: rivedi il
              referto con attenzione.
            </p>
          )}
        </DialogHeader>
        <DialogFooter>
          <Button asChild>
            <Link to={`/reports/${createdReport.id}`}>Vai al Referto</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    );
  } else {
    content = (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Creazione del referto in corso</DialogTitle>
          <DialogDescription>
            Si prega di attendere mentre il referto viene creato...
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {content}
    </Dialog>
  );
}

function NotMedicalModal({
  reason,
  onClose,
}: {
  reason: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={reason != null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Non sembra una visita medica</DialogTitle>
          <DialogDescription>
            Il referto non verrà generato. {reason}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Chiudi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReportFailedModal({
  open,
  empty,
  message,
  onClose,
  onRetry,
}: {
  open: boolean;
  empty: boolean;
  message?: string;
  onClose: () => void;
  onRetry: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {empty
              ? "Nessun testo trascritto"
              : "Creazione del referto non riuscita"}
          </DialogTitle>
          <DialogDescription>
            {empty
              ? "La registrazione non contiene parlato riconoscibile. Controlla che il microfono funzioni e registra di nuovo."
              : `${message ?? "Si è verificato un errore di connessione o del server."} La trascrizione è stata conservata: puoi riprovare senza registrare di nuovo.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Chiudi
          </Button>
          {!empty && <Button onClick={onRetry}>Riprova</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VisitCheckWarningModal({
  visitCheck,
  onCancel,
  onConfirm,
}: {
  visitCheck: VisitCheck | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const failed = visitCheck?.verdict === "check_failed";
  return (
    <Dialog
      open={visitCheck != null}
      onOpenChange={(open) => !open && onCancel()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {failed
              ? "Verifica automatica non riuscita"
              : "Non è chiaro se sia una visita"}
          </DialogTitle>
          <DialogDescription>
            {visitCheck?.reason} Puoi annullare oppure generare comunque il
            referto e controllarlo con attenzione.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Annulla
          </Button>
          <Button onClick={onConfirm}>Prosegui comunque</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NotesSection({
  visitId,
  locked,
  initialNotes,
}: {
  visitId: string;
  locked?: boolean;
  initialNotes?: string | null;
}) {
  return (
    <PageSection>
      <VisitNotes
        visitId={visitId}
        locked={locked}
        initialNotes={initialNotes}
      />
    </PageSection>
  );
}

function RecordingSection({ locked }: { locked?: boolean }) {
  return (
    <PageSection>
      <div className="flex flex-col gap-6">
        <AudioRecorder locked={locked} />
        <TranscriptPreview />
      </div>
    </PageSection>
  );
}

function PatientSection({ visitId }: { visitId: string }) {
  return (
    <PageSection>
      <PatientView visitId={visitId} />
    </PageSection>
  );
}
