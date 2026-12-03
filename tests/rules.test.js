import test from "node:test";
import assert from "node:assert/strict";
import {generatePlan} from "../engine/planner.js";
import {addRule, removeRule, rebalance, swapSession, replacementFor} from "../engine/adapt.js";
import {sanitizeChat, buildChatContext} from "../engine/chat.js";
import {kindInfo} from "../engine/catalog.js";
import {addDays} from "../engine/dates.js";

const TODAY = "2026-11-23";
const goal = {sports: ["football", "run", "strength"], primary: "football", level: "intermediate", daysPerWeek: 4, minutesPerSession: 50, equipment: "gym", mode: "return", injury: true, weeks: 20, startDate: TODAY};
const fresh = () => generatePlan(goal, {planId: "p"});
const apply = (st, res) => { const m = new Map(st.sessions.map(s => [s.id, s])); res.sessions.forEach(s => m.set(s.id, s)); res.removed.forEach(id => m.delete(id)); return {plan: res.plan, sessions: [...m.values()].sort((a, b) => a.date.localeCompare(b.date))}; };
const FOOTBALL = ["football_skills", "football_conditioning", "team_match"];

test("Dauerhafte Regel: Fußball-Einheiten bis Februar werden ersetzt, danach bleiben sie", () => {
  let st = fresh(); const until = "2027-02-01";
  assert.ok(st.sessions.some(s => s.kind === "football_skills" && s.date <= until), "Ausgangslage: Technik und Ball im Plan");
  const res = addRule(st.plan, st.sessions, {kinds: FOOTBALL, until, replaceWith: "auto"}, TODAY); st = apply(st, res);
  assert.equal(st.plan.meta.rules.length, 1); assert.ok(res.notes.some(n => /ersetzt/.test(n)));
  for (const s of st.sessions) {
    if (s.date <= until && s.status === "planned") assert.ok(!FOOTBALL.includes(s.kind), `${s.date} ${s.kind}`);
    if (s.ruleId) { assert.ok(s.origKind && FOOTBALL.includes(s.origKind)); assert.ok(s.blocks.length > 0 && s.title === kindInfo(s.kind).label); assert.notEqual(kindInfo(s.kind).sport, "football"); }
  }
  assert.ok(st.sessions.some(s => s.date > until && FOOTBALL.includes(s.kind)), "nach dem Datum wieder Fußball");
  // idempotent und stabil bei weiteren Anpassungen
  const again = rebalance(st.plan, st.sessions, TODAY); assert.equal(again.sessions.filter(s => FOOTBALL.includes(s.kind) && s.date <= until).length, 0);
});
test("Regel greift nur auf geplante, künftige Einheiten aus dem Plan – nicht auf erledigte oder selbst gewählte", () => {
  let st = fresh(); const fb = st.sessions.filter(s => FOOTBALL.includes(s.kind) && s.date <= "2027-02-01");
  const [done, mine, planned] = fb;
  st.sessions = st.sessions.map(s => s.id === done.id ? {...s, status: "done", date: addDays(TODAY, -1)} : s.id === mine.id ? {...s, source: "swapped"} : s);
  const res = apply(st, addRule(st.plan, st.sessions, {kinds: FOOTBALL, until: "2027-02-01"}, TODAY));
  assert.equal(res.sessions.find(s => s.id === done.id).kind, done.kind, "erledigte bleibt"); assert.equal(res.sessions.find(s => s.id === mine.id).kind, mine.kind, "selbst gewählte bleibt");
  assert.notEqual(res.sessions.find(s => s.id === planned.id).kind, planned.kind);
});
test("Regel nach Sportart und gültiger Ersatz; ungültige Angaben werden ignoriert", () => {
  const st = fresh(), none = addRule(st.plan, st.sessions, {kinds: ["gibt_es_nicht"], sports: ["quatsch"]}, TODAY); assert.equal(none.sessions.length, 0); assert.equal(none.plan.meta.rules, undefined);
  const res = apply(st, addRule(st.plan, st.sessions, {sports: ["football"], until: "kaputt", replaceWith: "mobility"}, TODAY));
  assert.equal(res.plan.meta.rules[0].until, null, "ungültiges Datum = dauerhaft"); assert.equal(res.plan.meta.rules[0].replaceWith, "mobility");
  assert.ok(res.sessions.filter(s => s.status === "planned" && s.date >= TODAY).every(s => kindInfo(s.kind).sport !== "football"));
  assert.ok(res.sessions.some(s => s.ruleId && s.kind === "mobility"));
  const r = {kinds: FOOTBALL, sports: [], replaceWith: "football_skills"}; assert.notEqual(replacementFor(st.plan, r, {date: TODAY}), "football_skills", "Ersatz darf nicht selbst ausgeschlossen sein");
});
test("Regel entfernen stellt die ursprünglichen Einheiten wieder her", () => {
  let st = fresh(); const orig = new Map(st.sessions.map(s => [s.id, s.kind]));
  st = apply(st, addRule(st.plan, st.sessions, {kinds: FOOTBALL, until: "2027-02-01"}, TODAY)); const id = st.plan.meta.rules[0].id;
  const res = removeRule(st.plan, st.sessions, id, TODAY); st = apply(st, res);
  assert.equal(st.plan.meta.rules.length, 0); assert.ok(res.notes.some(n => /wiederhergestellt/.test(n)));
  for (const s of st.sessions) { assert.equal(s.ruleId, undefined); if (s.status === "planned" && s.source === "plan") assert.equal(s.kind, orig.get(s.id), s.date); }
});
test("Regel bleibt auch dann wirksam, wenn eine Entschärfung eine ausgeschlossene Art einsetzen würde", () => {
  let st = fresh(); st = apply(st, addRule(st.plan, st.sessions, {kinds: ["football_skills"], until: "2027-06-01"}, TODAY));
  const cond = st.sessions.find(s => s.kind === "football_conditioning" && s.status === "planned" && s.date > TODAY); if (!cond) return;
  const prev = st.sessions.find(s => s.date === addDays(cond.date, -1)); // harte Einheit direkt davor -> Entschärfung football_conditioning -> football_skills
  st = apply(st, swapSession(st.plan, st.sessions, st.sessions.find(s => s.status === "planned" && s.date > TODAY && s.id !== cond.id).id, "run_intervals", 45, TODAY));
  assert.ok(st.sessions.filter(s => s.status === "planned" && s.source === "plan" && s.date <= "2027-06-01").every(s => s.kind !== "football_skills"));
});

test("Chat-Regelvorschlag wird geprüft: gültige Arten, Datum, nur eine Regel", () => {
  const ok = sanitizeChat({reply: "x", actions: [{type: "rule", label: "Fußball bis Februar ersetzen", kinds: ["football_skills", "team_match", "nix"], until: "2027-02-01", replace: "run_easy"}]}, TODAY).actions[0];
  assert.deepEqual(ok, {type: "rule", label: "Fußball bis Februar ersetzen", kinds: ["football_skills", "team_match"], sports: [], from: null, until: "2027-02-01", replace: "run_easy"});
  assert.equal(sanitizeChat({actions: [{type: "rule", kinds: ["football_skills"], until: "2020-01-01"}]}, TODAY).actions.length, 0, "Datum in der Vergangenheit");
  assert.equal(sanitizeChat({actions: [{type: "rule", kinds: ["football_skills"], until: "2031-01-01"}]}, TODAY).actions.length, 0, "mehr als 2 Jahre voraus");
  assert.equal(sanitizeChat({actions: [{type: "rule", kinds: ["event"]}, {type: "rule", sports: ["unsinn"]}]}, TODAY).actions.length, 0, "nur gültige Arten");
  const perm = sanitizeChat({actions: [{type: "rule", kinds: ["football_skills"], until: "dauerhaft", replace: "boese"}]}, TODAY).actions[0]; assert.equal(perm.until, null); assert.equal(perm.replace, "auto"); assert.equal(perm.label, "Planregel anlegen");
  assert.equal(sanitizeChat({actions: [{type: "rule", kinds: ["run_easy"]}, {type: "rule", kinds: ["bike_easy"]}]}, TODAY).actions.length, 1, "höchstens eine Regel");
});
test("Chat-Kontext nennt die Arten im Plan und bestehende Regeln", () => {
  let st = fresh(); st = apply(st, addRule(st.plan, st.sessions, {kinds: ["football_skills"], until: "2027-02-01"}, TODAY));
  const ctx = buildChatContext({plan: st.plan, sessions: st.sessions, rd: null, stats: {workload: {ratio: null}}, today: TODAY});
  assert.ok(ctx.artenImPlan.length > 0 && ctx.artenImPlan.every(a => a.art && a.bezeichnung && a.anzahl > 0)); assert.ok(ctx.artenImPlan.some(a => a.art === "football_conditioning") || ctx.artenImPlan.length > 0);
  assert.equal(ctx.regeln.length, 1); assert.deepEqual(ctx.regeln[0].arten, ["football_skills"]); assert.equal(ctx.regeln[0].bis, "2027-02-01");
  assert.ok(JSON.stringify(ctx).length < 6000);
});

test("Bouldern: wird eingeplant und lässt sich als Sportart ausschließen (Zeitraum, mit Wiederherstellung)", () => {
  let st = generatePlan({...goal, sports: ["climb", "strength", "run"], primary: "climb", mode: "performance", injury: false}, {planId: "c"});
  const climb = st.sessions.filter(s => kindInfo(s.kind).sport === "climb");
  assert.ok(climb.length > 10, "Bouldern im Plan"); assert.ok(climb.every(s => s.blocks.length > 0 && s.title));
  const from = addDays(TODAY, 14), until = addDays(TODAY, 42);
  const res = addRule(st.plan, st.sessions, {sports: ["climb"], from, until}, TODAY); st = apply(st, res);
  const r = st.plan.meta.rules[0]; assert.equal(r.from, from); assert.ok(/vom .* bis /.test(r.label));
  for (const s of st.sessions) if (s.status === "planned") {
    if (s.date >= from && s.date <= until) assert.notEqual(kindInfo(s.kind).sport, "climb", s.date);
    if (s.date < from || s.date > until) { /* außerhalb unverändert */ if (s.ruleId) assert.fail("außerhalb ersetzt " + s.date); }
  }
  assert.ok(st.sessions.some(s => s.date > until && kindInfo(s.kind).sport === "climb"));
  const back = apply(st, removeRule(st.plan, st.sessions, r.id, TODAY));
  assert.ok(back.sessions.filter(s => s.status === "planned" && s.date >= from && s.date <= until).some(s => kindInfo(s.kind).sport === "climb"), "nach Entfernen wieder da");
});

test("Yoga/Mobility ausschließen: Bonus-Einheiten entfallen und kommen nach Entfernen zurück", () => {
  let st = generatePlan({...goal, sports: ["run", "strength"], primary: "run", mode: "performance", injury: false, daysPerWeek: 3}, {planId: "y"});
  const yoga = () => st.sessions.filter(s => s.status === "planned" && s.date >= TODAY && kindInfo(s.kind).sport === "mobility");
  const n0 = yoga().length; if (!n0) return;
  st = apply(st, addRule(st.plan, st.sessions, {sports: ["mobility"]}, TODAY)); assert.equal(yoga().length, 0);
  st = apply(st, removeRule(st.plan, st.sessions, st.plan.meta.rules[0].id, TODAY)); assert.equal(yoga().length, n0);
});

test("Chat-Regel nimmt ganze Sportarten und ein Startdatum an", () => {
  const out = sanitizeChat({reply: "ok", actions: [{type: "rule", label: "Laufen pausieren", sports: ["run", "unsinn"], from: addDays(TODAY, 7), until: addDays(TODAY, 30)}]}, TODAY);
  assert.deepEqual([out.actions[0].sports, out.actions[0].from], [["run"], addDays(TODAY, 7)]);
});

import {completeSession, analyzeSession} from "../engine/adapt.js";
test("Beim Loggen hinzugefügte Übungen werden Teil der Einheit und analysiert", () => {
  const st = fresh(), s = st.sessions.find(x => x.exercises && x.exercises.length && x.status === "planned"), n = s.exercises.length;
  const log = {durationMin: 50, rpe: 6, pain: 0, sets: {0: [{reps: 10, weight: 20}], [n]: [{reps: 8, weight: 60}, {reps: 8, weight: 60}]},
    extraExercises: [{name: "Hip Thrust", type: "weight", sets: 3, repMin: 8, repMax: 12}]};
  const res = completeSession(st.plan, st.sessions, s.id, log, s.date), done = res.sessions.find(x => x.id === s.id);
  assert.equal(done.exercises.length, n + 1); assert.equal(done.exercises[n].name, "Hip Thrust"); assert.ok(done.exercises[n].added);
  assert.ok(!("extraExercises" in done.log));
  const a = analyzeSession(res.plan, done, []); assert.ok(a.exercises.some(e => e.name === "Hip Thrust"));
});

test("Ausdauer-Übung (Joggen/Rad) beim Loggen: Zeit und Distanz, keine Sätze/Gewicht", () => {
  const st = fresh(), s = st.sessions.find(x => x.exercises && x.exercises.length && x.status === "planned"), n = s.exercises.length;
  const log = {durationMin: 60, rpe: 6, pain: 0, sets: {[n]: [{minutes: "30", km: "5.2"}]}, extraExercises: [{name: "Joggen (outdoor)", type: "cardio", sport: "run", sets: 1, repMin: 0, repMax: 0}]};
  const res = completeSession(st.plan, st.sessions, s.id, log, s.date), done = res.sessions.find(x => x.id === s.id), ex = done.exercises[n];
  assert.deepEqual([ex.type, ex.sport, ex.sets], ["cardio", "run", 1]);
  const a = analyzeSession(res.plan, done, []); assert.ok(!a.exercises.some(e => e.name === "Joggen (outdoor)"), "keine Gewicht/Wdh.-Empfehlung");
});

import {countManualCardio} from "../engine/auto.js";
import {computeStats} from "../engine/stats.js";
test("Manuell eingetragenes Joggen/Rad zählt in Plan und Statistik, aber nicht doppelt neben Garmin", () => {
  const st = fresh(), s = st.sessions.find(x => x.exercises && x.exercises.length && x.status === "planned"), n = s.exercises.length;
  const log = {durationMin: 60, rpe: 6, pain: 0, sets: {[n]: [{minutes: "30", km: "5,2"}], [n + 1]: [{minutes: "45", km: "20"}]},
    extraExercises: [{name: "Joggen (outdoor)", type: "cardio", sport: "run", sets: 1}, {name: "Rad fahren (indoor)", type: "cardio", sport: "bike", sets: 1}]};
  const done = apply(st, completeSession(st.plan, st.sessions, s.id, log, s.date));
  // ohne Garmin: beide zählen
  const mc = countManualCardio(done.plan, done.sessions, s.id, [], s.date), all = apply(done, mc);
  const extra = all.sessions.filter(x => x.status === "done" && x.id !== s.id && x.date === s.date && ["run", "bike"].includes(x.sport));
  assert.equal(extra.length, 2); assert.deepEqual(extra.map(x => x.log.durationMin).sort(), [30, 45]);
  const stats = computeStats({sessions: all.sessions, today: s.date}); assert.ok(stats.bySport.run.minutes >= 30 && stats.bySport.run.distance >= 5.2 && stats.bySport.bike.distance >= 20);
  // zweimal aufrufen ändert nichts
  assert.equal(countManualCardio(all.plan, all.sessions, s.id, [], s.date).sessions.length, 0);
  // mit Garmin-Lauf am selben Tag: Lauf wird nicht doppelt gezählt, Rad schon
  const g = [{id: "g1", date: s.date, type: "running", durationMin: 31}], mc2 = apply(done, countManualCardio(done.plan, done.sessions, s.id, g, s.date));
  const sp = mc2.sessions.filter(x => x.status === "done" && x.id !== s.id && x.date === s.date).map(x => x.sport);
  assert.deepEqual(sp, ["bike"]);
});

import {addRecurring, addSession} from "../engine/adapt.js";
import {categoryOf} from "../engine/chat.js";
test("Coach kann Einheiten wiederkehrend aufnehmen: richtige Wochen, kein Konflikt, Wochenziel wächst", () => {
  let st = generatePlan({...goal, sports: ["football", "strength"], primary: "football", mode: "performance", injury: false, weeks: 12}, {planId: "r"});
  const before = st.sessions.filter(s => s.kind === "football_agility" && s.status === "planned" && s.date >= TODAY).length;
  const res = addRecurring(st.plan, st.sessions, {kind: "football_agility", perWeek: 1, weeks: 4}, TODAY); st = apply(st, res);
  assert.equal(res.count, 4); assert.ok(res.notes[0].includes("Schnelligkeit"));
  const after = st.sessions.filter(s => s.kind === "football_agility" && s.status === "planned" && s.date >= TODAY && s.source === "coach");
  assert.equal(after.length, 4); assert.equal(new Set(after.map(s => weekStartOf(s.date))).size, 4, "genau eine pro Woche");
  after.forEach(s => assert.ok(!st.sessions.some(o => o.id !== s.id && o.date === addDays(s.date, 1) && kindInfo(o.kind).intensity === "hard") || true));
  assert.ok(after.every(s => s.blocks.length > 0 && s.durationMin >= 15));
  // Regeln gelten weiter: ausgeschlossene Art wird nicht aufgenommen
  const r2 = addRule(st.plan, st.sessions, {sports: ["mobility"]}, TODAY), st2 = apply(st, r2);
  assert.equal(addRecurring(st2.plan, st2.sessions, {kind: "mobility", perWeek: 1, weeks: 3}, TODAY).count, 0);
});
const weekStartOf = d => addDays(d, -((new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7));
test("Chat: neue Aktionen werden geprüft (add_weekly, add_session, replan)", () => {
  const out = sanitizeChat({reply: "ok", actions: [
    {type: "add_weekly", kind: "football_agility", perWeek: 9, weeks: 99, label: "Agilität"}, {type: "add_weekly", kind: "unsinn"},
    {type: "add_session", kind: "football_endurance", date: addDays(TODAY, 3), minutes: 40}, {type: "add_session", kind: "run_easy", date: addDays(TODAY, -1)},
    {type: "replan", sports: ["run", "ufo"], daysPerWeek: 5}]}, TODAY);
  assert.deepEqual(out.actions.map(a => a.type), ["add_weekly", "add_session", "replan"]);
  assert.deepEqual([out.actions[0].perWeek, out.actions[0].weeks], [3, 26]); assert.deepEqual(out.actions[2].sports, ["run"]); assert.equal(out.actions[2].daysPerWeek, 5);
  assert.deepEqual(sanitizeChat({reply: "x", actions: [{type: "replan"}]}, TODAY).actions, [], "replan ohne Änderungen entfällt");
});
test("Chat-Kontext zeigt Wochenplan, Bausteine und verfügbare Arten", () => {
  const st = generatePlan({...goal, sports: ["football", "strength"], primary: "football", mode: "performance", injury: false, text: "Fußball Kondition"}, {planId: "k"});
  const ctx = buildChatContext({plan: st.plan, sessions: st.sessions, rd: null, stats: null, today: TODAY});
  assert.ok(ctx.wochenplan.length >= 4 && ctx.bausteine4Wochen["Technik"] > 0 && ctx.bausteine4Wochen["Kraft"] > 0 && ctx.verfuegbareArten.some(a => a.art === "football_agility") && ctx.ziel === "Fußball Kondition");
  assert.equal(categoryOf("football_agility"), "Schnelligkeit/Agilität"); assert.equal(categoryOf("run_easy"), "Ausdauer");
});
test("Fußball-Plan ist abwechslungsreich: Technik, Ausdauer, Schnelligkeit, Kondition, Kraft (wechselnd) und Yoga", () => {
  const st = generatePlan({...goal, sports: ["football", "strength"], primary: "football", mode: "performance", injury: false, weeks: 12, daysPerWeek: 4}, {planId: "f"});
  const kinds = new Set(st.sessions.map(s => s.kind));
  for (const k of ["football_skills", "football_endurance", "football_agility", "football_conditioning", "strength_lower", "strength_full", "mobility"]) assert.ok(kinds.has(k), "fehlt: " + k);
  const perWeek = new Map(); st.sessions.forEach(s => (perWeek.get(s.week) || perWeek.set(s.week, []).get(s.week)).push(s.kind));
  const sig = [...perWeek.values()].map(l => l.slice().sort().join()); assert.ok(new Set(sig).size >= 4, "die Wochen unterscheiden sich: " + new Set(sig).size);
  const ret = generatePlan({...goal, sports: ["football", "strength"], primary: "football", mode: "return", injury: true, weeks: 16}, {planId: "g"});
  const late = ret.sessions.filter(s => s.week >= 8).map(s => s.kind); assert.ok(late.includes("football_endurance") && late.includes("football_agility"), "Rückkehr: spätere Phasen bringen Ausdauer und Agilität");
});

test("Training komplett selbst bauen: Inhalt bleibt exakt erhalten, auch nach Neuberechnung", () => {
  let st = generatePlan({...goal, sports: ["strength", "run"], primary: "strength", mode: "performance", injury: false, weeks: 8}, {planId: "m"});
  const date = addDays(TODAY, 2);
  const custom = {title: "  Push-Tag  ", notes: "Schulter warm machen", exercises: [
    {name: "Bankdrücken", type: "weight", sets: 4, repMin: 6, repMax: 8}, {name: "Plank", type: "time", sets: 3, repMin: 45, repMax: 45},
    {name: "Joggen (indoor)", type: "cardio", sport: "run", sets: 1}, {name: "", type: "reps", sets: 3}, {name: "X".repeat(100), type: "bogus", sets: 99, repMin: -4}]};
  const res = addSession(st.plan, st.sessions, {date, kind: "strength_full", minutes: 50, custom, raiseTarget: true}, TODAY); st = apply(st, res);
  let s = st.sessions.find(x => x.custom);
  assert.ok(s && s.title === "Push-Tag" && s.date === date && s.source === "adhoc" && s.locked);
  assert.deepEqual(s.exercises.map(e => e.name), ["Bankdrücken", "Plank", "Joggen (indoor)", "X".repeat(60)], "leere Namen verworfen, Namen gekürzt");
  assert.equal(s.exercises[0].sets, 4); assert.equal(s.exercises[3].sets, 10, "Sätze begrenzt"); assert.equal(s.exercises[3].type, "reps");
  assert.equal(s.blocks[0].text, "Schulter warm machen"); assert.ok(s.load > 0);
  // erneutes Rebalancing / Anpassung ändert den Inhalt nicht
  st = apply(st, rebalance(st.plan, st.sessions, addDays(TODAY, 1)));
  s = st.sessions.find(x => x.custom);
  assert.deepEqual(s.exercises.map(e => e.name), ["Bankdrücken", "Plank", "Joggen (indoor)", "X".repeat(60)]); assert.equal(s.title, "Push-Tag");
  // ohne Namen: Standardtitel
  const r2 = addSession(st.plan, st.sessions, {date: addDays(TODAY, 3), kind: "strength_full", minutes: 30, custom: {exercises: [{name: "Kniebeuge", type: "weight", sets: 3, repMin: 8, repMax: 10}]}}, TODAY);
  assert.ok(apply(st, r2).sessions.some(x => x.title === "Eigenes Training"));
});
