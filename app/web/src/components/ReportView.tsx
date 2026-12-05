import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ReportData, ReportSection } from "shared-types";
import { Button } from "./ui/button";
import {
  Clipboard,
  ClipboardCheck,
  Edit,
  Save,
  ChevronDown,
} from "lucide-react";
import { useEditReportSection } from "@/lib/mutations/edit-report-section";
import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { UncertainWordsDialog } from "./UncertainWordsDialog";
import { countUncertain } from "@/lib/uncertain";
import { UncertainContextDialog } from "./UncertainContextDialog";
import { useAutosave, type SaveState } from "@/lib/report-autosave";

export function ReportView({
  report,
  editable,
  transcription,
}: {
  report: ReportData;
  editable?: boolean;
  transcription?: string | null;
}) {
  const sections = Array.isArray(report.sections) ? [...report.sections] : [];

  const sortedSections = sections.sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0),
  );

  if (editable) {
    throw new Error("Editing not implemented yet");
  }

  return (
    <div className="flex flex-col gap-4">
      <p>Referto</p>
      <div className="flex flex-col gap-6">
        {sortedSections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nessuna sezione disponibile
          </p>
        ) : (
          sortedSections.map((section) => (
            <ReportSection
              key={section.id}
              section={section}
              reportId={report.id}
              transcription={transcription}
            />
          ))
        )}
      </div>
    </div>
  );
}

function ReportSection({
  section,
  reportId,
  transcription,
}: {
  section: ReportSection;
  reportId: string;
  transcription?: string | null;
}) {
  const [showUncertain, setShowUncertain] = useState(false);
  const initialContent = section.content ?? "";
  const [content, setContent] = useState(initialContent);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isOpen, setIsOpen] = useState(() => initialContent.trim().length > 0);

  const copyTimeoutRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const { mutateAsync } = useEditReportSection();
  const { state: saveState, flush } = useAutosave(
    content,
    initialContent,
    (value) => mutateAsync({ reportId, sectionId: section.id, content: value }),
  );

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const saveContent = () => {
    void flush();
    setEditing(false);
  };

  const onEditOrSave = () => {
    if (editing) {
      saveContent();
    } else {
      flushSync(() => {
        setEditing(true);
        setIsOpen(true);
      });
      textareaRef.current?.focus();
    }
  };

  const [confirmCopy, setConfirmCopy] = useState(0);
  const uncertain = countUncertain(content);

  const onCopy = () => {
    if (uncertain > 0) setConfirmCopy(uncertain);
    else copyToClipboard();
  };

  const copyToClipboard = () => {
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    navigator.clipboard
      .writeText(content)
      .then(() => {
        setCopied(true);
        copyTimeoutRef.current = setTimeout(() => {
          setCopied(false);
          copyTimeoutRef.current = null;
        }, 2000) as unknown as number;
      })
      .catch(() => {
        console.error("Could not copy report section text");
      });
  };

  const doubleClickEdit = (e: React.MouseEvent) => {
    if (e.detail === 2 && !editing) {
      flushSync(() => {
        setEditing(true);
        setIsOpen(true);
      });
      textareaRef.current?.focus();
    }
  };

  const blurSave = () => saveContent();

  const previewText = content.trim();
  const preview = previewText.length > 0 ? truncate(previewText, 80) : "Vuota";

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="flex flex-col gap-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between rounded-md border bg-muted px-3 py-2 text-left transition hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="flex flex-col">
                <span className="text-sm font-medium">
                  {section.title || "Sezione"}
                </span>
                <span className="text-xs text-muted-foreground">{preview}</span>
              </span>
              <ChevronDown
                className={cn(
                  "ml-2 h-4 w-4 shrink-0 transition-transform",
                  isOpen ? "rotate-180" : "rotate-0",
                )}
                aria-hidden="true"
              />
            </button>
          </CollapsibleTrigger>
        </div>
        <div className="flex items-center gap-2">
          <SaveStatus state={saveState} onRetry={() => void flush()} />
          <Button
            variant="outline"
            size="icon"
            onClick={onEditOrSave}
            aria-label={editing ? "Salva" : "Modifica"}
          >
            {editing ? <Save /> : <Edit />}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onCopy}
            aria-label={copied ? "Copiato" : "Copia"}
          >
            {copied ? <ClipboardCheck /> : <Clipboard />}
          </Button>
        </div>
      </div>
      {uncertain > 0 && (
        <button
          type="button"
          onClick={() => setShowUncertain(true)}
          className="w-fit rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-200"
        >
          {uncertain === 1
            ? "1 parola da verificare [?]"
            : `${uncertain} parole da verificare [?]`}{" "}
          · vedi nella trascrizione
        </button>
      )}
      <UncertainContextDialog
        open={showUncertain}
        onOpenChange={setShowUncertain}
        title={section.title || "Sezione"}
        content={content}
        transcription={transcription}
      />
      <UncertainWordsDialog
        count={confirmCopy}
        action="Copia"
        onCancel={() => setConfirmCopy(0)}
        onConfirm={() => {
          setConfirmCopy(0);
          copyToClipboard();
        }}
      />
      <CollapsibleContent className="space-y-2 pt-2">
        <div>
          <textarea
            ref={textareaRef}
            className={cn(
              "h-48 w-full resize-none rounded-md border bg-muted p-2 pb-10",
              !editing && "focus-visible:ring-none focus-visible:outline-none",
            )}
            placeholder="Nessun contenuto disponibile"
            readOnly={!editing}
            onChange={(e) => setContent(e.target.value)}
            onBlur={blurSave}
            onMouseDown={doubleClickEdit}
            value={content}
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  const ellipsis = "...";
  if (maxLength <= ellipsis.length) {
    return ellipsis.slice(0, maxLength);
  }
  return `${value.slice(0, maxLength - ellipsis.length)}${ellipsis}`;
}

function SaveStatus({
  state,
  onRetry,
}: {
  state: SaveState;
  onRetry: () => void;
}) {
  if (state === "idle") return null;
  if (state === "error") {
    return (
      <span role="alert" className="text-xs text-destructive">
        Non salvato.{" "}
        <button type="button" className="underline" onClick={onRetry}>
          Riprova
        </button>
      </span>
    );
  }
  return (
    <span role="status" className="text-xs text-muted-foreground">
      {state === "saving" ? "Salvataggio…" : "✓ Salvato"}
    </span>
  );
}
