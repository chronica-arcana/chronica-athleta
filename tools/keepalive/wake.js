// Selbstheilung: Ist das Supabase-Projekt pausiert, wird es über die Management-API wiederhergestellt und bis ACTIVE_HEALTHY beobachtet.
// Umgebung: SUPABASE_URL, SUPABASE_ACCESS_TOKEN (optional; ohne Token nur ein Hinweis). Zum Testen: SUPABASE_API_URL, WAKE_POLL_MS, WAKE_MAX_MS.
// Hinweis: nach der Supabase-Dokumentation gebaut (GET /v1/projects/{ref}, POST /v1/projects/{ref}/restore), nicht gegen ein echtes pausiertes Projekt getestet.
import {parseProjectRef, classifyProjectStatus, errorMessage} from "./lib.js";

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(base, token, path, method = "GET") {
  const res = await fetch(`${base}${path}`, {method, headers: {authorization: `Bearer ${token}`, "content-type": "application/json"}, body: method === "POST" ? "{}" : undefined, signal: AbortSignal.timeout(30000)});
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} bei ${method} ${path}: ${text.slice(0, 200)}`);
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

async function main() {
  const token = process.env.SUPABASE_ACCESS_TOKEN, ref = parseProjectRef(process.env.SUPABASE_URL);
  if (!token) { console.log("Hinweis: SUPABASE_ACCESS_TOKEN nicht gesetzt – Selbstheilung übersprungen (ein pausiertes Projekt wird nicht automatisch wiederhergestellt)."); return 0; }
  if (!ref) { console.log("Hinweis: Projektkennung aus SUPABASE_URL nicht lesbar – Selbstheilung übersprungen."); return 0; }
  const base = process.env.SUPABASE_API_URL || "https://api.supabase.com", pollMs = Number(process.env.WAKE_POLL_MS || 15000), maxMs = Number(process.env.WAKE_MAX_MS || 15 * 60 * 1000);
  let info;
  try { info = await api(base, token, `/v1/projects/${ref}`); } catch (e) { console.warn(`WARNUNG: Projektstatus nicht abrufbar (${errorMessage(e)}) – Selbstheilung übersprungen.`); return 0; }
  let kind = classifyProjectStatus(info.status);
  console.log(`Projektstatus: ${info.status} (${kind})`);
  if (kind === "healthy") return 0;
  if (kind === "failed") { console.error("FEHLER: Das Projekt ist im Fehlerzustand und muss im Dashboard geprüft werden."); return 1; }
  if (kind === "paused") {
    try { await api(base, token, `/v1/projects/${ref}/restore`, "POST"); console.log("Wiederherstellung angestoßen."); } catch (e) { console.error(`FEHLER: Wiederherstellung fehlgeschlagen (${errorMessage(e)}).`); return 1; }
  }
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    await sleep(pollMs);
    try { info = await api(base, token, `/v1/projects/${ref}`); kind = classifyProjectStatus(info.status); console.log(`Projektstatus: ${info.status} (${kind}), ${Math.round((Date.now() - t0) / 1000)} s`); } catch (e) { console.warn(`WARNUNG: Statusabfrage fehlgeschlagen (${errorMessage(e)})`); continue; }
    if (kind === "healthy") return 0;
    if (kind === "failed") { console.error("FEHLER: Das Projekt ist im Fehlerzustand."); return 1; }
  }
  console.error(`FEHLER: Das Projekt war nach ${Math.round(maxMs / 60000)} Minuten nicht ACTIVE_HEALTHY.`);
  return 1;
}

main().then(code => process.exit(code), e => { console.error("Unerwarteter Fehler:", errorMessage(e)); process.exit(1); });
