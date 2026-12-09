// Supabase-Keep-Alive: nutzt die Plattform wie ein echter Benutzer (Auth, Datenbank lesen/schreiben, Speicher, Echtzeit).
// Umgebung: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, KEEPALIVE_EMAIL, KEEPALIVE_PASSWORD. Es werden keine Zugangsdaten geloggt.
import {randomUUID} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {runStep, retry, summarize, errorMessage} from "./lib.js";

const SQL_HINT = " – SQL eingespielt? (supabase/migrations/20261209000000_keepalive.sql im SQL Editor ausführen)";
// Echte Anwendungstabellen, die der Ping-Benutzer nur LIEST (Tabelle, Spalte für die Zählabfrage)
const READ_TABLES = [["profiles", "id"], ["plans", "id"], ["sessions", "id"], ["garmin_activities", "id"], ["garmin_daily", "date"], ["garmin_links", "user_id"]];
const DAY = 24 * 3600 * 1000;
const must = res => { if (res.error) throw res.error; return res.data; };

async function realtimePing(client) {
  const topic = `keepalive-${randomUUID()}`;
  const channel = client.channel(topic, {config: {broadcast: {self: true}}});
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Zeitüberschreitung (15 s) beim Echtzeit-Ping")), 15000);
      const done = fn => v => { clearTimeout(timer); fn(v); };
      channel.on("broadcast", {event: "ping"}, done(resolve));
      channel.subscribe((status, err) => {
        if (status === "SUBSCRIBED") channel.send({type: "broadcast", event: "ping", payload: {t: Date.now()}}).catch(done(reject));
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") done(reject)(new Error(`Echtzeit-Kanal ${status}${err ? ": " + errorMessage(err) : ""}`));
      });
    });
  } finally {
    try { await client.removeChannel(channel); } catch { /* egal */ }
    try { await client.realtime.disconnect(); } catch { /* egal */ }
  }
}

async function main() {
  const {SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, KEEPALIVE_EMAIL: email, KEEPALIVE_PASSWORD: password} = process.env;
  if (!url || !key) { console.error("SUPABASE_URL und SUPABASE_PUBLISHABLE_KEY müssen gesetzt sein."); return 1; }
  const retryOpts = [3, Number(process.env.KEEPALIVE_RETRY_PAUSE_MS ?? 1500)];
  const client = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
  const results = [], step = async (name, critical, job) => { const r = await runStep(name, critical, job); results.push(r); console.log(`${r.ok ? "OK" : critical ? "FEHLER" : "WARNUNG"}: ${name}${r.ok ? "" : " – " + r.error}`); return r; };

  // 1) Funktion ohne Anmeldung
  await step("RPC keepalive() (anonym)", true, () => retry(async () => { const ts = must(await client.rpc("keepalive")); return `Zeitstempel ${ts}`; }, ...retryOpts));
  if (!email || !password) {
    console.warn("WARNUNG: KEEPALIVE_EMAIL/KEEPALIVE_PASSWORD fehlen – es läuft nur der anonyme Funktionsaufruf (deutlich weniger Aktivität).");
  } else {
    // 2) Anmeldung
    let user = null;
    const login = await step("Anmeldung (signInWithPassword)", true, () => retry(async () => { const d = must(await client.auth.signInWithPassword({email, password})); user = d.user; return "angemeldet"; }, ...retryOpts));
    if (login.ok && user) {
      // 3) Lesen
      await step("Profil und Tabellen lesen", false, async () => {
        const out = [];
        await retry(async () => { must(await client.from("profiles").select("*").eq("id", user.id).maybeSingle()); }, ...retryOpts);
        for (const [table, col] of READ_TABLES) {
          try { const {count, error} = await client.from(table).select(col, {count: "exact", head: true}); if (error) throw error; out.push(`${table}=${count}`); } catch (e) { out.push(`${table}=Fehler(${errorMessage(e)})`); }
        }
        if (out.every(o => o.includes("Fehler("))) throw new Error("keine Tabelle lesbar: " + out.join("; "));
        return out.join(", ");
      });
      // 4) Schreibzyklus
      await step("Datenbank schreiben (insert/update/select/delete)", true, async () => {
        try {
          return await retry(async () => {
            const row = must(await client.from("keepalive_activity").insert({note: `ping ${new Date().toISOString()}`}).select().single());
            must(await client.from("keepalive_activity").update({note: "aktualisiert"}).eq("id", row.id));
            const back = must(await client.from("keepalive_activity").select("id, note").eq("id", row.id).single());
            if (back.note !== "aktualisiert") throw new Error("gelesener Wert stimmt nicht mit dem geschriebenen überein");
            must(await client.from("keepalive_activity").delete().eq("id", row.id));
            must(await client.from("keepalive_activity").delete().lt("created_at", new Date(Date.now() - DAY).toISOString()));
            return "Zyklus vollständig";
          }, ...retryOpts);
        } catch (e) { throw new Error(errorMessage(e) + SQL_HINT); }
      });
      // 5) Speicher
      await step("Speicher (upload/signedUrl/download/list/remove)", false, () => retry(async () => {
        const bucket = client.storage.from("keepalive"), path = `${user.id}/ping-${Date.now()}.txt`, text = `keepalive ${new Date().toISOString()}`;
        must(await bucket.upload(path, new Blob([text], {type: "text/plain"}), {contentType: "text/plain", upsert: true}));
        must(await bucket.createSignedUrl(path, 60));
        const blob = must(await bucket.download(path));
        if ((await blob.text()) !== text) throw new Error("heruntergeladener Inhalt weicht ab");
        const files = must(await bucket.list(user.id, {limit: 100}));
        const old = files.filter(f => f.name.startsWith("ping-") && f.created_at && Date.now() - Date.parse(f.created_at) > DAY).map(f => `${user.id}/${f.name}`);
        must(await bucket.remove([path, ...old]));
        return `${files.length} Datei(en) gelistet, ${old.length} alte entfernt`;
      }, ...retryOpts));
      // 6) Echtzeit
      await step("Echtzeit (Broadcast)", false, () => retry(() => realtimePing(client).then(() => "Nachricht empfangen"), 2, retryOpts[1]));
      // 7) Sitzung erneuern und abmelden
      await step("Sitzung erneuern und abmelden", false, async () => { must(await client.auth.refreshSession()); const {error} = await client.auth.signOut(); if (error) throw error; return "ok"; });
    }
  }
  const s = summarize(results);
  console.log("\n" + s.text);
  try { await client.realtime.disconnect(); } catch { /* egal */ }
  return s.failed ? 1 : 0;
}

main().then(code => process.exit(code), e => { console.error("Unerwarteter Fehler:", errorMessage(e)); process.exit(1); });
