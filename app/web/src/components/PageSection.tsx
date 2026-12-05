import type { ReactNode } from "react";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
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

// react-error-boundary types the caught value as unknown, since a throw can
// carry anything, so narrow before reading Error fields.
function fallbackRenderer({ error }: FallbackProps) {
  let message = "Si è verificato un errore.";
  if (import.meta.env.DEV && error instanceof Error) {
    message = error.message;
    if (error.cause) {
      message += `: ${JSON.stringify(error.cause)}`;
    }
  }
  return <p className="text-red-500">{message}</p>;
}
