import test from "node:test";
import assert from "node:assert/strict";
import {parseProjectRef, classifyProjectStatus, runStep, retry, summarize, errorMessage} from "../tools/keepalive/lib.js";

test("parseProjectRef liest die Kennung aus der Projekt-URL", () => {
  assert.equal(parseProjectRef("https://abcdefghijklmnopqrst.supabase.co"), "abcdefghijklmnopqrst");
  assert.equal(parseProjectRef("https://abcdefghijklmnopqrst.supabase.co/rest/v1/"), "abcdefghijklmnopqrst");
  assert.equal(parseProjectRef("  https://ABC123.supabase.co  "), "abc123");
  for (const bad of ["", null, undefined, "nicht-url", "http://localhost:54321", "https://example.com", "https://evil.com/x.supabase.co"]) assert.equal(parseProjectRef(bad), null, String(bad));
});
test("classifyProjectStatus ordnet Status zu", () => {
  assert.equal(classifyProjectStatus("ACTIVE_HEALTHY"), "healthy");
  assert.equal(classifyProjectStatus("INACTIVE"), "paused"); assert.equal(classifyProjectStatus("paused"), "paused");
  for (const s of ["COMING_UP", "RESTORING", "UPGRADING"]) assert.equal(classifyProjectStatus(s), "starting", s);
  for (const s of ["INIT_FAILED", "RESTORE_FAILED", "REMOVED"]) assert.equal(classifyProjectStatus(s), "failed", s);
  assert.equal(classifyProjectStatus(undefined), "unknown"); assert.equal(classifyProjectStatus("WAS_AUCH_IMMER"), "unknown");
});
test("runStep misst Zeit, fängt Fehler und übernimmt Details", async () => {
  let t = 100; const now = () => (t += 7);
  const ok = await runStep("a", true, async () => "Detail", now);
  assert.deepEqual(ok, {name: "a", critical: true, ok: true, ms: 7, detail: "Detail"});
  const bad = await runStep("b", false, async () => { throw {message: "kaputt", code: "42501"}; }, now);
  assert.equal(bad.ok, false); assert.equal(bad.critical, false); assert.equal(bad.error, "kaputt, Code 42501");
  assert.equal((await runStep("c", true, () => { throw new Error("sync"); })).error, "sync");
});
test("retry wiederholt, wartet gestaffelt und wirft den letzten Fehler", async () => {
  const waits = []; let n = 0;
  assert.equal(await retry(async i => { n++; if (i < 3) throw new Error("x" + i); return "ok"; }, 3, 100, ms => { waits.push(ms); return Promise.resolve(); }), "ok");
  assert.equal(n, 3); assert.deepEqual(waits, [100, 200]);
  await assert.rejects(retry(async i => { throw new Error("fehler " + i); }, 2, 0), /fehler 2/);
  await assert.rejects(retry(async () => { throw {message: "obj"}; }, 1, 0), /obj/);
});
test("summarize: nur kritische Fehler lassen den Lauf scheitern", () => {
  const r = (name, ok, critical) => ({name, ok, critical, ms: 5, error: ok ? undefined : "x"});
  const a = summarize([r("1", true, true), r("2", false, false), r("3", true, false)]);
  assert.equal(a.failed, 0); assert.equal(a.warnings, 1); assert.match(a.text, /Warnung/); assert.match(a.text, /WARNUNG/);
  const b = summarize([r("1", false, true), r("2", false, false)]);
  assert.equal(b.failed, 1); assert.equal(b.warnings, 1); assert.match(b.text, /FEHLGESCHLAGEN/);
  const c = summarize([r("1", true, true)]); assert.equal(c.failed, 0); assert.equal(c.warnings, 0); assert.match(c.text, /1\/1/);
});
test("errorMessage verträgt Strings, Fehlerobjekte und leere Werte", () => {
  assert.equal(errorMessage("a"), "a"); assert.equal(errorMessage(new Error("b")), "b"); assert.equal(errorMessage(null), "unbekannter Fehler");
});
