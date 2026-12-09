// Reine Hilfsfunktionen für den Supabase-Keep-Alive (kein Netzwerk, einfach testbar).

/** Projektkennung aus https://<ref>.supabase.co (oder null). */
export function parseProjectRef(url) {
  let host;
  try { host = new URL(String(url).trim()).hostname.toLowerCase(); } catch { return null; }
  const m = /^([a-z0-9][a-z0-9-]*)\.supabase\.(?:co|in|red)$/.exec(host);
  return m ? m[1] : null;
}

/** Projektstatus der Management-API -> healthy | paused | starting | failed | unknown. */
export function classifyProjectStatus(status) {
  const s = String(status || "").toUpperCase();
  if (s === "ACTIVE_HEALTHY") return "healthy";
  if (s === "INACTIVE" || s === "PAUSED") return "paused";
  if (s === "INIT_FAILED" || s === "RESTORE_FAILED" || s === "REMOVED" || s === "PAUSE_FAILED") return "failed";
  if (s === "COMING_UP" || s === "RESTORING" || s === "UPGRADING" || s === "RESIZING" || s === "GOING_DOWN" || s === "PAUSING" || s === "ACTIVE_UNHEALTHY") return "starting";
  return "unknown";
}

/** Fehlertext aus Error, Supabase-Fehlerobjekt ({message}) oder String. */
export function errorMessage(e) {
  if (!e) return "unbekannter Fehler";
  if (typeof e === "string") return e;
  const parts = [e.message, e.code && `Code ${e.code}`, e.status && `HTTP ${e.status}`].filter(Boolean);
  return parts.join(", ") || String(e);
}

/** Führt einen Schritt aus, misst die Zeit und fängt Fehler ab. Der Rückgabewert von job (String) wird als Detail übernommen. */
export async function runStep(name, critical, job, now = Date.now) {
  const t0 = now();
  try {
    const detail = await job();
    return {name, critical: !!critical, ok: true, ms: now() - t0, detail: typeof detail === "string" ? detail : undefined};
  } catch (e) {
    return {name, critical: !!critical, ok: false, ms: now() - t0, error: errorMessage(e)};
  }
}

/** Wiederholt job bis zu `attempts` Mal; pauseMs wartet zwischen den Versuchen (verdoppelt sich). Wirft den letzten Fehler. */
export async function retry(job, attempts = 3, pauseMs = 1000, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    try { return await job(i); } catch (e) {
      last = e;
      if (i < attempts && pauseMs > 0) await sleep(pauseMs * 2 ** (i - 1));
    }
  }
  throw last instanceof Error ? last : new Error(errorMessage(last));
}

/** Zusammenfassung: nur KRITISCHE Fehler lassen den Lauf scheitern, nicht kritische werden als Warnung gezählt. */
export function summarize(results) {
  const failed = results.filter(r => !r.ok && r.critical).length;
  const warnings = results.filter(r => !r.ok && !r.critical).length;
  const lines = results.map(r => {
    const tag = r.ok ? "OK    " : r.critical ? "FEHLER" : "WARNUNG";
    return `${tag.padEnd(7)} ${r.name} (${r.ms} ms)${r.ok ? (r.detail ? " – " + r.detail : "") : " – " + r.error}`;
  });
  const total = results.length, ok = results.filter(r => r.ok).length;
  const head = failed ? `Keep-Alive FEHLGESCHLAGEN: ${failed} kritische(r) Fehler, ${warnings} Warnung(en), ${ok}/${total} Schritte OK.`
    : warnings ? `Keep-Alive erfolgreich mit ${warnings} Warnung(en): ${ok}/${total} Schritte OK.` : `Keep-Alive erfolgreich: ${ok}/${total} Schritte OK.`;
  return {text: [head, ...lines].join("\n"), failed, warnings};
}
