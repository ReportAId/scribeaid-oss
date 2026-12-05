import { Select, SelectTrigger, SelectValue } from "@/components/ui/select";

export function FilterSkeleton({ label }: { label: string }) {
  return (
    <div>
      <label className="text-sm font-medium mb-1 block">{label}</label>
      <Select disabled>
        <SelectTrigger className="w-full bg-white animate-pulse">
          <SelectValue placeholder="Loading..." />
        </SelectTrigger>
      </Select>
    </div>
  );
}
