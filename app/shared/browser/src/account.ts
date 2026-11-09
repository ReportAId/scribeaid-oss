import { clearAudioBackup } from "./audio/backup";
import { apiRequest } from "./server-api";
import { isServerStorage } from "./storage";

/**
 * Permanently delete the doctor's data: on the server (the whole account,
 * see DELETE /api/v1/account) when data is stored there, then whatever this
 * browser keeps (localStorage, the audio backup).
 */
export async function deleteAllData(): Promise<void> {
  if (isServerStorage()) {
    await apiRequest("DELETE", "/account", { query: { confirm: "true" } });
  }
  await clearAudioBackup().catch(() => {});
  localStorage.clear();
}
