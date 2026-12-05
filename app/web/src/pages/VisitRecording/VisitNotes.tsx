import { useTemplateByVisit } from "@/lib/queries/template-by-visit";
import { cn, getApi } from "@/lib/utils";
import { debounce } from "radash";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import type {
  TemplateSection,
  VisitNotes as VisitNotesType,
} from "shared-types";

export function VisitNotes({
  visitId,
  locked,
  initialNotes,
}: {
  visitId: string;
  locked?: boolean;
  initialNotes?: string | null;
}) {
  const { data: template } = useTemplateByVisit(visitId);
  const [doctorNotes, setDoctorNotes] = useState<VisitNotesType>([]);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const hasHydratedRef = useRef(false);

  const sortedSections = useMemo(() => {
    if (!template) return [];
    return [...template.sections].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0),
    );
  }, [template]);

  const parsedInitialNotes = useMemo(
    () => parseNotes(initialNotes),
    [initialNotes],
  );

  useEffect(() => {
    if (sortedSections.length === 0) return;

    setDoctorNotes((prev) => {
      if (prev.length === sortedSections.length) {
        return prev;
      }

      const baseMap =
        prev.length > 0
          ? new Map(prev.map((note) => [note.title ?? "", note.content]))
          : parsedInitialNotes;

      const nextNotes = sortedSections.map((section) => {
        const title = section.title ?? "";
        const content = baseMap.get(title) ?? "";
        return {
          title,
          content,
        };
      });

      setOpenSections((prevOpen) => {
        const keys = sortedSections.map((section, index) =>
          getSectionKey(section, index),
        );
        let changed = false;
        const nextOpen = { ...prevOpen };

        keys.forEach((key, index) => {
          if (!(key in nextOpen)) {
            const note = nextNotes[index];
            const hasContent = note?.content.trim().length > 0;
            nextOpen[key] = hasContent;
            changed = true;
          }
        });

        Object.keys(nextOpen).forEach((key) => {
          if (!keys.includes(key)) {
            delete nextOpen[key];
            changed = true;
          }
        });

        return changed ? nextOpen : prevOpen;
      });

      return nextNotes;
    });
  }, [parsedInitialNotes, sortedSections]);

  useEffect(() => {
    if (doctorNotes.length === 0) return;
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }

    const saveNotes = debounce({ delay: 1000 }, () =>
      getApi().updateVisitNotes(visitId, doctorNotes),
    );
    saveNotes();
    return () => {
      saveNotes.cancel();
    };
  }, [doctorNotes, visitId]);

  if (!template) {
    return (
      <p className="text-sm text-muted-foreground">
        Nessun template disponibile
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p>Note della Visita</p>
      <div className="flex flex-col gap-6">
        {sortedSections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nessuna sezione disponibile
          </p>
        ) : (
          sortedSections.map((section, index) => {
            const note = doctorNotes[index];
            const content = note?.content ?? "";
            const sectionKey = getSectionKey(section, index);
            const isOpen = openSections[sectionKey] ?? false;
            const previewText = content.trim();
            const preview =
              previewText.length > 0 ? truncate(previewText, 80) : "Vuota";

            return (
              <Collapsible
                key={sectionKey}
                open={isOpen}
                onOpenChange={(open) =>
                  setOpenSections((prevState) => ({
                    ...prevState,
                    [sectionKey]: open,
                  }))
                }
                className="flex flex-col gap-2"
              >
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between rounded-md border bg-muted px-3 py-2 text-left transition hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <span className="flex flex-col">
                      <span className="text-sm font-medium">
                        {section.title || `Sezione ${index + 1}`}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {preview}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 transition-transform",
                        isOpen ? "rotate-180" : "rotate-0",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <textarea
                    className="w-full rounded-md border bg-muted p-2"
                    placeholder="Inserisci le tue note qui..."
                    rows={6}
                    readOnly={locked}
                    value={content}
                    onChange={(e) =>
                      setDoctorNotes((prevNotes) => {
                        const newNotes = [...prevNotes];
                        newNotes[index] = {
                          title: section.title ?? "",
                          content: e.target.value,
                        };
                        return newNotes;
                      })
                    }
                  />
                </CollapsibleContent>
              </Collapsible>
            );
          })
        )}
      </div>
    </div>
  );
}

function getSectionKey(section: TemplateSection, index: number) {
  return section.id ?? `${section.title ?? "section"}-${index}`;
}

function parseNotes(notes?: string | null) {
  const map = new Map<string, string>();
  if (!notes) return map;

  const blocks = notes
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  for (const block of blocks) {
    const [header, ...rest] = block.split("\n");
    if (!header || !header.startsWith("# ")) continue;
    const title = header.slice(2);
    const content = rest.join("\n").trim();
    map.set(title, content);
  }
  return map;
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  const ellipsis = "...";
  if (maxLength <= ellipsis.length) {
    return ellipsis.slice(0, maxLength);
  }
  return `${value.slice(0, maxLength - ellipsis.length)}${ellipsis}`;
}
