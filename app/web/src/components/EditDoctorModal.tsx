import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { useEditCurrentDoctor } from "@/lib/mutations/edit-current-doctor";
import { Button } from "./ui/button";
import type { DoctorData } from "shared-types";

export function EditDoctorModal({
  open,
  onOpenChange,
  doctor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctor?: DoctorData;
}) {
  const [name, setName] = useState(doctor?.name || "");
  const [lastName, setLastName] = useState(doctor?.surname || "");
  const [specialization, setSpecialization] = useState(doctor?.specialty || "");

  const { mutate: updateDoctor, error } = useEditCurrentDoctor();

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    // Handle form submission logic here
    updateDoctor(
      { name, surname: lastName, specialty: specialization },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <h2 className="text-lg font-medium">Anagrafica Dottore</h2>
          <p>Compila i campi per completare la tua anagrafica</p>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Nome</Label>
            <Input
              id="name"
              name="name"
              required
              onChange={(e) => setName(e.target.value)}
              placeholder="Eric"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="surname">Cognome</Label>
            <Input
              id="name"
              name="name"
              required
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Topol"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="specialization">Specializzazione</Label>
            <Input
              id="specialization"
              name="specialization"
              required
              onChange={(e) => setSpecialization(e.target.value)}
              placeholder="Medicina Generale"
            />
          </div>
          {error && <p className="text-red-500">{error.message}</p>}
          <DialogFooter>
            <Button type="submit" className="btn btn-primary w-full">
              Salva
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
