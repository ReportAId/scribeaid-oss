import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useVisitList } from "@/lib/queries/visit-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type DateRange } from "react-day-picker";
import { VisitsTable } from "./VisitsTable";
import {
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { VisitListFilters } from "shared-types";
import { debounce } from "radash";
import { DateRangePicker } from "@/components/ui/date-range-picker";

export function VisitsView() {
  const [filters, setFilters] = useState<VisitListFilters>({});
  const { data: visitList, isLoading } = useVisitList(filters);
  const [resetTimes, setResetTimes] = useState(0);

  return (
    <Card>
      <CardHeader>
        <h3 className="text-xl sm:text-2xl font-semibold mb-4">
          Visite Recenti
        </h3>
        <div className="w-full flex flex-col sm:flex-row gap-2 sm:gap-3">
          <SearchInput
            key={`search-${resetTimes}`}
            filters={filters}
            setFilters={setFilters}
          />
          <DateInput
            key={`date-${resetTimes}`}
            filters={filters}
            setFilters={setFilters}
          />
          <FilterReset
            filters={filters}
            resetTimes={resetTimes}
            setFilters={setFilters}
            setResetTimes={setResetTimes}
          />
        </div>
      </CardHeader>
      <CardContent>
        <VisitsTable data={visitList} isLoading={isLoading} />
      </CardContent>
    </Card>
  );
}

function SearchInput({
  filters,
  setFilters,
}: {
  filters: VisitListFilters;
  setFilters: Dispatch<SetStateAction<VisitListFilters>>;
}) {
  const [value, setValue] = useState(filters.search ?? "");

  const updateFilters = useMemo(
    () =>
      debounce(
        {
          delay: 500,
        },
        (nextValue: string) => {
          setFilters((filters) => ({
            ...filters,
            search: nextValue || undefined,
          }));
        },
      ),
    [setFilters],
  );

  return (
    <Input
      placeholder="Cerca per nome o codice fiscale"
      value={value}
      onChange={(e) => {
        const nextValue = e.target.value;
        setValue(nextValue);
        updateFilters(nextValue);
      }}
      className="w-full sm:w-56"
    />
  );
}

function DateInput({
  filters,
  setFilters,
}: {
  filters: VisitListFilters;
  setFilters: Dispatch<SetStateAction<VisitListFilters>>;
}) {
  const [value, setValue] = useState<DateRange | undefined>({
    from: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
    to: filters.dateTo ? new Date(filters.dateTo) : undefined,
  });

  const onChange = useCallback(
    (dateRange: DateRange | undefined) => {
      setValue(dateRange);
      const dateFrom = dateRange?.from
        ? dateRange.from.toISOString()
        : undefined;
      const dateTo = dateRange?.to ? dateRange.to.toISOString() : undefined;
      setFilters((filters) => ({
        ...filters,
        dateFrom: dateFrom,
        dateTo: dateTo,
      }));
    },
    [setFilters],
  );

  return <DateRangePicker value={value} onChange={onChange} />;
}

function FilterReset({
  filters,
  resetTimes,
  setFilters,
  setResetTimes,
}: {
  filters: VisitListFilters;
  resetTimes: number;
  setFilters: (filters: VisitListFilters) => void;
  setResetTimes: (times: number) => void;
}) {
  let isDisabled = true;
  if (filters.search || filters.dateFrom || filters.dateTo) {
    isDisabled = false;
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isDisabled}
      onClick={() => {
        setFilters({});
        setResetTimes(resetTimes + 1);
      }}
    >
      Reset filtri
    </Button>
  );
}
