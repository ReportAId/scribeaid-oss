import { Link, useLocation } from "react-router";
import { Button } from "./ui/button";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PageShell({
  children,
  menu,
}: {
  children: ReactNode;
  menu?: ReactNode | ReactNode[];
}) {
  return (
    <div className="space-y-4">
      <div className="w-full mb-4 flex flex-wrap justify-between items-center gap-2 print:hidden">
        <GoBack />
        <div className="flex gap-2 items-center">{menu}</div>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function GoBack() {
  const location = useLocation();
  if (location.pathname === "/" || location.pathname === "/dashboard") {
    return null;
  }

  return (
    <Button asChild variant="ghost">
      <Link to="/">
        <ChevronLeft aria-hidden />
        <span>Torna Indietro</span>
      </Link>
    </Button>
  );
}
