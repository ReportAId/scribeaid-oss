import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { parseFiscalCode } from "shared-utils";
import { __api } from "@/api";
import type { Api } from "shared-types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function isElectron() {
  return window.electron !== undefined;
}

// Singleton instance of the API (just in case)
let apiInstance: Api | null = null;

export function getApi() {
  if (apiInstance) return apiInstance;
  if (isElectron()) {
    apiInstance = {
      ...__api,
      ...window.api,
    };
  } else {
    apiInstance = {
      ...__api,
    };
  }
  return apiInstance;
}

declare global {
  interface Window {
    /** Exposed for debugging and for the Playwright API suites. */
    getApi: typeof getApi;
    testApi: ReturnType<typeof getApi>;
  }
}

window.getApi = getApi;

export function extractNamesFromFiscalCode(fiscalCode: string) {
  const data = parseFiscalCode(fiscalCode);
  return {
    name: data.name,
    surname: data.surname,
  };
}
