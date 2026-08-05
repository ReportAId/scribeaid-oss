import { useEffect, useRef } from "react";

async function clearCookieAndRedirect(signal?: AbortSignal) {
  document.cookie = "";
  try {
    const res = await fetch(window.location.origin, {
      method: "GET",
      redirect: "manual",
      signal,
    });
    if (res.status === 302) {
      window.location.href = res.headers.get("Location") || "/";
      return;
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      return;
    }
  }
  window.location.href = "/";
}

export default function Logout() {
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    clearCookieAndRedirect(controller.signal);
    controllerRef.current = controller;
    return () => {
      controller.abort();
    };
  }, []);

  return <p>Log out in corso...</p>;
}
