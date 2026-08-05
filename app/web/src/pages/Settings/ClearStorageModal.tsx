import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
  const resetAndReload = () => {
    localStorage.clear();
    window.location.href = "/";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancella Dati</DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p>
            Sei sicuro di voler cancellare tutti i dati? Questa azione non può
            essere annullata.
          </p>
        </div>
        <DialogFooter>
          <Button>Annulla</Button>
          <Button variant="destructive" onClick={resetAndReload}>
            Conferma
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
