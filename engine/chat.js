// Coach-Chat: Kontext für die KI (kompakt, ohne unnötige persönliche Daten) und Prüfung der KI-Antwort.
// Die KI darf Änderungen nur VORSCHLAGEN; ausgeführt wird nur, was hier als gültige Aktion durchkommt und der Nutzer bestätigt.
import {KINDS, PICKABLE_SPORTS} from "./catalog.js";
import {addDays} from "./dates.js";

export const CHAT_KINDS = Object.keys(KINDS).filter(k => !["event", "custom", "strength_snack", "run_walkrun"].includes(k));
export const CHAT_ACTIONS = ["swap", "skip", "scale", "move_today", "rule", "add_weekly", "add_session", "replan"];
const MAX_ACTIONS = 3;

export function sanitizeChat(data, today = new Date().toISOString().slice(0, 10)) {
  const reply = String((data && data.reply) ?? "").trim().slice(0, 1800);
  const actions = [];
  for (const a of Array.isArray(data && data.actions) ? data.actions : []) {
    if (!a || !CHAT_ACTIONS.includes(a.type) || actions.length >= MAX_ACTIONS) continue;
    const label = String(a.label || "").trim();
    if (a.type === "rule") { // dauerhafte Planregel: Arten/Sportarten müssen gültig sein, Datum nicht in der Vergangenheit und höchstens 2 Jahre voraus
      const kinds = (Array.isArray(a.kinds) ? a.kinds : []).filter(k => CHAT_KINDS.includes(k)).slice(0, 5), sports = (Array.isArray(a.sports) ? a.sports : []).filter(s => PICKABLE_SPORTS.includes(s)).slice(0, 2);
      if ((!kinds.length && !sports.length) || actions.some(x => x.type === "rule")) continue;
      let until = null, from = null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.from || "")) { if (a.from > addDays(today, 730)) continue; from = a.from > today ? a.from : null; }
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.until || "")) { if (a.until < today || a.until > addDays(today, 730)) continue; until = a.until; }
      actions.push({type: "rule", label: label.slice(0, 70) || "Planregel anlegen", kinds, sports, from, until, replace: CHAT_KINDS.includes(a.replace) ? a.replace : "auto"});
      continue;
    }
    if (a.type === "add_weekly") { // Einheit wiederkehrend in den Plan aufnehmen
      if (!CHAT_KINDS.includes(a.kind)) continue;
      actions.push({type: "add_weekly", label: label.slice(0, 70) || `${KINDS[a.kind].label} aufnehmen`, kind: a.kind, perWeek: Math.max(1, Math.min(3, Math.round(Number(a.perWeek)) || 1)), weeks: Math.max(1, Math.min(26, Math.round(Number(a.weeks)) || 6)), minutes: Number.isFinite(Number(a.minutes)) && Number(a.minutes) >= 15 && Number(a.minutes) <= 120 ? Math.round(Number(a.minutes)) : null});
      continue;
    }
    if (a.type === "add_session") { // einzelne Einheit an einem Datum
      if (!CHAT_KINDS.includes(a.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(a.date || "") || a.date < today || a.date > addDays(today, 120)) continue;
      actions.push({type: "add_session", label: label.slice(0, 70) || `${KINDS[a.kind].label} hinzufügen`, kind: a.kind, date: a.date, minutes: Number.isFinite(Number(a.minutes)) && Number(a.minutes) >= 15 && Number(a.minutes) <= 120 ? Math.round(Number(a.minutes)) : 45});
      continue;
    }
    if (a.type === "replan") { // Plan ab heute mit geänderten Eckdaten neu aufsetzen
      const p = {}, sports = (Array.isArray(a.sports) ? a.sports : []).filter(s => PICKABLE_SPORTS.includes(s)).slice(0, 5);
      if (sports.length) p.sports = [...new Set(sports)];
      if (Number.isFinite(Number(a.daysPerWeek)) && Number(a.daysPerWeek) >= 1 && Number(a.daysPerWeek) <= 7) p.daysPerWeek = Math.round(Number(a.daysPerWeek));
      if (Number.isFinite(Number(a.minutesPerSession)) && Number(a.minutesPerSession) >= 20 && Number(a.minutesPerSession) <= 120) p.minutesPerSession = Math.round(Number(a.minutesPerSession));
      if (!Object.keys(p).length || actions.some(x => x.type === "replan")) continue;
      actions.push({type: "replan", label: label.slice(0, 70) || "Plan neu aufsetzen", ...p});
      continue;
    }
    const out = {type: a.type, label: label.slice(0, 48)};
    if (a.type === "swap") { if (!CHAT_KINDS.includes(a.kind)) continue; out.kind = a.kind; }
    if (a.type === "scale") { const f = Number(a.factor); if (!Number.isFinite(f)) continue; out.factor = Math.min(1.25, Math.max(0.6, Math.round(f * 100) / 100)); }
    if (!out.label) out.label = {swap: "Einheit tauschen", skip: "Einheit auslassen", scale: "Dauer anpassen", move_today: "Heute machen"}[a.type];
    actions.push(out);
  }
  return {reply, actions};
}

// Grobe Bausteine eines Plans (für den Überblick des Coaches und zum Erkennen von Lücken)
export function categoryOf(kind) {
  const i = KINDS[kind] || KINDS.custom;
  if (kind === "football_agility") return "Schnelligkeit/Agilität"; if (kind === "football_skills") return "Technik";
  if (kind === "football_conditioning" || kind === "team_match") return "Kondition/Spiel";
  if (i.group === "strength") return "Kraft"; if (i.sport === "mobility") return "Mobility/Yoga";
  if (i.sport === "walk") return "Gehen"; return "Ausdauer";
}
export function buildChatContext({plan, sessions, rd, stats, today}) {
  const planned = sessions.filter(s => s.status === "planned" && s.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
    .map(s => ({datum: s.date, titel: s.title, art: s.kind, minuten: s.durationMin, intensitaet: s.intensity, angepasst: s.auto ? s.auto.reason : undefined}));
  const done = sessions.filter(s => s.status === "done").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
    .map(s => ({datum: s.date, titel: s.title, minuten: Number(s.log && s.log.durationMin) || s.durationMin, rpe: s.log && s.log.rpe != null ? s.log.rpe : null, schmerz: s.log && s.log.pain != null ? s.log.pain : null, quelle: s.source === "garmin" ? "Garmin" : "manuell"}));
  const g = plan && plan.goal || {};
  return {heute: today,
    plan: plan ? {titel: plan.title, modus: g.mode, niveau: g.level, sportarten: g.sports, event: g.event && g.event.preset, eventdatum: g.event && g.event.date, tageProWoche: g.daysPerWeek, beschwerden: !!g.injury, phasen: (plan.meta.phases || []).map(p => p.name)} : null,
    wochenplan: sessions.filter(s => s.status === "planned" && s.date >= today && s.date <= addDays(today, 13)).sort((a, b) => a.date.localeCompare(b.date)).map(s => ({datum: s.date, art: s.kind, titel: s.title, minuten: s.durationMin})),
    bausteine4Wochen: (() => { const m = {}; sessions.filter(s => s.status === "planned" && s.date >= today && s.date <= addDays(today, 27)).forEach(s => { const c = categoryOf(s.kind); m[c] = (m[c] || 0) + 1; }); return m; })(),
    ziel: g.text ? String(g.text).slice(0, 300) : undefined, einschraenkungen: g.limitations ? String(g.limitations).slice(0, 200) : undefined,
    verfuegbareArten: CHAT_KINDS.map(k => ({art: k, bezeichnung: KINDS[k].label})),
    naechsteEinheiten: planned, letzteEinheiten: done,
    erholung: rd ? {score: rd.score, stufe: rd.level, hinweise: rd.factors.map(f => f.text), schritte: rd.steps, stressGestern: rd.stress, vo2max: rd.vo2max} : null,
    belastung: stats && stats.workload && stats.workload.ratio != null ? {verhaeltnis7zu28: stats.workload.ratio, stufe: stats.workload.level} : null,
    artenImPlan: (() => { const m = new Map(); sessions.filter(x => x.status === "planned" && x.date >= today).forEach(x => { const e = m.get(x.kind) || {art: x.kind, bezeichnung: (KINDS[x.kind] || {}).label || x.kind, anzahl: 0, bis: x.date}; e.anzahl++; e.bis = x.date; m.set(x.kind, e); }); return [...m.values()].slice(0, 10); })(),
    regeln: plan ? (plan.meta.rules || []).map(r => ({arten: r.kinds, sportarten: r.sports, bis: r.until, ersatz: r.replaceWith})) : [],
    kraftziele: plan ? Object.entries(plan.meta.targets || {}).slice(0, 6).map(([n, t]) => ({uebung: n, gewichtKg: t.weight, wiederholungen: t.reps, sekunden: t.seconds})) : []};
}
