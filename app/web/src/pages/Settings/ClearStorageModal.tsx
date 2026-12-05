import { useState } from "react";
import { deleteAllData, isServerStorage } from "shared-browser";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ClearStorageModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const deleteAndReload = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await deleteAllData();
      window.location.href = "/";
    } catch {
      console.error("Could not delete the data");
      setFailed(true);
      setDeleting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !deleting && onOpenChange(next)}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Elimina tutti i dati</DialogTitle>
          <DialogDescription>
            {isServerStorage()
              ? "Verranno eliminati definitivamente, per il tuo account, visite, pazienti, referti, template, impostazioni e profilo, su tutti i dispositivi."
              : "Verranno eliminati definitivamente visite, pazienti, referti, template e impostazioni salvati in questo browser."}{" "}
            L'operazione non può essere annullata.
          </DialogDescription>
        </DialogHeader>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            Eliminazione non riuscita: nessun dato è stato cancellato dal
            server. Riprova.
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={deleting}
            onClick={() => onOpenChange(false)}
          >
            Annulla
          </Button>
          <Button
            variant="destructive"
            disabled={deleting}
            onClick={deleteAndReload}
          >
            {deleting ? "Eliminazione in corso…" : "Elimina definitivamente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
