import type { ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { Card, CardContent } from "./ui/card";

export function PageSection({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardContent>
        <ErrorBoundary fallbackRender={fallbackRenderer}>
          {children}
        </ErrorBoundary>
      </CardContent>
    </Card>
  );
}

function fallbackRenderer({ error }: { error: Error }) {
  let message = "Si è verificato un errore.";
  if (import.meta.env.DEV) {
    message = error.message;
    if (error.cause) {
      message += `: ${JSON.stringify(error.cause)}`;
    }
  }
  return <p className="text-red-500">{message}</p>;
}
