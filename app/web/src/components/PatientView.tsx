import { format } from "date-fns";
import { it } from "date-fns/locale";
import { usePatientByVisit } from "@/lib/queries/patient-by-visit";
import { cn } from "@/lib/utils";
import type { PatientData } from "shared-types";

export function PatientView({ visitId }: { visitId: string }) {
  const { data: patient, isLoading, isError } = usePatientByVisit(visitId);

  if (isLoading) {
    return <p>Caricamento dati paziente...</p>;
  }
  if (isError || !patient) {
    return <p>Errore nel caricamento dei dati paziente.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <p>{patientHeading(patient)}</p>
      <div className="flex flex-col gap-6">
        <InfoBox
          label="Data di nascita"
          value={patientBirthDate(patient)}
          rows={1}
        />
        <InfoBox
          label="Patologie Pregresse"
          value={patientPathologies(patient)}
          rows={3}
        />
        <InfoBox label="Riassunto" value={patientSummary(patient)} rows={3} />
      </div>
    </div>
  );
}

function InfoBox({
  label,
  value,
  cols,
  rows,
  resizable,
}: {
  label: string;
  value?: string | null;
  cols?: number;
  rows?: number;
  resizable?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{label}</p>
      <textarea
        className={cn(
          "w-full p-2 border rounded-md resize-none bg-muted",
          resizable ? "resize" : "resize-none",
        )}
        readOnly
        value={value || "Non disponibile"}
        cols={cols}
        rows={rows}
      />
    </div>
  );
}

function patientHeading(patient: PatientData): string {
  const fullName = patientName(patient);
  const age = patientAge(patient);
  const sex = patientSex(patient);
  const parts = [fullName, sex, age].filter(Boolean);
  if (parts.length === 0) {
    return "Paziente";
  }
  return parts.join(" - ");
}

function patientSex(patient: PatientData): string | null {
  if (patient.sex === "M") return "Maschio";
  if (patient.sex === "F") return "Femmina";
  return null;
}

function patientAge(patient: PatientData): string | null {
  if (!patient.birthDate) return null;
  const birthDate = new Date(patient.birthDate);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < birthDate.getDate())
  ) {
    age--;
  }
  return `${age} anni`;
}

function patientName(patient: PatientData): string | null {
  if (!patient) return null;
  const { name, surname } = patient;
  if (!name && !surname) return null;
  return [name, surname].filter(Boolean).join(" ");
}

function patientBirthDate(patient: PatientData): string | null {
  if (!patient.birthDate) return null;
  const date = new Date(patient.birthDate);
  return format(date, "dd/MM/yyyy", { locale: it });
}

function patientPathologies(patient: PatientData): string | null {
  if (!patient.pathologies || patient.pathologies.length === 0) {
    return "Nessuna patologia segnalata";
  }
  if (patient.pathologies.length === 1) {
    return patient.pathologies[0];
  }
  return patient.pathologies.map((p) => "- " + p).join("\n");
}

function patientSummary(patient: PatientData): string | null {
  if (!patient) return null;
  return (
    patient.summary ||
    "Informazioni cliniche insufficienti per un riassunto significativo."
  );
}
