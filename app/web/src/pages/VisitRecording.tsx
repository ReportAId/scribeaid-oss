import { Link, useParams } from "react-router";
import { AudioRecorder } from "./VisitRecording/AudioRecorder";
import { TranscriptPreview } from "./VisitRecording/TranscriptPreview";
import { useEffect, useState } from "react";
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
import type { ReportData } from "shared-types";
import { Button } from "@/components/ui/button";
import { VisitNotes } from "./VisitRecording/VisitNotes";
import { NotMedicalContentError } from "shared-browser";

export default function VisitRecording() {
  const params = useParams();

  const { data: visit, isError, isLoading } = useVisitById(params.visitId!);
  const {
    mutate: newReport,
    data: createdReport,
    isPending: reportPending,
  } = useNewReport();
  const [waitModalOpen, setWaitModalOpen] = useState(false);
  const [notMedicalModalOpen, setNotMedicalModalOpen] = useState(false);

  // Lock edits when there is already a pending or existing report
  const locked =
    reportPending || createdReport != null || visit?.reportId != null;

  useEffect(() => {
    if (!visit) return;
    const visitId = visit.id;
    const api = getApi();
    const unsub = api.onTranscriptionComplete(async (content) => {
      setWaitModalOpen(true);
      newReport(
        {
          visitId,
          recordingUrl: null,
          transcription: content,
        },
        {
          onError: (error) => {
            setWaitModalOpen(false);
            if (error instanceof NotMedicalContentError) {
              setNotMedicalModalOpen(true);
            }
          },
        },
      );
    });
    return () => {
      unsub();
    };
  }, [visit, newReport]);

  if (isLoading) {
    return <PageShell>Caricamento della visita...</PageShell>;
  }
  if (isError) {
    return <PageShell>Errore nel caricamento della visita.</PageShell>;
  }
  const visitId = visit?.id;
  if (!visitId) {
    return <PageShell>Visita non trovata.</PageShell>;
  }

  return (
    <PageShell>
      <WaitModalOpen
        open={waitModalOpen}
        onOpenChange={setWaitModalOpen}
        createdReport={createdReport}
      />
      <NotMedicalModal
        open={notMedicalModalOpen}
        onOpenChange={setNotMedicalModalOpen}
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  createdReport?: ReportData;
}) {
  let content;
  if (createdReport) {
    content = (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Creazione del referto completata</DialogTitle>
          <DialogDescription>
            Il referto è stato creato con successo.
          </DialogDescription>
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
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contenuto non medico rilevato</DialogTitle>
          <DialogDescription>
            La trascrizione non sembra contenere una conversazione
            medico-paziente. Il referto non verrà generato.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Chiudi
          </Button>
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
