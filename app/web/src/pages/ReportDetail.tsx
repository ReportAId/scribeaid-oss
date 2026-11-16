import { useParams } from "react-router";
import { useReportById } from "@/lib/queries/report-by-id";
import { PageShell } from "@/components/PageShell";
import { PageSection } from "@/components/PageSection";
import { ReportView } from "../components/ReportView";
import type { ReportData } from "shared-types";
import { PatientView } from "@/components/PatientView";
import { Button } from "@/components/ui/button";
import { PrintView } from "./ReportDetail/PrintView";
import { useVisitById } from "@/lib/queries/visit-by-id";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { UncertainWordsDialog } from "@/components/UncertainWordsDialog";
import { countUncertain } from "@/lib/uncertain";
import { flushReportEdits, nextPaint } from "@/lib/report-autosave";
import { useQueryClient } from "@tanstack/react-query";
import { reportByIdQueryOptions } from "@/lib/queries/report-by-id";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";

const PRINT_NOT_SAVED_MESSAGE =
  "Le modifiche non sono state salvate: il referto non è stato stampato. Controlla la connessione e riprova.";

export default function ReportDetail() {
  const { reportId } = useParams();
  if (!reportId) throw new Error("No reportId found");

  const { data: report, isLoading, error } = useReportById(reportId);

  if (isLoading) {
    return (
      <PageShell>
        <StatusSection message="Caricamento referto..." />
      </PageShell>
    );
  }

  if (error) {
    const message =
      import.meta.env.DEV && error instanceof Error
        ? error.message
        : "Si è verificato un errore durante il caricamento.";
    return (
      <PageShell>
        <StatusSection message={message} />
      </PageShell>
    );
  }

  if (!report) {
    return (
      <PageShell>
        <StatusSection message="Referto non trovato." />
      </PageShell>
    );
  }

  return <ReportDetailContent report={report} />;
}

function ReportDetailContent({ report }: { report: ReportData }) {
  const visitId = report.visitId;
  const {
    data: visit,
    isLoading: visitLoading,
    isError: visitError,
  } = useVisitById(visitId);
  const [confirmPrint, setConfirmPrint] = useState(0);
  const [notSaved, setNotSaved] = useState(false);
  const queryClient = useQueryClient();

  const onPrint = async () => {
    // Print what is on screen: save pending edits and read them back first.
    // Never print edits that are not stored.
    const saved = await flushReportEdits();
    setNotSaved(!saved);
    if (!saved) return;
    const stored = await queryClient.fetchQuery(
      reportByIdQueryOptions(report.id),
    );
    const uncertain = (stored?.sections ?? []).reduce(
      (total, section) => total + countUncertain(section.content),
      0,
    );
    // Let the print view re-render with the saved text before printing.
    await nextPaint();
    if (uncertain > 0) setConfirmPrint(uncertain);
    else window.print();
  };

  return (
    <PageShell menu={<Button onClick={onPrint}>Stampa Referto</Button>}>
      <UncertainWordsDialog
        count={confirmPrint}
        action="Stampa"
        onCancel={() => setConfirmPrint(0)}
        onConfirm={() => {
          setConfirmPrint(0);
          // Let the dialog close before the print preview captures the page.
          setTimeout(() => window.print(), 300);
        }}
      />
      {notSaved && (
        <Alert variant="destructive" className="mb-4 print:hidden">
          <AlertTriangle />
          <AlertDescription>{PRINT_NOT_SAVED_MESSAGE}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[1fr_2fr] justify-start print:hidden">
        <div className="flex flex-col gap-4">
          <PatientSection visitId={visitId} />
        </div>
        <div className="flex flex-col gap-4">
          <ReportSection
            report={report}
            transcription={visit?.transcription ?? null}
            transcriptionLoading={visitLoading}
            transcriptionError={visitError}
          />
        </div>
      </div>
      <div className="hidden print:block">
        <PrintView reportId={report.id} />
      </div>
    </PageShell>
  );
}

function StatusSection({ message }: { message: string }) {
  return (
    <PageSection>
      <p>{message}</p>
    </PageSection>
  );
}

function PatientSection({ visitId }: { visitId?: string }) {
  if (!visitId) {
    return (
      <PageSection>
        <p className="text-sm text-muted-foreground">
          Informazioni paziente non disponibili.
        </p>
      </PageSection>
    );
  }

  return (
    <PageSection>
      <PatientView visitId={visitId} />
    </PageSection>
  );
}

function ReportSection({
  report,
  transcription,
  transcriptionLoading,
  transcriptionError,
}: {
  report: ReportData;
  transcription?: string | null;
  transcriptionLoading?: boolean;
  transcriptionError?: boolean;
}) {
  return (
    <PageSection>
      <Tabs defaultValue="report">
        <TabsList>
          <TabsTrigger value="report">Referto</TabsTrigger>
          <TabsTrigger value="transcription">Trascrizione</TabsTrigger>
        </TabsList>
        <TabsContent value="report" className="pt-2">
          <ReportView report={report} transcription={transcription} />
        </TabsContent>
        <TabsContent value="transcription" className="pt-2">
          <TranscriptionView
            transcription={transcription}
            loading={transcriptionLoading}
            error={transcriptionError}
          />
        </TabsContent>
      </Tabs>
    </PageSection>
  );
}

function TranscriptionView({
  transcription,
  loading,
  error,
}: {
  transcription?: string | null;
  loading?: boolean;
  error?: boolean;
}) {
  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">
        Caricamento della trascrizione...
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-muted-foreground">
        Errore nel caricamento della trascrizione.
      </p>
    );
  }

  if (!transcription) {
    return (
      <p className="text-sm text-muted-foreground">
        Trascrizione non disponibile.
      </p>
    );
  }

  return (
    <Textarea
      value={transcription}
      readOnly
      spellCheck={false}
      className="min-h-64 whitespace-pre-wrap font-mono leading-relaxed"
    />
  );
}
