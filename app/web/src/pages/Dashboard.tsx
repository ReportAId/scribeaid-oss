import { useCurrentDoctor } from "@/lib/queries/current-doctor";
import { usePatientList } from "@/lib/queries/patient-list";
import { useAllVisits } from "@/lib/queries/visit-all";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { NewVisitModal } from "@/pages/Dashboard/NewVisitModal";
import { VisitsView } from "@/pages/Dashboard/VisitsView";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import type { DoctorData } from "shared-types";

export default function Dashboard() {
  const { data: doctor } = useCurrentDoctor();
  if (!doctor) return null;

  return (
    <PageShell>
      <Greeting doctor={doctor} />
      <div className="grid grid-cols-1 md:grid-cols-3 items-stretch gap-4 md:gap-6">
        <div className="h-full">
          <NewVisitSection />
        </div>
        <DashboardOverview className="md:col-span-2" />
      </div>
      <VisitsView />
    </PageShell>
  );
}

function Greeting({ doctor }: { doctor: DoctorData }) {
  // Hooks must run before any early return, or the hook order changes between
  // renders as soon as the doctor record gains or loses a surname.
  const date = useMemo(() => {
    const now = new Date();
    return format(now, "EEEE, d MMMM yyyy", { locale: it });
  }, []);

  const doctorLastName = doctor.surname;
  if (!doctorLastName) return null; // Safety check

  const title = `Buongiorno Dott. ${doctorLastName}`;
  const description = `Il tuo spazio di lavoro per ${date}`;

  return <PageHeader title={title} description={description} />;
}

function NewVisitSection() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsModalOpen(true);
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="relative h-full">
        <Card className="h-full">
          <CardHeader>
            <div className="flex items-center space-x-6">
              <div className="flex-shrink-0">
                <div className="p-4 rounded-full bg-muted-foreground/10 transition-colors duration-200 group-hover:bg-primary/10">
                  <Plus className="h-8 w-8 text-muted-foreground group-hover:text-primary transition-colors duration-200" />
                </div>
              </div>
              <div className="flex-1">
                <CardTitle className="text-xl sm:text-2xl">
                  Inizia Nuova Visita
                </CardTitle>
                <CardDescription className="text-base mt-1">
                  Clicca qui per creare un nuovo referto
                </CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>
        <button
          type="submit"
          className="after:absolute after:inset-0 after:z-10 cursor-pointer"
        />
      </form>

      <NewVisitModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </>
  );
}

function DashboardOverview({ className }: { className?: string }) {
  const {
    data: visits,
    isLoading: visitsLoading,
    isError: visitsError,
  } = useAllVisits();
  const {
    data: patients,
    isLoading: patientsLoading,
    isError: patientsError,
  } = usePatientList();

  const visitCount = visits?.length ?? 0;
  const patientCount = patients?.length ?? 0;

  const visitDisplay = visitsLoading || visitsError ? "–" : String(visitCount);
  const patientDisplay =
    patientsLoading || patientsError ? "–" : String(patientCount);

  return (
    <Card className={cn("flex h-full flex-col", className)}>
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 sm:gap-6 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-xl sm:text-2xl">Panoramica</CardTitle>
          <CardDescription className="text-sm sm:text-base text-muted-foreground">
            Le tue visite e attività recenti
          </CardDescription>
        </div>
        <div className="flex gap-4 sm:gap-6 text-right">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Visite totali</p>
            <p className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {visitDisplay}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Pazienti</p>
            <p className="text-2xl sm:text-3xl font-semibold tracking-tight">
              {patientDisplay}
            </p>
          </div>
        </div>
      </CardHeader>
    </Card>
  );
}
