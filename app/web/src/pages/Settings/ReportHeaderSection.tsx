import { useState } from "react";
import { PageSection } from "@/components/PageSection";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppConfig } from "@/lib/queries/app-config";
import { useEditAppConfig } from "@/lib/mutations/edit-app-config";
import { useReportHeader } from "@/lib/queries/report-header";
import { logoDataUrl } from "@/lib/logo-image";

const REPORT_HEADER_MAX_LENGTH = 1000;

// The text printed at the top of every report: the doctor's own, or the
// deployment's when the operator set REPORT_HEADER.
export function ReportHeaderSection() {
  const { data: config } = useAppConfig();
  const { managed, header, logo, isLoading } = useReportHeader();
  return (
    <PageSection>
      <div>
        <h2 className="text-lg font-bold">Intestazione del Referto</h2>
        <p className="text-muted-foreground">
          Stampata in cima a ogni referto: ad esempio nome, studio, indirizzo e
          contatti.
        </p>
      </div>
      {!config || isLoading ? (
        <p className="mt-4">Caricamento...</p>
      ) : managed ? (
        <div className="mt-4 grid gap-2">
          <div className="flex items-center gap-4 rounded-md border bg-muted p-3 text-sm">
            {logo && <LogoPreview src={logo} />}
            <p className="whitespace-pre-line">{header}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Impostata dall'amministratore per tutti i medici: non è modificabile
            da qui.
          </p>
        </div>
      ) : (
        <>
          <ReportHeaderForm saved={config.reportHeader} />
          <ReportLogoForm saved={config.reportLogo} />
        </>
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

function LogoPreview({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt="Logo del referto"
      className="max-h-16 max-w-48 object-contain"
    />
  );
}

function ReportLogoForm({ saved }: { saved: string }) {
  const { mutate, isPending, error } = useEditAppConfig();
  const [invalid, setInvalid] = useState(false);

  return (
    <div className="mt-6 grid gap-2">
      <Label htmlFor="report-logo">Logo</Label>
      <div className="flex flex-wrap items-center gap-3">
        {saved ? (
          <LogoPreview src={saved} />
        ) : (
          <p className="text-sm text-muted-foreground">Nessun logo.</p>
        )}
        <Button asChild variant="outline" disabled={isPending}>
          <label htmlFor="report-logo" className="cursor-pointer">
            {saved ? "Cambia logo" : "Carica logo"}
          </label>
        </Button>
        <input
          id="report-logo"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            try {
              setInvalid(false);
              mutate({ reportLogo: await logoDataUrl(file) });
            } catch {
              setInvalid(true);
            }
          }}
        />
        {saved && (
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => mutate({ reportLogo: "" })}
          >
            Rimuovi
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        PNG, JPEG, WebP o SVG. Stampato accanto all'intestazione.
      </p>
      {(invalid || error) && (
        <p className="text-sm text-destructive">
          {invalid
            ? "Immagine non valida o troppo grande."
            : "Non è stato possibile salvare il logo."}
        </p>
      )}
    </div>
  );
}
