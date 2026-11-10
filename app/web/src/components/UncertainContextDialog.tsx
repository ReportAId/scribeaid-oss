import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { findUncertainContexts, type Excerpt } from "@/lib/uncertain";

function Highlighted({ excerpt }: { excerpt: Excerpt }) {
  return (
    <span className="whitespace-pre-wrap">
      {excerpt.before}
      <mark className="rounded bg-amber-200 px-0.5 text-amber-950">
        {excerpt.match}
      </mark>
      {excerpt.after}
    </span>
  );
}

/** Shows, for each "[?]" of a section, where it seems to come from in the transcript. */
export function UncertainContextDialog({
  open,
  onOpenChange,
  title,
  content,
  transcription,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  content: string;
  transcription: string | null | undefined;
}) {
  const contexts = open ? findUncertainContexts(content, transcription) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Da verificare: {title}</DialogTitle>
          <DialogDescription>
            Le parti segnate con [?] non erano chiare nella registrazione. Qui
            sotto il punto corrispondente della trascrizione, quando è stato
            trovato: correggi il referto se serve.
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-4">
          {contexts.map((context, index) => (
            <li
              key={index}
              className="flex flex-col gap-2 rounded-md border p-3"
            >
              <div className="text-sm">
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Nel referto
                </p>
                <Highlighted excerpt={context.report} />
              </div>
              <div className="text-sm">
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Nella trascrizione
                </p>
                {context.transcript ? (
                  <Highlighted excerpt={context.transcript} />
                ) : (
                  <span className="text-muted-foreground">
                    Punto non trovato: controlla la scheda Trascrizione.
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
