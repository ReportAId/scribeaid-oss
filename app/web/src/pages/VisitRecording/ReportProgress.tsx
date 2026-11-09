import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ReportProgressState = {
  phase: "closing" | "recovering" | "writing";
  /** The whole-visit backup was used to rebuild the transcript. */
  recovered: boolean;
  /** When the report request started (writing phase). */
  writingSince?: number;
  /** Expected seconds for the report, from the transcript length. */
  estimateSeconds?: number;
};

function describeEstimate(seconds: number) {
  if (seconds < 50) return "di solito meno di un minuto";
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1
    ? "di solito circa un minuto"
    : `di solito fino a ${minutes} minuti`;
}

function formatElapsed(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function useElapsedSeconds(since?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === undefined) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [since]);
  return since === undefined
    ? 0
    : Math.max(0, Math.floor((now - since) / 1000));
}

function Step({
  status,
  children,
}: {
  status: "pending" | "active" | "done";
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-2 text-sm",
        status === "pending" && "text-muted-foreground",
      )}
    >
      {status === "done" ? (
        <Check className="mt-0.5 size-4 shrink-0 text-green-600" />
      ) : status === "active" ? (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
      ) : (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-muted-foreground/40 mx-1" />
      )}
      <span>{children}</span>
    </li>
  );
}

/** What is happening between Stop and the finished report. */
export function ReportProgress({ state }: { state: ReportProgressState }) {
  const elapsed = useElapsedSeconds(state.writingSince);
  const estimate = state.estimateSeconds ?? 0;
  const writing = state.phase === "writing";
  const slow = writing && estimate > 0 && elapsed > estimate * 1.5;

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-2">
        <Step status={state.phase === "closing" ? "active" : "done"}>
          {state.phase === "closing"
            ? "Chiusura della trascrizione…"
            : "Trascrizione completata"}
        </Step>
        {(state.phase === "recovering" || state.recovered) && (
          <Step status={state.phase === "recovering" ? "active" : "done"}>
            {state.phase === "recovering"
              ? "La trascrizione in tempo reale ha avuto problemi: recupero dalla registrazione completa…"
              : "Trascrizione recuperata dalla registrazione completa"}
          </Step>
        )}
        <Step status={writing ? "active" : "pending"}>
          Scrittura del referto
          {writing && (
            <span className="block text-muted-foreground">
              <span className="font-mono tabular-nums">
                {formatElapsed(elapsed)}
              </span>
              {estimate > 0 && ` · ${describeEstimate(estimate)}`}
            </span>
          )}
        </Step>
      </ol>
      {slow && (
        <p className="text-sm text-amber-700">
          Ci sta mettendo più del solito. Attendi ancora qualche istante.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {writing
          ? "La trascrizione è salvata: se qualcosa va storto potrai riprovare senza registrare di nuovo. "
          : ""}
        Non chiudere questa pagina finché il referto non è pronto.
      </p>
    </div>
  );
}
