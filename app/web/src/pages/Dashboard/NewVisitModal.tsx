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
  const { mutate, reset, isPending, error } = useNewVisit();
  const navigate = useNavigate();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    // Clear previous errors
    setEmailError("");
    setFiscalCodeError("");
    setConsentError("");
    reset();

    // Validate email (required)
    if (!email.trim()) {
      setEmailError("L'email è obbligatoria");
      return;
    }

    if (!isValidEmail(email.trim())) {
      setEmailError("L'email non è valida");
      return;
    }

    // Validate codice fiscale only if provided (optional)
    if (codiceFiscale.trim() && !isValidFiscalCode(codiceFiscale.trim())) {
      setFiscalCodeError("Il codice fiscale non è valido");
      return;
    }

    if (!consentGranted) {
      setConsentError(
        "Per iniziare la visita è necessario confermare il consenso del paziente.",
      );
      return;
    }

    mutate(
      {
        email: email.trim(),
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
            <label
              htmlFor="email"
              className="text-sm font-semibold text-primary"
            >
              Email del paziente
            </label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              required
              placeholder="paziente@email.com"
              className="mt-2"
              aria-invalid={!!emailError}
            />
            {emailError && (
              <p className="mt-2 text-sm text-destructive">{emailError}</p>
            )}
          </div>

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
                Confermo che il paziente ha espresso il consenso all'utilizzo di
                ScribeAId per supportare la visita in corso.
              </label>
            </div>
            {consentError && (
              <p className="text-sm text-destructive">{consentError}</p>
            )}
          </div>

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
                  <div className="space-y-2">
                    <label
                      htmlFor="codiceFiscale"
                      className="text-sm font-medium text-muted-foreground"
                    >
                      Codice Fiscale (opzionale)
                    </label>
                    <Input
                      id="codiceFiscale"
                      value={codiceFiscale}
                      onChange={(e) => handleFiscalCodeChange(e.target.value)}
                      className="uppercase tracking-[0.2em]"
                      aria-invalid={!!fiscalCodeError}
                    />
                    {fiscalCodeError && (
                      <p className="text-sm text-destructive">
                        {fiscalCodeError}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Se fornito, i dati anagrafici verranno estratti
                      automaticamente
                    </p>
                  </div>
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
