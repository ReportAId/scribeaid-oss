import { useState } from "react";
import { EditDoctorModal } from "./EditDoctorModal";
import { Header } from "./Header";
import { useCurrentDoctor } from "@/lib/queries/current-doctor";
import type { DoctorData } from "shared-types";

export default function Layout({ children }: { children: React.ReactNode }) {
  const { data: doctor } = useCurrentDoctor();

  return (
    <div className="min-h-screen bg-background print:bg-white">
      <div className="flex flex-col min-h-screen">
        <Header />
        <div className="not-print:container not-print:mx-auto px-3 sm:px-4 py-4 sm:py-8 print:p-0">
          {children}
          {doctor && <SetupModal doctor={doctor} />}
        </div>
      </div>
    </div>
  );
}

function SetupModal({ doctor }: { doctor: DoctorData }) {
  const [doctorSetupOpen, setDoctorSetupOpen] = useState(
    doctor.isDefault === true,
  );

  return (
    <EditDoctorModal
      open={doctorSetupOpen}
      onOpenChange={setDoctorSetupOpen}
      doctor={doctor}
    />
  );
}
