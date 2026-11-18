import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { PageSection } from "@/components/PageSection";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { NewTemplateModal } from "./Settings/NewTemplateModal";
import { TemplateList } from "./Settings/TemplateList";
import { useState } from "react";
import { ClearStorageModal } from "./Settings/ClearStorageModal";
import { VisitSettingsSection } from "./Settings/VisitSettingsSection";
import { ReportHeaderSection } from "./Settings/ReportHeaderSection";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { DoctorData } from "shared-types";
import { useCurrentDoctor } from "@/lib/queries/current-doctor";
import { useEditCurrentDoctor } from "@/lib/mutations/edit-current-doctor";

export default function Settings() {
  return (
    <PageShell>
      <PageHeader
        title="Impostazioni"
        description="Gestisci le configurazioni dell'applicazione"
      />
      <TemplatesSection />
      <VisitSettingsSection />
      <DoctorSection />
      <ReportHeaderSection />
      <StorageSection />
    </PageShell>
  );
}

function TemplatesSection() {
  return (
    <PageSection>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold">Tipi di Visite</h2>
          <p className="text-muted-foreground">
            Gestisci i modelli di referto per personalizzare i tuoi referti
            medici.
          </p>
        </div>
        <NewTemplateButton />
      </div>
      <TemplateList />
    </PageSection>
  );
}

function NewTemplateButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Nuovo Modello
      </Button>
      <NewTemplateModal open={open} onOpenChange={setOpen} />
    </>
  );
}

function StorageSection() {
  const [open, setOpen] = useState(false);
  return (
    <PageSection>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-lg font-bold">Dati</h2>
          <p className="text-muted-foreground">
            Elimina definitivamente tutti i tuoi dati clinici.
          </p>
        </div>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Elimina tutti i dati
        </Button>
      </div>
      <ClearStorageModal open={open} onOpenChange={setOpen} />
    </PageSection>
  );
}

function DoctorSection() {
  const { data: doctor } = useCurrentDoctor();
  return (
    <PageSection>
      <div>
        <h2 className="text-lg font-bold">Informazioni Medico</h2>
      </div>
      {doctor ? <DoctorForm doctor={doctor} /> : <p>Caricamento...</p>}
    </PageSection>
  );
}

function DoctorForm({ doctor }: { doctor: DoctorData }) {
  const [name, setName] = useState(doctor.name);
  const [surname, setSurname] = useState(doctor.surname);
  const [specialty, setSpecialty] = useState(doctor.specialty);
  const {
    mutate: updateDoctor,
    isPending: isUpdating,
    error,
  } = useEditCurrentDoctor();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim() && surname.trim() && specialty.trim()) {
      updateDoctor({
        name: name.trim(),
        surname: surname.trim(),
        specialty: specialty.trim(),
      });
    }
  };

  return (
    <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="doctor-name">Nome del Medico</Label>
          <Input
            id="doctor-name"
            type="text"
            placeholder="Eric"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="doctor-surname">Cognome del Medico</Label>
          <Input
            id="doctor-surname"
            type="text"
            placeholder="Topol"
            value={surname}
            onChange={(e) => setSurname(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="doctor-specialty">Specialità</Label>
          <Input
            id="doctor-specialty"
            type="text"
            placeholder="Cardiologo"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            required
          />
        </div>
        <div className="flex items-end">
          <Button
            type="submit"
            disabled={isUpdating}
            className="w-full sm:w-auto"
          >
            Salva Informazioni
          </Button>
        </div>
      </div>
      {error && (
        <p className="text-red-600 text-sm">
          Si è verificato un errore durante l'aggiornamento delle informazioni
          del medico.
        </p>
      )}
    </form>
  );
}
