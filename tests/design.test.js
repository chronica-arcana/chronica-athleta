import test from "node:test";
import assert from "node:assert/strict";
import {generatePlan, normalizeGoal, validateWeek, designBrief, sanitizeDesign} from "../engine/planner.js";
import {TASKS} from "../api/ai.js";

const base = o => normalizeGoal({sports: ["run", "strength"], primary: "run", daysPerWeek: 4, level: "intermediate", startDate: "2026-12-07", mode: "performance", weeks: 8, ...o});
const plan = g => generatePlan(g, {today: "2026-12-03"});

test("Laufplan: Qualitätseinheiten wechseln (Fahrtspiel/Berge/Tempo/Intervalle)", () => {
  const kinds = new Set(plan(base({weeks: 12})).sessions.map(s => s.kind));
  const variety = ["run_fartlek", "run_hills", "run_tempo", "run_intervals"].filter(k => kinds.has(k));
  assert.ok(variety.length >= 3, "Qualitäts-Varianten: " + [...kinds]);
});
test("Rad-, Schwimm-, Kletterplan enthalten sportartspezifische Varianten", () => {
  assert.ok(plan(base({sports: ["bike", "strength"], primary: "bike", weeks: 12})).sessions.some(s => s.kind === "bike_cadence"));
  assert.ok(plan(base({sports: ["climb", "strength"], primary: "climb", daysPerWeek: 3})).sessions.some(s => s.kind === "climb_endurance"));
  const sw = new Set(plan(base({sports: ["swim"], primary: "swim", weeks: 8})).sessions.map(s => s.kind));
  assert.ok(sw.has("swim_endurance") && sw.has("swim_technique"));
});
test("Krafttraining rotiert auch bei zwei Einheiten pro Woche", () => {
  const g = base({sports: ["strength", "bike", "mobility"], primary: "strength", mode: "health", weeks: 4});
  const set = new Set(plan(g).sessions.filter(s => s.sport === "strength").map(s => s.kind));
  assert.ok(set.size >= 3, [...set].join());
});
test("validateWeek: Länge, Sportarten, harte Einheiten", () => {
  const g = base();
  assert.equal(validateWeek(["run_easy", "run_long", "strength_full", "mobility"], g, 4, "build", 0), true);
  assert.equal(validateWeek(["run_easy", "run_long"], g, 4, "build", 0), false, "falsche Länge");
  assert.equal(validateWeek(["run_easy", "run_long", "swim_technique", "mobility"], g, 4, "build", 0), false, "Sportart nicht im Plan");
  assert.equal(validateWeek(["run_intervals", "run_hills", "run_tempo", "strength_full"], g, 4, "build", 0), false, "zu viele harte Einheiten");
  assert.equal(validateWeek(["run_easy", "foo", "strength_full", "mobility"], g, 4, "build", 0), false, "unbekannte Art");
  const ret = base({mode: "return"});
  assert.equal(validateWeek(["run_tempo", "run_easy", "strength_full", "mobility"], ret, 4, "r2", 0), false, "keine harten Einheiten im Wiedereinstieg");
});
test("KI-Entwurf wird übernommen, wenn gültig; ungültige Phasen fallen auf Standard zurück", () => {
  const g0 = base(), brief = designBrief(g0, plan(g0));
  assert.ok(brief.length >= 2 && brief.every(b => b.tage === 4 && Array.isArray(b.standardwoche)));
  const ph = brief.map(b => b.key);
  const design = {[ph[0]]: ["run_easy", "run_long", "strength_full", "mobility"], [ph[1]]: ["run_tempo", "run_tempo", "run_intervals", "run_hills"]};
  const res = plan(base({design}));
  assert.deepEqual(res.plan.meta.designPhases, [ph[0]]);
  const w0 = res.sessions.filter(s => s.week === 0 || s.week === 1).map(s => s.kind);
  assert.ok(w0.filter(k => k === "mobility").length >= 1 && w0.includes("run_long"));
  assert.ok(!res.sessions.some(s => s.ctx.phaseKey === ph[1] && s.kind === "run_hills" && !s.ctx.deload && s.designed), "ungültige Phase nicht übernommen");
  assert.equal(plan(base()).plan.meta.designPhases.length, 0);
});
test("sanitizeDesign verwirft Unsinn", () => {
  assert.equal(sanitizeDesign("x"), null);
  assert.equal(sanitizeDesign({base: ["foo"]}), null);
  assert.deepEqual(sanitizeDesign({base: ["run_easy", "foo"]}), {base: ["run_easy"]});
  assert.deepEqual(sanitizeDesign({"BAD KEY": ["run_easy"], b: [["run_easy"], ["run_long"], ["run_tempo"]]}), {b: [["run_easy"], ["run_long"]]});
});
test("plan_design hat serverseitigen Prompt mit Sicherheitsregeln", () => {
  const t = TASKS.plan_design;
  assert.ok(t && /GENAU/.test(t.system) && /maxHart/.test(t.system) && /run_fartlek/.test(t.system));
});
