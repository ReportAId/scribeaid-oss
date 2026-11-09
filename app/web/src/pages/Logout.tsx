import { useEffect } from "react";
import { clearAudioBackup, isServerStorage } from "shared-browser";

// The login proxy owns the session cookie (HttpOnly, so the page cannot clear
// it). oauth2-proxy ends the session at this path and then redirects to `rd`.
const SIGN_OUT_URL = "/oauth2/sign_out?rd=%2F";

async function logout() {
  if (isServerStorage()) {
    // Shared workstations: leave nothing of this doctor in the browser.
    // Clinical data is on the server; only caches and the audio backup are here.
    await clearAudioBackup().catch(() => {});
    localStorage.clear();
    window.location.replace(SIGN_OUT_URL);
  } else {
    // Local (demo) mode has no login and keeps its data in this browser.
    window.location.replace("/");
  }
}

export default function Logout() {
  useEffect(() => {
    void logout();
  }, []);

  return <p>Log out in corso...</p>;
}
