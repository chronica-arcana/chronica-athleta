import test from "node:test";
import assert from "node:assert/strict";
import {generatePlan} from "../engine/planner.js";
import {completeSession} from "../engine/adapt.js";
import {levelOf, sessionXp, weekQuests, streakWithShield, computePBs, newRecords, computeSkills, seasonOf, computeGame} from "../engine/game.js";
import {addDays, weekStart} from "../engine/dates.js";

const TODAY = "2026-11-23";
const goal = {sports: ["run", "strength", "climb"], primary: "run", level: "intermediate", daysPerWeek: 4, minutesPerSession: 50, equipment: "gym", mode: "performance", weeks: 12, startDate: "2026-11-02"};
const fresh = () => generatePlan(goal, {planId: "g"});
const finish = (st, id, log) => { const r = completeSession(st.plan, st.sessions, id, log, TODAY), m = new Map(st.sessions.map(s => [s.id, s])); r.sessions.forEach(s => m.set(s.id, s)); return {plan: r.plan, sessions: [...m.values()]}; };
const fake = (date, sport, o = {}) => ({id: "f" + date + sport + (o.n || ""), planId: "g", date, sport, kind: o.kind || "run_easy", status: "done", durationMin: o.min || 40, load: 50, intensity: "easy", priority: "support", source: "adhoc", exercises: o.exercises || [], log: {durationMin: o.min || 40, distanceKm: o.km || null, sets: o.sets}});

test("Level: XP wächst, Stufen steigen langsam, Titel passt", () => {
  assert.equal(levelOf(0).level, 1); assert.equal(levelOf(99).level, 1); assert.equal(levelOf(100).level, 2); assert.ok(levelOf(100).pct === 0 && levelOf(150).pct > 0);
  assert.equal(levelOf(100 + 140 + 180).level, 4); assert.equal(levelOf(12000).title, "Meister");
  assert.ok(sessionXp(fake(TODAY, "mobility", {kind: "mobility", min: 10})) >= 8, "Erholung wird nicht mit 0 belohnt");
});
test("Wochen-Quests: drei pro Woche, deterministisch, Fortschritt aus echten Einheiten", () => {
  const st = fresh(), ws = weekStart(addDays(st.plan.startDate, 7)), q1 = weekQuests(st.plan, st.sessions, ws), q2 = weekQuests(st.plan, st.sessions, ws);
  assert.equal(q1.length, 3); assert.deepEqual(q1, q2); assert.ok(q1.every(q => q.target > 0 && !q.done));
  const week = st.sessions.filter(s => weekStart(s.date) === ws && s.status === "planned");
  let cur = st; week.forEach(s => { cur = finish(cur, s.id, {durationMin: s.durationMin, rpe: 5, pain: 0}); });
  const after = weekQuests(cur.plan, cur.sessions, ws); assert.ok(after.some(q => q.done), "mit allen erledigten Einheiten ist mindestens eine Quest geschafft");
});
test("Serie: Schonfrist überbrückt eine verpasste Woche pro Monat", () => {
  const mk = ws => fake(ws, "run"), w0 = "2026-11-02";
  const s = [mk(w0), mk(addDays(w0, 14)), mk(addDays(w0, 21))]; // Woche 2 (09.11.) fehlt
  const r = streakWithShield(s, TODAY); assert.equal(r.weeks, 3); assert.deepEqual(r.shieldsUsed, [addDays(w0, 7)]);
  const two = [mk(w0), mk(addDays(w0, 21))]; // zwei Lücken im gleichen Monat: zweite bricht ab
  assert.ok(streakWithShield(two, TODAY).weeks < 3); assert.equal(streakWithShield([], TODAY).weeks, 0);
});
test("Bestwerte und neue Rekorde", () => {
  const a = fake("2026-11-10", "run", {min: 30, km: 5}), b = fake("2026-11-17", "run", {n: "2", min: 55, km: 10});
  const pbs = computePBs([a, b], {daily: [{date: TODAY, vo2max: 50}]}, TODAY), by = Object.fromEntries(pbs.map(p => [p.id, p]));
  assert.equal(by.dist_run.value, 10); assert.equal(by.longest.value, 55); assert.equal(by.pace_run.value, 5.5); assert.equal(by.vo2.value, 50); assert.ok(by.dist_run.recent === true);
  const c = fake("2026-11-22", "run", {n: "3", min: 70, km: 12}), nr = newRecords([a, b], [a, b, c], {daily: []});
  assert.ok(nr.some(p => p.id === "dist_run") && nr.some(p => p.id === "longest"));
});
test("Fähigkeiten: werden aus Daten freigeschaltet, nur relevante Sportarten sichtbar", () => {
  const st = fresh(), none = computeSkills(st.sessions, {activities: []}, st.plan);
  assert.ok(none.some(g => g.sport === "run") && !none.some(g => g.sport === "swim") && none.every(g => g.nodes.filter(n => n.next).length === 1));
  const s = [fake("2026-11-10", "run", {min: 65, km: 10.5})], g = computeSkills(s, {activities: []}, st.plan).find(x => x.sport === "run");
  assert.deepEqual(g.nodes.filter(n => n.done).map(n => n.id), ["run5", "run10", "run60"]);
});
test("Saison: Phasen, Fortschritt, Event-Countdown", () => {
  const st = fresh(), s = seasonOf(st.plan, TODAY);
  assert.ok(s.phases.length >= 2 && s.phases.filter(p => p.state === "current").length === 1 && s.weekNo >= 1 && s.pct > 0 && s.pct < 100);
  const ev = {...st.plan, goal: {...st.plan.goal, event: {date: addDays(TODAY, 30)}}}; assert.equal(seasonOf(ev, TODAY).daysToEvent, 30);
  const all = computeGame({plan: st.plan, sessions: st.sessions, garmin: {daily: [], activities: []}, today: TODAY}); assert.ok(all.level.level === 1 && all.quests.length === 3 && all.season);
});

import {ROUTES, routeOf, journeyProgress, newStops, volumeEquivalent, liftEquivalent, fmtKg} from "../engine/journeys.js";
test("Reisen: Fortschritt, Etappen und Ziel", () => {
  assert.ok(ROUTES.every(r => r.stops.every((s, i, a) => s.km <= r.total && (i === 0 || s.km > a[i - 1].km)) && r.stops[r.stops.length - 1].km === r.total));
  const c = routeOf("camino"), p = journeyProgress(c, 100); assert.deepEqual([p.reached.map(s => s.name), p.next.name, p.toNext], [["Roncesvalles", "Pamplona"], "Logroño", 58]);
  assert.ok(journeyProgress(c, 780).finished && journeyProgress(c, 0).pct === 0); assert.equal(routeOf("gibtsnicht").id, "camino");
  assert.deepEqual(newStops(c, 60, 160).map(s => s.name), ["Pamplona", "Logroño"]);
});
test("Gewichtsvergleiche", () => {
  assert.equal(volumeEquivalent(50).item, null); assert.equal(volumeEquivalent(50).next.name, "ein Erwachsener");
  const v = volumeEquivalent(12000); assert.equal(v.item, "ein Elefant"); assert.equal(v.count, 2);
  assert.equal(liftEquivalent(60), "zwei Säcke Zement"); assert.equal(liftEquivalent(5), null); assert.equal(fmtKg(12500), "12,5 t"); assert.equal(fmtKg(800), "800 kg");
});
test("computeGame liefert Reise und Gewicht aus den echten Einheiten", () => {
  const st = fresh(), s = [fake("2026-11-10", "run", {min: 60, km: 12}), fake("2026-11-12", "bike", {min: 60, km: 30, kind: "bike_easy"})];
  const g = computeGame({plan: st.plan, sessions: s, garmin: {daily: [], activities: []}, today: TODAY, journeyId: "camino"});
  assert.equal(g.journey.km, 42); assert.equal(g.route.id, "camino"); assert.equal(g.weight.volume, 0); assert.equal(g.weight.top, null);
});
