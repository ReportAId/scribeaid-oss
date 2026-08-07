type RuntimeLocation = {
  protocol: string;
  host: string;
};

const LOCAL_API_URL = "http://localhost:8099";
const LOCAL_WEBSOCKET_URL = "ws://localhost:8099";

function getRuntimeLocation(): RuntimeLocation | null {
  if (typeof window === "undefined") return null;
  return window.location;
}

export function resolveApiBaseUrl(
  configuredUrl = __API_URL__,
  location = getRuntimeLocation(),
): string {
  if (configuredUrl) return configuredUrl;
  if (!location || location.protocol === "file:") return LOCAL_API_URL;
  return "/api";
}

export function resolveWebSocketBaseUrl(
  configuredUrl = __WEBSOCKET_URL__,
  location = getRuntimeLocation(),
): string {
  if (configuredUrl) return configuredUrl;
  if (!location || location.protocol === "file:") {
    return LOCAL_WEBSOCKET_URL;
  }

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.host}/ws`;
}
