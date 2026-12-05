import type { PatientIdentifier } from "shared-types";
import { PageSection } from "@/components/PageSection";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppConfig } from "@/lib/queries/app-config";
import { useEditAppConfig } from "@/lib/mutations/edit-app-config";

// Settings for the "Inizia Nuova Visita" form. Each change is saved right away.
export function VisitSettingsSection() {
  const { data: config } = useAppConfig();
  const { mutate, isPending, error } = useEditAppConfig();

  return (
    <PageSection>
      <div>
        <h2 className="text-lg font-bold">Nuova Visita</h2>
        <p className="text-muted-foreground">
          Come identificare il paziente e se chiedere la conferma del consenso
          quando inizi una visita.
        </p>
      </div>
      {!config ? (
        <p className="mt-4">Caricamento...</p>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="patient-identifier">Identificazione paziente</Label>
            <Select
              value={config.patientIdentifier}
              onValueChange={(value) =>
                mutate({ patientIdentifier: value as PatientIdentifier })
              }
              disabled={isPending}
            >
              <SelectTrigger id="patient-identifier" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="email">Email del paziente</SelectItem>
                <SelectItem value="fiscalCode">Codice fiscale</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Campo obbligatorio all'inizio della visita; l'altro resta
              opzionale tra i dettagli del paziente.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="require-consent">Consenso esplicito</Label>
            <div className="flex items-start gap-3">
              <Switch
                id="require-consent"
                checked={config.requireConsent}
                onCheckedChange={(checked) =>
                  mutate({ requireConsent: checked })
                }
                disabled={isPending}
              />
              <p className="text-sm leading-snug text-muted-foreground">
                Chiedi di confermare il consenso del paziente prima di ogni
                visita.
              </p>
            </div>
          </div>
        </div>
      )}
      {error && (
        <p className="mt-4 text-sm text-destructive">
          Non è stato possibile salvare le impostazioni della visita.
        </p>
      )}
    </PageSection>
  );
}
