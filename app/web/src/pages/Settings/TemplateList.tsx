import { Button } from "@/components/ui/button";
import { useTemplates } from "@/lib/queries/template-all";
import type { TemplateData } from "shared-types";

export function TemplateList() {
  const { data: templates } = useTemplates();

  return (
    <div className="rounded-lg border">
      {templates?.map((template) => (
        <div
          key={template.id}
          className="p-4 border-b last:border-none flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
        >
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold leading-normal">
              {template.name}
            </h2>
            <p className="text-sm text-gray-600">
              {template.description || "Nessuna descrizione"}
            </p>
            <div className="flex flex-wrap gap-2">
              {template.sections.map((section) => (
                <span
                  key={section.title}
                  className="inline-block bg-gray-200 text-gray-800 text-xs px-2 py-1 rounded"
                >
                  {section.title}
                </span>
              ))}
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <DeleteButton template={template} />
          </div>
        </div>
      ))}
    </div>
  );
}

function DeleteButton({ template: _template }: { template: TemplateData }) {
  return (
    <Button variant="destructive" disabled>
      Elimina
    </Button>
  );
}
