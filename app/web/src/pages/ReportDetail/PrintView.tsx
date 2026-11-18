import { it } from "date-fns/locale";
import { format } from "date-fns";
import { useReportPrint } from "@/lib/queries/report-print";
import { useReportHeader } from "@/lib/queries/report-header";
import { useCurrentDoctor } from "@/lib/queries/current-doctor";
import { Fragment, type ComponentProps, type ReactNode } from "react";
// v9 deprecates the React code in the package root in favour of this subpath.
import Markdown, { type MarkdownToJSX } from "markdown-to-jsx/react";
import { cn } from "@/lib/utils";

const MISSING = "Non disponibile";

/** The report as printed or saved to PDF: an A4 page with the header on top. */
export function PrintView({ reportId }: { reportId: string }) {
  const { data: print, isLoading } = useReportPrint(reportId);
  const { header, logo } = useReportHeader();
  const { data: doctor } = useCurrentDoctor();
  if (isLoading) {
    return <p>Caricamento in corso...</p>;
  }
  if (!print) {
    return <p>Dati non disponibili.</p>;
  }

  const { patient, report, visit } = print;
  const patientName =
    [patient?.name, patient?.surname].filter(Boolean).join(" ") || MISSING;
  const birthDate = patient?.birthDate
    ? format(new Date(patient.birthDate), "d MMMM yyyy", { locale: it })
    : MISSING;
  const visitDate = visit
    ? format(new Date(visit.createdAt), "d MMMM yyyy, HH:mm", { locale: it })
    : MISSING;
  const doctorName = [doctor?.name, doctor?.surname].filter(Boolean).join(" ");

  return (
    <article className="text-[10.5pt] leading-relaxed text-neutral-900">
      {/* A4 with room for the browser's own page header and footer. */}
      <style>{`@page { size: A4; margin: 16mm 16mm 18mm; }`}</style>

      {(header || logo) && (
        <header className="mb-6 flex items-center gap-5 border-b-2 border-neutral-800 pb-3">
          {logo && (
            <img
              src={logo}
              alt=""
              className="max-h-[20mm] max-w-[60mm] object-contain"
            />
          )}
          {header && (
            <p className="whitespace-pre-line text-[9.5pt] leading-snug first-line:text-[12pt] first-line:font-bold">
              {header}
            </p>
          )}
        </header>
      )}

      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h1 className="font-heading text-[15pt] font-bold tracking-wide uppercase">
          Referto di visita
        </h1>
        <p className="text-[9.5pt] text-neutral-600">{visitDate}</p>
      </div>

      <section className="mb-6 break-inside-avoid rounded-md border border-neutral-300 px-4 py-3">
        <dl className="grid grid-cols-3 gap-x-6 gap-y-2">
          <Field term="Paziente" def={patientName} />
          <Field term="Codice fiscale" def={patient?.fiscalCode || MISSING} />
          <Field term="Data di nascita" def={birthDate} />
          <Field
            className="col-span-3"
            term="Patologie pregresse"
            def={patient?.pathologies?.length ? patient.pathologies : MISSING}
          />
          <Field
            className="col-span-3"
            term="Riassunto"
            def={patient?.summary || MISSING}
          />
        </dl>
      </section>

      {report.sections.map((section) => (
        <section key={section.id} className="mb-5">
          <h2 className="mb-1 border-b border-neutral-300 pb-0.5 text-[9pt] font-bold tracking-wider text-neutral-700 uppercase break-after-avoid">
            {section.title}
          </h2>
          <Text value={section.content || MISSING} />
        </section>
      ))}

      {doctorName && (
        <footer className="mt-12 flex justify-end break-inside-avoid">
          <div className="w-64 text-center text-[9.5pt]">
            <div className="mb-1 h-12 border-b border-neutral-500" />
            <p className="font-bold">{doctorName}</p>
            {doctor?.specialty && (
              <p className="text-neutral-600">{doctor.specialty}</p>
            )}
          </div>
        </footer>
      )}
    </article>
  );
}

function Field({
  term,
  def,
  className,
}: {
  term: string;
  def: string | string[];
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-[8pt] font-bold tracking-wider text-neutral-500 uppercase">
        {term}
      </dt>
      <dd>
        {Array.isArray(def) ? (
          <ul>
            {def.map((item, i) => (
              <ListItem key={i}>{item}</ListItem>
            ))}
          </ul>
        ) : (
          <Text value={def} />
        )}
      </dd>
    </div>
  );
}

const markdownOptions: MarkdownToJSX.Options = {
  wrapper: Fragment,
  overrides: {
    li({ children, ...props }: { children: ReactNode }) {
      return <ListItem {...props}>{children}</ListItem>;
    },
    p({ children, ...props }: { children: ReactNode }) {
      return (
        <p className="mb-1.5 last:mb-0" {...props}>
          {children}
        </p>
      );
    },
  },
};

function Text({ value }: { value: string }) {
  return <Markdown options={markdownOptions}>{value}</Markdown>;
}

function ListItem({ children, className, ...rest }: ComponentProps<"li">) {
  return (
    <li className={cn("list-disc list-inside", className)} {...rest}>
      {children}
    </li>
  );
}
