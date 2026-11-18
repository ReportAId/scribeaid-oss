import { it } from "date-fns/locale";
import { format } from "date-fns";
import { useReportPrint } from "@/lib/queries/report-print";
import { useAppConfig } from "@/lib/queries/app-config";
import { Fragment, type ComponentProps, type ReactNode } from "react";
// v9 deprecates the React code in the package root in favour of this subpath.
import Markdown, { type MarkdownToJSX } from "markdown-to-jsx/react";
import { cn } from "@/lib/utils";

export function PrintView({ reportId }: { reportId: string }) {
  const { data: print, isLoading } = useReportPrint(reportId);
  const header = useAppConfig().data?.reportHeader.trim();
  if (isLoading) {
    return <p>Caricamento in corso...</p>;
  }
  if (!print) {
    return <p>Dati non disponibili.</p>;
  }

  const { patient, report, visit } = print;

  let patientBDay: React.ReactNode,
    patientName,
    patientFC,
    patientPathologies,
    patientSummary = "Non disponibile";

  if (patient) {
    patientBDay = patient.birthDate
      ? format(new Date(patient.birthDate), "PP", { locale: it })
      : "Non disponibile";
    patientName =
      [patient.name, patient.surname].filter(Boolean).join(" ") ||
      "Non disponibile";
    patientFC = patient.fiscalCode || "Non disponibile";
    patientSummary = patient.summary ?? "Non disponibile";

    patientPathologies = "Non disponibile";
    if (patient.pathologies && patient.pathologies.length > 0) {
      patientPathologies = <List items={patient.pathologies} />;
    }
  }

  let visitDate: React.ReactNode;
  if (visit) {
    visitDate = format(new Date(visit.createdAt), "PPpp", { locale: it });
  }

  const reportDefsAndTerms: ReactNode[] = [];
  if (report.sections.length > 0) {
    for (const section of report.sections) {
      reportDefsAndTerms.push(
        <Definition
          key={section.id}
          term={section.title}
          def={section.content || "Non disponibile"}
        />,
      );
    }
  }

  return (
    <>
      {header && (
        <>
          <header className="whitespace-pre-line text-sm">{header}</header>
          <Divider />
        </>
      )}
      <dl>
        <Definition term="Nome" def={patientName} />
        <Definition term="Codice Fiscale" def={patientFC} />
        <Definition term="Data di nascita" def={patientBDay} />
        <Definition term="Patologie Pregresse" def={patientPathologies} />
        <Divider />
        <Definition term="Riassunto" def={patientSummary} />
        <Definition term="Data visita" def={visitDate} />
        {reportDefsAndTerms}
      </dl>
    </>
  );
}

const markdownOptions: MarkdownToJSX.Options = {
  wrapper: Fragment,
  overrides: {
    li({ children, ...props }: { children: ReactNode }) {
      return <ListItem {...props}>{children}</ListItem>;
    },
  },
};

function Definition({ term, def }: { term: string; def: ReactNode }) {
  return (
    <>
      <dt className="font-bold leading-loose text-sm">{term}:</dt>
      <dd className="mb-4 text-sm">
        {typeof def === "string" ? (
          <Markdown options={markdownOptions}>{def}</Markdown>
        ) : (
          def
        )}
      </dd>
    </>
  );
}

function Divider() {
  return <hr className="text-muted-foreground my-4" />;
}

function List({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((item, i) => (
        <ListItem key={i}>{item}</ListItem>
      ))}
    </ul>
  );
}

function ListItem({ children, className, ...rest }: ComponentProps<"li">) {
  return (
    <li className={cn("list-disc list-inside", className)} {...rest}>
      {children}
    </li>
  );
}
