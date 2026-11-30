// Optionale Spielelemente: Level/XP, Wochen-Quests, Serie mit Schonfrist, persönliche Bestwerte, Fähigkeiten, Saison.
// Alles wird aus den vorhandenen Daten berechnet (nichts zusätzlich gespeichert) und belohnt Regelmäßigkeit statt Umfang um jeden Preis.
import {addDays, weekStart, diffDays} from "./dates.js";
import {actualLoad} from "./adapt.js";
import {kindInfo, EXERCISES} from "./catalog.js";
import {computeStats} from "./stats.js";
import {routeOf, journeyProgress, volumeEquivalent, liftEquivalent} from "./journeys.js";

const done = sessions => sessions.filter(s => s.status === "done");
const minutes = s => Number(s.log && s.log.durationMin) || s.durationMin || 0;
const km = s => Number(s.log && s.log.distanceKm) || 0;
const hash = str => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const f1 = v => Math.round(v * 10) / 10;

/* ---------- 1. XP und Level ---------- */
export const sessionXp = s => { const base = Math.round(actualLoad(s) / 4); return kindInfo(s.kind).group === "recovery" ? Math.max(8, base) : Math.max(5, base); }; // Erholung wird nicht schlechter belohnt als Training
const need = level => 100 + 40 * (level - 1);
export const TITLES = [[1, "Einsteiger"], [3, "Aktiv"], [5, "Beständig"], [8, "Ausdauernd"], [12, "Athlet"], [18, "Meister"]];
export function levelOf(xp) {
  let level = 1, rest = Math.max(0, Math.round(xp));
  while (rest >= need(level)) { rest -= need(level); level++; }
  const title = TITLES.filter(([l]) => level >= l).pop()[1];
  return {level, title, into: rest, need: need(level), xp: Math.round(xp), pct: Math.round(rest / need(level) * 100)};
}

/* ---------- 2. Wochen-Quests ---------- */
const QUESTS = [
  {id: "keys", title: "Alle Schlüsseleinheiten", text: "Schaffe alle wichtigen Einheiten der Woche.", eligible: c => c.keys.total > 0, progress: c => [c.keys.done, c.keys.total]},
  {id: "volume", title: "90 % des Wochenziels", text: "Erreiche mindestens 90 % der geplanten Belastung.", eligible: c => c.target > 0, progress: c => [Math.min(100, Math.round(c.load / c.target * 100)), 90], pct: true},
  {id: "mobility", title: "Eine Einheit Yoga oder Mobility", text: "Gönne deinem Körper Beweglichkeit und Erholung.", eligible: () => true, progress: c => [Math.min(1, c.mobility), 1]},
  {id: "variety", title: "Zwei Sportarten", text: "Mische mindestens zwei verschiedene Sportarten.", eligible: c => c.planSports >= 2, progress: c => [Math.min(2, c.sports), 2]},
  {id: "strength", title: "Kraft nicht auslassen", text: "Mach alle geplanten Krafteinheiten.", eligible: c => c.strength.total > 0, progress: c => [c.strength.done, c.strength.total]},
  {id: "days", title: "Drei aktive Tage", text: "Sei an mindestens drei Tagen aktiv.", eligible: c => c.planDays >= 3, progress: c => [Math.min(3, c.days), 3]}
];
export const QUEST_XP = 30, QUEST_ALL_BONUS = 20;
function weekCtx(plan, sessions, ws) {
  const week = sessions.filter(s => weekStart(s.date) === ws && s.status !== "skipped"), d = done(week);
  const keyOf = s => s.priority === "key" && s.kind !== "event";
  const keyItems = week.filter(s => keyOf(s)), strItems = week.filter(s => kindInfo(s.kind).group === "strength" && s.kind !== "strength_snack" && s.source === "plan");
  return {keys: {total: keyItems.length, done: keyItems.filter(s => s.status === "done").length}, strength: {total: strItems.length, done: strItems.filter(s => s.status === "done").length},
    target: Number((plan.meta.weekTargets || {})[ws]) || 0, load: d.reduce((a, s) => a + actualLoad(s), 0), mobility: d.filter(s => s.sport === "mobility").length,
    sports: new Set(d.map(s => s.sport)).size, days: new Set(d.map(s => s.date)).size, planSports: (plan.goal && plan.goal.sports || []).length, planDays: (plan.goal && plan.goal.daysPerWeek) || 0};
}
export function weekQuests(plan, sessions, ws) {
  const c = weekCtx(plan, sessions, ws), picks = QUESTS.filter(q => q.eligible(c)).sort((a, b) => hash(ws + a.id) - hash(ws + b.id)).slice(0, 3);
  return picks.map(q => { const [v, t] = q.progress(c); return {id: q.id, title: q.title, text: q.text, value: v, target: t, pct: q.pct, done: v >= t, xp: QUEST_XP}; });
}

/* ---------- 3. Serie mit Schonfrist ---------- */
export function streakWithShield(sessions, today) {
  const dates = done(sessions).map(s => s.date); if (!dates.length) return {weeks: 0, shieldsUsed: [], shieldFree: true};
  const weeks = new Set(dates.map(weekStart)), first = [...weeks].sort()[0], curWs = weekStart(today), used = new Set(), usedList = [];
  let w = weeks.has(curWs) ? curWs : addDays(curWs, -7), n = 0;
  while (w >= first) {
    if (weeks.has(w)) n++;
    else { const m = w.slice(0, 7); if (used.has(m)) break; used.add(m); usedList.push(w); }
    w = addDays(w, -7);
  }
  return {weeks: n, shieldsUsed: usedList, shieldFree: !used.has(curWs.slice(0, 7))};
}

/* ---------- 4. Persönliche Bestwerte ---------- */
export function computePBs(sessions, garmin = {daily: []}, today) {
  const d = done(sessions), out = [], best = (id, label, unit, val, date, extra = {}) => { if (val != null && val > 0) out.push({id, label, unit, value: val, date, ...extra}); };
  const maxBy = (list, f) => list.reduce((m, s) => f(s) > (m ? f(m) : 0) ? s : m, null);
  const longest = maxBy(d, minutes); if (longest) best("longest", "Längste Einheit", "Min", minutes(longest), longest.date, {title: longest.title});
  for (const [sp, name] of [["run", "Laufen"], ["bike", "Radfahren"]]) {
    const l = d.filter(s => s.sport === sp), far = maxBy(l, km); if (far) best("dist_" + sp, `Längste Distanz ${name}`, "km", f1(km(far)), far.date);
    if (sp === "run") { const p = l.filter(s => km(s) >= 3 && minutes(s) > 0).map(s => ({s, pace: minutes(s) / km(s)})).sort((a, b) => a.pace - b.pace)[0]; if (p) out.push({id: "pace_run", label: "Schnellster Schnitt (ab 3 km)", unit: "Min/km", value: Math.round(p.pace * 100) / 100, date: p.s.date, lower: true}); }
  }
  const wk = new Map(); d.forEach(s => wk.set(weekStart(s.date), (wk.get(weekStart(s.date)) || 0) + minutes(s)));
  const bw = [...wk.entries()].sort((a, b) => b[1] - a[1])[0]; if (bw) best("week", "Meiste Trainingszeit in einer Woche", "Min", bw[1], bw[0]);
  const ex = new Map(); d.forEach(s => (s.exercises || []).forEach((e, i) => { const l = s.log && s.log.sets && s.log.sets[i]; if (!Array.isArray(l)) return; l.forEach(x => { const w = parseFloat(String(x.weight ?? "").replace(",", ".")), r = parseFloat(x.reps); if (Number.isFinite(w) && w > 0 && Number.isFinite(r) && r > 0 && (!ex.has(e.name) || w > ex.get(e.name).w)) ex.set(e.name, {w, date: s.date}); }); }));
  [...ex.entries()].sort((a, b) => b[1].w - a[1].w).slice(0, 5).forEach(([name, v]) => best("ex_" + name, name, "kg", v.w, v.date));
  const vo = (garmin.daily || []).filter(x => x.vo2max != null); if (vo.length) { const m = vo.reduce((a, b) => b.vo2max > a.vo2max ? b : a); best("vo2", "VO₂max", "", m.vo2max, m.date); }
  return out.map(p => ({...p, recent: !!today && p.date >= addDays(today, -7)}));
}
// Neue Bestwerte, die durch eine Einheit entstanden sind (für den Hinweis direkt nach dem Training)
export function newRecords(sessionsBefore, sessionsAfter, garmin) {
  const prev = new Map(computePBs(sessionsBefore, garmin).map(p => [p.id, p]));
  return computePBs(sessionsAfter, garmin).filter(p => { const o = prev.get(p.id); return o && (p.lower ? p.value < o.value : p.value > o.value); });
}

/* ---------- 5. Fähigkeiten ---------- */
const WEIGHTED_GYM = new Set(EXERCISES.filter(e => e.tier === 2 && e.type === "weight").map(e => e.name));
function skillCtx(sessions, garmin) {
  const d = done(sessions), acts = (garmin && garmin.activities) || [];
  const sp = s => d.filter(x => x.sport === s);
  const dist = s => Math.max(0, ...sp(s).map(km));
  const dur = s => Math.max(0, ...sp(s).map(minutes));
  let anyWeight = false, gym = false, maxGain = 0; const first = new Map(), top = new Map();
  d.forEach(s => (s.exercises || []).forEach((e, i) => { const l = s.log && s.log.sets && s.log.sets[i]; if (!Array.isArray(l)) return; l.forEach(x => { const w = parseFloat(String(x.weight ?? "").replace(",", ".")), r = parseFloat(x.reps);
    if (Number.isFinite(w) && w > 0 && r > 0) { anyWeight = true; if (WEIGHTED_GYM.has(e.name)) gym = true; if (!first.has(e.name)) first.set(e.name, w); top.set(e.name, Math.max(top.get(e.name) || 0, w)); } }); }));
  first.forEach((w, n) => { maxGain = Math.max(maxGain, (top.get(n) || 0) - w); });
  return {d, acts, sp, dist, dur, anyWeight, gym, maxGain, count: (k) => d.filter(x => k.includes(x.kind)).length};
}
const T = (id, sport, label, hint, test) => ({id, sport, label, hint, test});
const TREE = [
  T("run5", "run", "5 km am Stück", "Eine Laufeinheit mit mindestens 5 km", c => c.dist("run") >= 5), T("run10", "run", "10 km am Stück", "Eine Laufeinheit mit mindestens 10 km", c => c.dist("run") >= 10),
  T("run60", "run", "60 Minuten laufen", "Eine Laufeinheit über 60 Minuten", c => c.dur("run") >= 60), T("runq", "run", "Erste Tempoeinheit", "Eine Tempo- oder Intervall-Laufeinheit", c => c.count(["run_tempo", "run_intervals"]) > 0),
  T("runh", "run", "Halbmarathon-Distanz", "Eine Laufeinheit über 21 km", c => c.dist("run") >= 21),
  T("bike25", "bike", "25 km Rad", "Eine Radeinheit mit mindestens 25 km", c => c.dist("bike") >= 25), T("bike50", "bike", "50 km Rad", "Eine Radeinheit mit mindestens 50 km", c => c.dist("bike") >= 50),
  T("bike2h", "bike", "2 Stunden im Sattel", "Eine Radeinheit über 120 Minuten", c => c.dur("bike") >= 120), T("bike100", "bike", "100 km Rad", "Eine Radeinheit mit mindestens 100 km", c => c.dist("bike") >= 100),
  T("swim05", "swim", "500 m schwimmen", "Eine Schwimmeinheit mit mindestens 0,5 km", c => c.dist("swim") >= 0.5), T("swim1", "swim", "1 km schwimmen", "Eine Schwimmeinheit mit mindestens 1 km", c => c.dist("swim") >= 1), T("swim2", "swim", "2 km schwimmen", "Eine Schwimmeinheit mit mindestens 2 km", c => c.dist("swim") >= 2),
  T("str1", "strength", "Erste Krafteinheit", "Eine Krafteinheit abschließen", c => c.sp("strength").length >= 1), T("strw", "strength", "Erstes Zusatzgewicht", "Eine Übung mit Gewicht eintragen", c => c.anyWeight),
  T("str10", "strength", "10 Krafteinheiten", "Zehn Krafteinheiten abschließen", c => c.sp("strength").length >= 10), T("strgym", "strength", "Studio-Level", "Eine Maschinen- oder Langhantelübung mit Gewicht", c => c.gym),
  T("strgain", "strength", "+10 kg", "Bei einer Übung 10 kg mehr als zu Beginn", c => c.maxGain >= 10),
  T("cl1", "climb", "Erste Boulder-Einheit", "Eine Bouldereinheit abschließen", c => c.sp("climb").length >= 1), T("cl5", "climb", "5 Boulder-Einheiten", "Fünf Bouldereinheiten abschließen", c => c.sp("climb").length >= 5), T("clp", "climb", "Projekt-Einheit", "Eine Einheit „Projekte & Kraft“", c => c.count(["climb_hard"]) > 0),
  T("yo5", "mobility", "5 Mobility-Einheiten", "Fünf Yoga- oder Mobility-Einheiten", c => c.sp("mobility").length >= 5), T("yo20", "mobility", "20 Mobility-Einheiten", "Zwanzig Yoga- oder Mobility-Einheiten", c => c.sp("mobility").length >= 20)
];
export function computeSkills(sessions, garmin, plan) {
  const c = skillCtx(sessions, garmin), planSports = new Set((plan && plan.goal && plan.goal.sports) || []), groups = [];
  for (const sport of [...new Set(TREE.map(t => t.sport))]) {
    const nodes = TREE.filter(t => t.sport === sport).map(t => ({id: t.id, label: t.label, hint: t.hint, done: !!t.test(c)})), any = nodes.some(n => n.done);
    if (!planSports.has(sport) && !any) continue;
    const next = nodes.findIndex(n => !n.done); nodes.forEach((n, i) => { n.next = i === next; });
    groups.push({sport, nodes, done: nodes.filter(n => n.done).length, total: nodes.length});
  }
  return groups;
}

/* ---------- 6. Saison / Reise ---------- */
export function seasonOf(plan, today) {
  if (!plan || !plan.meta || !Array.isArray(plan.meta.phases) || !plan.meta.phases.length) return null;
  const idx = Math.floor(diffDays(weekStart(today), weekStart(plan.startDate)) / 7), phases = plan.meta.phases, total = phases[phases.length - 1].toWeek + 1;
  const list = phases.map((p, i) => ({name: p.name, focus: p.focus, from: p.fromWeek, to: p.toWeek, state: idx > p.toWeek ? "done" : idx >= p.fromWeek ? "current" : "next", pct: idx > p.toWeek ? 100 : idx < p.fromWeek ? 0 : Math.round((idx - p.fromWeek) / (p.toWeek - p.fromWeek + 1) * 100)}));
  const cur = Math.max(0, list.findIndex(p => p.state === "current")), ev = plan.goal && plan.goal.event && plan.goal.event.date;
  return {phases: list, current: list.some(p => p.state === "current") ? cur : (idx < 0 ? 0 : list.length - 1), weekNo: Math.max(0, Math.min(total, idx + 1)), totalWeeks: total, pct: Math.max(0, Math.min(100, Math.round((idx + 1) / total * 100))),
    daysToEvent: ev ? diffDays(ev, today) : null, finished: idx >= total};
}

/* ---------- Gesamt ---------- */
export function computeGame({plan, sessions, garmin, today, journeyId}) {
  const all = sessions, d = done(all);
  let xp = d.reduce((a, s) => a + sessionXp(s), 0);
  const cur = weekStart(today), first = d.length ? weekStart(d.map(s => s.date).sort()[0]) : cur, pastQuests = []; let questXp = 0;
  if (plan) for (let w = first; w <= cur; w = addDays(w, 7)) { const qs = weekQuests(plan, all, w), full = qs.length > 0 && qs.every(q => q.done); if (w < cur) { questXp += qs.filter(q => q.done).length * QUEST_XP + (full ? QUEST_ALL_BONUS : 0); pastQuests.push({week: w, done: qs.filter(q => q.done).length, total: qs.length}); } }
  const quests = plan ? weekQuests(plan, all, cur) : [], curDone = quests.filter(q => q.done).length;
  questXp += curDone * QUEST_XP + (quests.length && curDone === quests.length ? QUEST_ALL_BONUS : 0);
  xp += questXp;
  const stats = computeStats({sessions: all, garmin, today}), route = routeOf(journeyId), pbs = computePBs(all, garmin, today), top = pbs.filter(p => p.id.startsWith("ex_")).sort((a, b) => b.value - a.value)[0];
  const weight = {volume: stats.strength.volume, equiv: volumeEquivalent(stats.strength.volume), top: top ? {name: top.label, kg: top.value, equiv: liftEquivalent(top.value)} : null};
  return {route, journey: journeyProgress(route, stats.total.distance), weight, level: levelOf(xp), quests, questsDone: curDone, streak: streakWithShield(all, today), pbs, skills: computeSkills(all, garmin, plan), season: seasonOf(plan, today)};
}
