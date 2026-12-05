import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useNewTemplate } from "@/lib/mutations/new-template";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  MultiSelect,
  type MultiSelectGroup,
} from "@/components/ui/multi-select";
import { templateSectionsQueryOptions } from "@/lib/queries/template-sections";
import { useQuery } from "@tanstack/react-query";
import { group } from "radash";
import type { TemplateSection } from "shared-types";

export function NewTemplateModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const { mutate, isPending } = useNewTemplate();

  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const { data: templateSections } = useQuery({
    ...templateSectionsQueryOptions(),
    select: (data) => {
      return {
        options: sectionsToOptions(data),
        raw: data,
      };
    },
  });

  const handleClose = () => {
    onOpenChange(false);
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const sections = templateSections.raw.filter((section) =>
      selectedSections.includes(section.id),
    );
    mutate(
      { name, description, sections },
      {
        onSuccess: () => {
          handleClose();
        },
      },
    );
  };

  // Validation
  let canSubmit = name.trim().length > 0;
  if (canSubmit) canSubmit = selectedSections.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Nuovo Modello</DialogTitle>
            <DialogDescription>
              Qui puoi creare un nuovo modello per le visite.
            </DialogDescription>
          </DialogHeader>
          <div className="my-8 flex flex-col gap-6">
            <div className="grid w-full gap-3">
              <Label htmlFor="name">
                <span>Titolo</span>
              </Label>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Visita di controllo"
              />
            </div>
            <div className="grid w-full gap-3">
              <Label htmlFor="description">
                <span>Descrizione (opzionale)</span>
              </Label>
              <Input
                id="description"
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Modello per visite di controllo periodiche"
              />
            </div>
            <div className="grid w-full gap-3">
              <Label htmlFor="sections">
                <span>Sections</span>
              </Label>
              <MultiSelect
                id="sections"
                options={templateSections?.options || []}
                onValueChange={setSelectedSections}
                placeholder="Seleziona le sezioni del modello"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Annulla
            </Button>
            <Button type="submit" disabled={isPending || !canSubmit}>
              Crea Modello
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function sectionsToOptions(sections: TemplateSection[]): MultiSelectGroup[] {
  const grouped = group(sections, (item) => item.group ?? "Generale");
  const options = Object.entries(grouped).map(
    ([groupName, items = []]): MultiSelectGroup => ({
      heading: groupName,
      options: items.map((item) => ({
        value: item.id,
        label: item.title,
      })),
    }),
  );
  return options.filter((group) => group.options.length > 0);
}
