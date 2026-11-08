import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createColumnHelper,
  createPaginatedRowModel,
  flexRender,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from "@tanstack/react-table";
import type { VisitListData } from "shared-types";
import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { useState, type ComponentProps } from "react";

// react-table 9: the core row model is built in; pagination is an explicit feature.
const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

const columnHelper = createColumnHelper<
  typeof features,
  VisitListData[number]
>();
const columns = columnHelper.columns([
  columnHelper.accessor("templateInfo", {
    header: "Tipo Visita",
    cell: (info) => {
      const templateInfo = info.getValue();
      return <VisitTypeCell visitType={templateInfo.name} />;
    },
  }),
  columnHelper.accessor((row) => row.patientInfo, {
    id: "patientInfo",
    header: "Paziente",
    cell: (info) => {
      const patient = info.getValue();
      return <PatientCell patient={patient} />;
    },
  }),
  columnHelper.accessor("createdAt", {
    header: "Data",
    cell: (info) => {
      const date = info.getValue();
      return <VisitDateCell date={date} />;
    },
  }),
  columnHelper.accessor("reportInfo", {
    header: "Azioni",
    cell: (info) => {
      const reportInfo = info.getValue();
      return <ActionCell reportId={reportInfo?.id} />;
    },
  }),
]);

export function VisitsTable({
  data,
  isLoading,
}: {
  data: VisitListData;
  isLoading: boolean;
}) {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 8,
  });

  const table = useTable({
    features,
    data,
    columns,
    onPaginationChange: setPagination,
    state: {
      pagination,
    },
  });

  return (
    <div>
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow key="no-data">
                <TableCell colSpan={columns.length}>
                  {isLoading
                    ? "Caricamento visite..."
                    : "Nessuna visita trovata."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-end space-x-2 py-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

function VisitDateCell({ date }: { date: string }) {
  const formattedDate = new Date(date).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return <span>{formattedDate}</span>;
}

function VisitTypeCell({ visitType }: { visitType: string | null }) {
  return <span>{visitType || "Non specificato"}</span>;
}

function PatientCell({
  patient,
}: {
  patient: VisitListData[number]["patientInfo"];
}) {
  if (!patient) {
    return <span>N/A</span>;
  }
  const { firstName, lastName, email, fiscalCode } = patient;
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  // Show email, fallback to fiscal code for old patients
  const identifier = email || fiscalCode || null;
  return (
    <div>
      <div>{fullName || "N/A"}</div>
      {identifier && (
        <div className="text-sm text-muted-foreground">{identifier}</div>
      )}
    </div>
  );
}

function ActionCell({ reportId }: { reportId?: string | null }) {
  const icon = <ArrowRight />;
  const buttonProps: ComponentProps<typeof Button> = {
    size: "icon",
    variant: "ghost",
  };

  if (reportId) {
    return (
      <Button asChild {...buttonProps}>
        <Link to={`/reports/${reportId}`}>{icon}</Link>
      </Button>
    );
  }

  return (
    <Button disabled {...buttonProps}>
      {icon}
    </Button>
  );
}
