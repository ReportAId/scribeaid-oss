import { useState } from "react";
import { PageSection } from "@/components/PageSection";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppConfig } from "@/lib/queries/app-config";
import { useEditAppConfig } from "@/lib/mutations/edit-app-config";

const REPORT_HEADER_MAX_LENGTH = 1000;

// The text printed at the top of every report, one per doctor.
export function ReportHeaderSection() {
  const { data: config } = useAppConfig();
  return (
    <PageSection>
      <div>
        <h2 className="text-lg font-bold">Intestazione del Referto</h2>
        <p className="text-muted-foreground">
          Stampata in cima a ogni referto: ad esempio nome, studio, indirizzo e
          contatti.
        </p>
      </div>
      {config ? (
        <ReportHeaderForm saved={config.reportHeader} />
      ) : (
        <p className="mt-4">Caricamento...</p>
      )}
    </PageSection>
  );
}

function ReportHeaderForm({ saved }: { saved: string }) {
  const [header, setHeader] = useState(saved);
  const { mutate, isPending, isSuccess, error, reset } = useEditAppConfig();
  const changed = header.trim() !== saved;

  return (
    <form
      className="mt-4 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        mutate({ reportHeader: header.trim() });
      }}
    >
      <Label htmlFor="report-header">Intestazione</Label>
      <Textarea
        id="report-header"
        rows={4}
        maxLength={REPORT_HEADER_MAX_LENGTH}
        placeholder={
          "Dott. Mario Rossi\nSpecialista in Cardiologia\nVia Roma 1, Milano · Tel. 02 1234567"
        }
        value={header}
        onChange={(event) => {
          setHeader(event.target.value);
          reset();
        }}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending || !changed}>
          Salva Intestazione
        </Button>
        {isSuccess && !changed && (
          <p className="text-sm text-muted-foreground">Salvata.</p>
        )}
        {error && (
          <p className="text-sm text-destructive">
            Non è stato possibile salvare l'intestazione.
          </p>
        )}
      </div>
    </form>
  );
}
