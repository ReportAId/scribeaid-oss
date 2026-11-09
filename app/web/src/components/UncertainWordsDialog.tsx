import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Asks for confirmation before a report with "[?]" leaves the app. */
export function UncertainWordsDialog({
  count,
  action,
  onConfirm,
  onCancel,
}: {
  /** Number of "[?]" found; the dialog is open when > 0. */
  count: number;
  /** What happens on confirm, e.g. "Stampa" or "Copia". */
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={count > 0} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {count === 1
              ? "C'è una parola da verificare"
              : `Ci sono ${count} parole da verificare`}
          </DialogTitle>
          <DialogDescription>
            Le parti segnate con [?] non erano chiare nella registrazione (per
            esempio un farmaco, una dose o un numero). Controllale e correggile
            nel referto prima di usarlo.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Torna al referto
          </Button>
          <Button onClick={onConfirm}>{action} comunque</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
