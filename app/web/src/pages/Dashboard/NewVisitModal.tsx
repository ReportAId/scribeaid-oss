import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import { isValidFiscalCode } from "shared-utils";
import { useNewVisit } from "@/lib/mutations/new-visit";
import { useNavigate } from "react-router";
import { useTemplates } from "@/lib/queries/template-all";
import { useAppConfig } from "@/lib/queries/app-config";

const isValidEmail = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

interface NewVisitModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewVisitModal({ open, onOpenChange }: NewVisitModalProps) {
  const [email, setEmail] = useState("");
  const [codiceFiscale, setCodiceFiscale] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [templateId, setTemplateId] = useState<string | undefined>();
  const [consentGranted, setConsentGranted] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [fiscalCodeError, setFiscalCodeError] = useState("");
  const [showPatientDetails, setShowPatientDetails] = useState(false);

  const { data: templates } = useTemplates();
  const { data: config } = useAppConfig();
  // Settings → Nuova Visita: which field identifies the patient, and whether
  // the doctor must confirm consent. Defaults match the original form.
  const byFiscalCode = config?.patientIdentifier === "fiscalCode";
  const requireConsent = config?.requireConsent ?? true;
  const { mutate, reset, isPending, error } = useNewVisit();
  const navigate = useNavigate();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    // Clear previous errors
    setEmailError("");
    setFiscalCodeError("");
    setConsentError("");
    reset();

    // The identifying field is required; the other one is validated if given.
    if (!byFiscalCode && !email.trim()) {
      setEmailError("L'email è obbligatoria");
      return;
    }
    if (email.trim() && !isValidEmail(email.trim())) {
      setEmailError("L'email non è valida");
      // The optional field sits in the collapsed details: show the error.
      if (byFiscalCode) setShowPatientDetails(true);
      return;
    }
    if (byFiscalCode && !codiceFiscale.trim()) {
      setFiscalCodeError("Il codice fiscale è obbligatorio");
      return;
    }
    if (codiceFiscale.trim() && !isValidFiscalCode(codiceFiscale.trim())) {
      setFiscalCodeError("Il codice fiscale non è valido");
      if (!byFiscalCode) setShowPatientDetails(true);
      return;
    }

    if (requireConsent && !consentGranted) {
      setConsentError(
        "Per iniziare la visita è necessario confermare il consenso del paziente.",
      );
      return;
    }

    mutate(
      {
        email: email.trim() || null,
        fiscalCode: codiceFiscale.trim() || null,
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
        templateId: templateId,
      },
      {
        onSuccess(visit) {
          navigate(`/visits/${visit.id}`);
        },
      },
    );
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (emailError) {
      setEmailError("");
    }
  };

  const handleFiscalCodeChange = (value: string) => {
    setCodiceFiscale(value.toUpperCase());
    if (fiscalCodeError) {
      setFiscalCodeError("");
    }
  };

  const handleConsentToggle = (checked: boolean) => {
    setConsentGranted(checked);
    if (consentError && checked) {
      setConsentError("");
    }
  };

  const handleClose = () => {
    reset();
    setEmail("");
    setCodiceFiscale("");
    setFirstName("");
    setLastName("");
    setTemplateId(undefined);
    setConsentGranted(false);
    setEmailError("");
    setFiscalCodeError("");
    setConsentError("");
    setShowPatientDetails(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Inizia Nuova Visita</DialogTitle>
          <DialogDescription>
            Compila i dettagli del paziente per iniziare una nuova visita
            medica.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
            {byFiscalCode ? (
              <FiscalCodeField
                value={codiceFiscale}
                error={fiscalCodeError}
                onChange={handleFiscalCodeChange}
                primary
              />
            ) : (
              <EmailField
                value={email}
                error={emailError}
                onChange={handleEmailChange}
                primary
              />
            )}
          </div>

          {requireConsent && (
            <div className="space-y-3">
              <p className="text-sm font-medium">Consenso del paziente</p>
              <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-3">
                <Switch
                  id="patient-consent"
                  checked={consentGranted}
                  onCheckedChange={handleConsentToggle}
                />
                <label
                  htmlFor="patient-consent"
                  className="text-sm leading-snug text-muted-foreground"
                >
                  Confermo che il paziente ha espresso il consenso all'utilizzo
                  di ScribeAId per supportare la visita in corso.
                </label>
              </div>
              {consentError && (
                <p className="text-sm text-destructive">{consentError}</p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="templateId" className="text-sm font-medium">
              Tipo di visita
            </label>
            <Select
              value={templateId}
              onValueChange={(value) => setTemplateId(value)}
            >
              <SelectTrigger id="templateId" className="w-full">
                <SelectValue placeholder="Seleziona il tipo di visita" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Collapsible
            open={showPatientDetails}
            onOpenChange={setShowPatientDetails}
          >
            <div className="rounded-md border">
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium"
                >
                  <span>Dettagli aggiuntivi del paziente</span>
                  <ChevronDown
                    className={`size-4 transition-transform ${showPatientDetails ? "rotate-180" : "rotate-0"}`}
                  />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="space-y-4 border-t px-3 py-3">
                  {byFiscalCode ? (
                    <EmailField
                      value={email}
                      error={emailError}
                      onChange={handleEmailChange}
                    />
                  ) : (
                    <FiscalCodeField
                      value={codiceFiscale}
                      error={fiscalCodeError}
                      onChange={handleFiscalCodeChange}
                    />
                  )}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label
                        htmlFor="firstName"
                        className="text-sm font-medium text-muted-foreground"
                      >
                        Nome (opzionale)
                      </label>
                      <Input
                        id="firstName"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <label
                        htmlFor="lastName"
                        className="text-sm font-medium text-muted-foreground"
                      >
                        Cognome (opzionale)
                      </label>
                      <Input
                        id="lastName"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>

          {error && (
            <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20">
              <p className="text-sm text-destructive">{error.message}</p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Annulla
            </Button>
            <Button type="submit" disabled={isPending}>
              Inizia Visita
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type FieldProps = {
  value: string;
  error: string;
  onChange: (value: string) => void;
  // The identifying field: required and highlighted at the top of the form.
  primary?: boolean;
};

function fieldLabelClass(primary?: boolean) {
  return primary
    ? "text-sm font-semibold text-primary"
    : "text-sm font-medium text-muted-foreground";
}

function EmailField({ value, error, onChange, primary }: FieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor="email" className={fieldLabelClass(primary)}>
        Email del paziente{primary ? "" : " (opzionale)"}
      </label>
      <Input
        id="email"
        type="email"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={primary}
        placeholder="paziente@email.com"
        aria-invalid={!!error}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function FiscalCodeField({ value, error, onChange, primary }: FieldProps) {
  return (
    <div className="space-y-2">
      <label htmlFor="codiceFiscale" className={fieldLabelClass(primary)}>
        Codice Fiscale{primary ? "" : " (opzionale)"}
      </label>
      <Input
        id="codiceFiscale"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={primary}
        className="uppercase tracking-[0.2em]"
        aria-invalid={!!error}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        I dati anagrafici verranno estratti automaticamente dal codice fiscale
      </p>
    </div>
  );
}
