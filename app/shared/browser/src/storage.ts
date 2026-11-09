/**
 * Pick the repository for the configured data storage (`DATA_STORAGE` at build
 * time): the backend's /api/v1, or the browser's localStorage. Every entity
 * switches together, so data never ends up split between the two.
 */
export function chooseRepository<T>(local: () => T, server: () => T): T {
  return __DATA_STORAGE__ === "server" ? server() : local();
}
