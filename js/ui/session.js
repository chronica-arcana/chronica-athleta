import {html, useState, useEffect} from "../../vendor/preact-htm.js";
import {loadDraft, saveDraft, clearDraft, hasContent} from "../drafts.js";
import {Sheet, Seg, Icon, SportMark, INTENSITY_TXT, Option, Row, fmtNum} from "./common.js";
import * as S from "../store.js";
import {SPORTS, KINDS, kindInfo, kindsOfSport, PICKABLE_SPORTS, EXERCISES, EQUIPMENT_TIERS} from "../../engine/catalog.js";
import {MuscleMap, SessionMuscles} from "./muscles.js";
import {musclesOfSession} from "../../engine/muscles.js";
import {exerciseGuide} from "../../engine/exercise-guide.js";
import {fmtShort, addDays, DAY_SHORT, dow, weekStart} from "../../engine/dates.js";

const ACTION = {increase_weight: ["Mehr Gewicht", "good"], increase_reps: ["Mehr Wiederholungen", "good"], hold: ["Halten", "warn"], reduce: ["Reduzieren", "bad"]};
const targetText = ex => ex.type === "time" ? (ex.nextSeconds != null ? `${ex.nextSeconds} Sek.` : "–") : [ex.nextWeight != null ? `${fmtNum(ex.nextWeight)} kg` : "", ex.nextReps != null ? `${ex.nextReps} Wdh.` : ""].filter(Boolean).join(" × ") || "–";
const exTag = e => e.type === "cardio" ? "Zeit & Distanz" : `${e.sets} × ${e.repMin}${e.repMax !== e.repMin ? "–" + e.repMax : ""}${e.type === "time" ? " Sek." : ""}`;
const cardioText = l => { const x = Array.isArray(l) ? l[0] : null; return x ? [x.minutes ? x.minutes + " Min" : "", x.km ? String(x.km).replace(".", ",") + " km" : ""].filter(Boolean).join(" · ") : "Zeit und Distanz beim Loggen eintragen"; };
const loggedText = l => Array.isArray(l) && l.length ? l.map(x => x.seconds ? x.seconds + " Sek." : [x.weight ? String(x.weight).replace(".", ",") + " kg" : "", x.reps ? x.reps + " Wdh." : ""].filter(Boolean).join(" × ")).filter(Boolean).join(" · ") : "";
const hasSet = x => x && (x.reps || x.seconds || x.minutes);
const tgtLabel = t => t.seconds != null ? t.seconds + " Sek." : [t.weight != null ? fmtNum(t.weight) + " kg" : "", t.reps != null ? t.reps + " Wdh." : ""].filter(Boolean).join(" × ");
const sportOptions = () => PICKABLE_SPORTS.map(s => ({value: s, label: SPORTS[s].label}));

export function AnalysisCard({a, sessionId}) {
  if (!a) return null;
  return html`<div class=${"stack zone " + a.zone}>
    <div class="row between"><span class="label">${a.source === "ki" ? "KI-Coach" : "Coach"}</span>${a.applied ? html`<span class="tag good">im Plan übernommen</span>` : null}</div>
    <h3 style="font-size:1.05rem;line-height:1.4">${a.summary}</h3>
    ${a.aiError && html`<div class="note">KI nicht erreichbar, es wird die Regel-Empfehlung gezeigt. <span class="faint">${a.aiError}</span></div>`}
    ${a.limited && html`<div class="note">Einzelne KI-Vorschläge wurden durch Sicherheitsregeln begrenzt (max. +10 % Gewicht, keine Steigerung bei Schmerz oder hoher Belastung).</div>`}
    ${(a.exercises || []).length > 0 && html`<div>${a.exercises.map(ex => { const [lb, cl] = ACTION[ex.action] || ACTION.hold; return html`<div class="rec"><div class="grow"><div class="bold">${ex.name}</div><div class="small muted">${ex.reason}</div></div>
      <div style="text-align:right;flex:none"><span class=${"tag " + cl}>${lb}</span><div class="small bold" style="margin-top:6px">${targetText(ex)}</div></div></div>`; })}</div>`}
    <div class="stack tight"><span class="label">Nächste Einheiten</span><p class="small">${a.advice}</p></div>
    ${a.tips && a.tips.length ? html`<ul class="small muted" style="margin:0;padding-left:18px">${a.tips.map(t => html`<li>${t}</li>`)}</ul>` : null}
    ${!a.applied && html`<button class="btn primary" onClick=${() => S.applyAnalysis(sessionId)}>In den Plan übernehmen</button>`}
    <p class="tiny faint">Keine medizinische Beratung oder Freigabe. Bei Schmerzen nicht steigern.</p></div>`;
}

export function LogSheet({session, onClose}) {
  const s = session, plan = S.activePlan(), g = S.garminContext(s.date, s.sport), act = g.activities[0];
  const caution = plan && (plan.meta.mode === "return" || (plan.goal && plan.goal.injury)), prev = s.log || {};
  const [draft] = useState(() => loadDraft(s.id)), d0 = {...(draft || {})};
  if (prev.durationMin != null) { delete d0.dur; delete d0.dist; delete d0.hr; delete d0.garminId; } // schon abgeschlossen (z. B. aus Garmin): Entwurf darf diese Werte nicht überschreiben
  const fromGarmin = !!act && prev.durationMin == null && d0.dur === undefined; // passende Garmin-Aktivität wird automatisch übernommen
  const [dur, setDur] = useState(d0.dur ?? prev.durationMin ?? (fromGarmin ? Math.round(act.durationMin) : s.durationMin)), [dist, setDist] = useState(d0.dist ?? prev.distanceKm ?? (fromGarmin && act.distanceKm ? act.distanceKm : "")), [hr, setHr] = useState(d0.hr ?? prev.avgHr ?? (fromGarmin && act.avgHr ? act.avgHr : ""));
  const [rpe, setRpe] = useState(d0.rpe ?? prev.rpe ?? null), [pain, setPain] = useState(d0.pain !== undefined ? d0.pain : (prev.pain ?? (caution ? null : 0))), [notes, setNotes] = useState(d0.notes ?? prev.notes ?? "");
  const [sets, setSets] = useState(() => d0.sets || prev.sets || {}), [busy, setBusy] = useState(false), [result, setResult] = useState(null), [edit, setEdit] = useState(!act);
  const [extra, setExtra] = useState(() => Array.isArray(d0.extra) ? d0.extra : []), [picker, setPicker] = useState(false), [more, setMore] = useState(() => { const m = {...(d0.more || {})}, src = d0.sets || prev.sets || {}; (s.exercises || []).forEach((ex, i) => { const n = Array.isArray(src[i]) ? src[i].length : 0; if (ex.type !== "cardio" && n > ex.sets + (m[i] || 0)) m[i] = n - ex.sets; }); return m; });
  const [garminId, setGarminId] = useState(d0.garminId ?? prev.garminActivityId ?? (fromGarmin ? act.id : null)), [addonDone, setAddonDone] = useState(d0.addonDone ?? !!prev.addonDone);
  const restored = hasContent(draft);
  // Entwurf laufend speichern: nichts geht verloren, wenn das Fenster versehentlich geschlossen wird
  useEffect(() => { if (!result) saveDraft(s.id, {dur, dist, hr, rpe, pain, notes, sets, garminId, addonDone, extra, more}); }, [dur, dist, hr, rpe, pain, notes, sets, garminId, addonDone, extra, more]);
  const setVal = (i, j, k, v) => setSets(p => { const arr = (p[i] || []).slice(); arr[j] = {...(arr[j] || {}), [k]: v}; return {...p, [i]: arr}; });
  const submit = async () => {
    setBusy(true);
    const base = (s.exercises || []).length, clean = {}, kept = [];
    Object.entries(sets).forEach(([i, arr]) => { if (Number(i) < base) clean[i] = arr.filter(hasSet); });
    extra.forEach((ex, k) => { const done = (sets[base + k] || []).filter(hasSet); if (done.length) { clean[base + kept.length] = done; kept.push({name: ex.name, type: ex.type, sport: ex.sport, sets: Math.max(ex.sets, done.length), repMin: ex.repMin, repMax: ex.repMax, cue: ex.cue || "", added: true}); } });
    const log = {extraExercises: kept, durationMin: Number(dur) || s.durationMin, distanceKm: dist === "" ? null : Number(dist), avgHr: hr === "" ? null : Number(hr), rpe, pain, notes: notes.trim(), sets: clean, garminActivityId: garminId, addonDone: !!(s.addon && addonDone)};
    try { setResult(await S.finishSession(s.id, log)); clearDraft(s.id); } catch (e) { S.toast(e.message, "error"); }
    setBusy(false);
  };
  const allEx = [...(s.exercises || []), ...extra.map(e => ({...e, target: (plan && plan.meta.targets || {})[e.name]}))], base0 = (s.exercises || []).length;
  const exRows = allEx.map((ex, i) => { const t = ex.target; return html`<div class="ex stack tight" key=${i}>
    <div class="row between"><div class="bold">${ex.name}${i >= base0 && html` <span class="tag">neu</span>`}</div><span class="tag">${exTag(ex)}</span></div>
    ${t && html`<div class="target">Ziel: ${tgtLabel(t)}</div>`}
    <${ExerciseGuide} name=${ex.name} />
    ${ex.type === "cardio" ? html`<div class="grid2"><label class="field">Zeit (Min)<input type="number" inputmode="numeric" value=${((sets[i] || [])[0] || {}).minutes ?? ""} onInput=${e => setVal(i, 0, "minutes", e.target.value)} /></label><label class="field">Distanz (km)<input type="text" inputmode="decimal" value=${((sets[i] || [])[0] || {}).km ?? ""} onInput=${e => setVal(i, 0, "km", e.target.value.replace(",", "."))} /></label></div>` : Array.from({length: ex.sets + (i < base0 ? (more[i] || 0) : 0)}, (_, j) => { const cur = (sets[i] || [])[j] || {};
      return ex.type === "time" ? html`<div class="setgrid" key=${j}><span class="n">${j + 1}</span><input type="number" inputmode="numeric" placeholder=${t && t.seconds ? "Ziel " + t.seconds : "Sek."} value=${cur.seconds ?? ""} onInput=${e => setVal(i, j, "seconds", e.target.value)} /><span class="muted small">Sekunden</span></div>`
        : html`<div class="setgrid" key=${j}><span class="n">${j + 1}</span>${ex.type === "weight" ? html`<input type="text" inputmode="decimal" placeholder=${t && t.weight != null ? "Ziel " + fmtNum(t.weight) + " kg" : "kg"} value=${cur.weight ?? ""} onInput=${e => setVal(i, j, "weight", e.target.value)} />` : html`<span class="muted small">Körpergewicht</span>`}<input type="number" inputmode="numeric" placeholder=${t && t.reps != null ? "Ziel " + t.reps : "Wdh."} value=${cur.reps ?? ""} onInput=${e => setVal(i, j, "reps", e.target.value)} /></div>`; })}
    ${ex.type !== "cardio" && html`<div class="row" style="gap:6px"><button class="btn ghost sm" onClick=${() => i < base0 ? setMore(p => ({...p, [i]: (p[i] || 0) + 1})) : setExtra(p => p.map((x, k) => k === i - base0 ? {...x, sets: x.sets + 1} : x))}>+ Satz</button>
      ${(i < base0 ? (more[i] || 0) > 0 : ex.sets > 1) && html`<button class="btn ghost sm" onClick=${() => { const cnt = ex.sets + (i < base0 ? (more[i] || 0) : 0); setSets(p => { const arr = (p[i] || []).slice(0, cnt - 1); return {...p, [i]: arr}; }); if (i < base0) setMore(p => ({...p, [i]: (p[i] || 0) - 1})); else setExtra(p => p.map((x, k) => k === i - base0 ? {...x, sets: x.sets - 1} : x)); }}>− Satz</button>`}</div>`}</div>`; });
  return html`<${Sheet} title=${result ? "Auswertung" : "Training loggen"} onClose=${onClose}>
    ${result && html`<div class="stack"><${SessionMuscles} s=${S.state.sessions.find(x => x.id === s.id) || s} done=${true} /><${AnalysisCard} a=${S.state.sessions.find(x => x.id === s.id)?.analysis || result} sessionId=${s.id} /><button class="btn primary block" onClick=${onClose}>Fertig</button></div>`}
    ${!result && html`<div class="stack">
      <div><${SportMark} s=${s} /><div class="bold" style="font-size:1.1rem;margin-top:4px">${s.title}</div><div class="small muted">${fmtShort(s.date)} · geplant ${s.durationMin} Min</div></div>
      ${restored && html`<div class="note">Dein Entwurf wurde wiederhergestellt.</div>`}
      ${act ? html`<div class="note row between"><span><b>Aus Garmin:</b> ${act.name || act.type}, ${Math.round(Number(dur) || act.durationMin)} Min${dist ? ", " + String(dist).replace(".", ",") + " km" : ""}${hr ? ", Ø " + hr + " bpm" : ""}</span><button class="btn ghost sm" onClick=${() => setEdit(!edit)}>${edit ? "Fertig" : "Anpassen"}</button></div>`
        : s.sport !== "strength" && html`<div class="note">Keine Garmin-Aktivität für diesen Tag gefunden. Sie wird beim nächsten Sync automatisch übernommen, oder trag die Werte selbst ein.</div>`}
      ${(edit || !act) && html`<div class="grid2"><label class="field">Dauer (Min)<input type="number" inputmode="numeric" value=${dur} onInput=${e => setDur(e.target.value)} /></label>
        ${s.sport !== "strength" && html`<label class="field">Distanz (km)<input type="text" inputmode="decimal" value=${dist} onInput=${e => setDist(e.target.value.replace(",", "."))} /></label>`}</div>
      ${s.sport !== "strength" && html`<label class="field">Ø Puls (optional)<input type="number" inputmode="numeric" value=${hr} onInput=${e => setHr(e.target.value)} /></label>`}`}
      <div class="stack tight"><span class="label">Übungen</span>${exRows.length > 0 && html`<div>${exRows}</div>`}
        ${extra.length > 0 && html`<div class="row" style="flex-wrap:wrap;gap:6px">${extra.map((e, k) => html`<span class="row" style="gap:4px"><button class="btn ghost sm" aria-label=${"Entfernen " + e.name} onClick=${() => { setExtra(p => p.filter((_, j) => j !== k)); setSets(p => { const n = {}, b = (s.exercises || []).length; Object.entries(p).forEach(([i, v]) => { const ii = Number(i); if (ii < b + k) n[ii] = v; else if (ii > b + k) n[ii - 1] = v; }); return n; }); }}>Entfernen: ${e.name}</button></span>`)}</div>`}
        <button class="btn block" onClick=${() => setPicker(true)}><${Icon} name="plus" size=${16} /> Übung hinzufügen</button></div>
      ${picker && html`<${AddExerciseSheet} have=${allEx.map(e => e.name)} onClose=${() => setPicker(false)} onPick=${ex => { setExtra(p => [...p, ex]); setPicker(false); }} />`}
      ${s.addon && html`<label class="check"><input type="checkbox" checked=${addonDone} onChange=${e => setAddonDone(e.target.checked)} /><span>Kraft-Snack (${s.addon.minutes} Min) gemacht</span></label>`}
      <div class="stack tight"><span class="label">Anstrengung (RPE)</span><div class="rpe">${Array.from({length: 10}, (_, i) => html`<button class=${rpe === i + 1 ? "sel" : ""} onClick=${() => setRpe(i + 1)}>${i + 1}</button>`)}</div><p class="tiny muted">1 sehr leicht · 5 moderat · 8 sehr anstrengend · 10 maximal</p></div>
      <div class="stack tight"><span class="label">Schmerz / Beschwerden${caution ? "" : " (optional)"}</span><div class="rpe" style="grid-template-columns:repeat(11,1fr)">${Array.from({length: 11}, (_, i) => html`<button class=${pain === i ? "sel" : ""} onClick=${() => setPain(i)}>${i}</button>`)}</div><p class="tiny muted">0 = beschwerdefrei. Ohne Wert gibt es im vorsichtigen Modus keine Steigerung.</p></div>
      <label class="field">Notizen<input type="text" maxlength="300" placeholder="Gefühl, Beschwerden, Wetter" value=${notes} onInput=${e => setNotes(e.target.value)} /></label>
      <button class="btn primary block" onClick=${submit} disabled=${busy}>${busy ? html`<span class="spin"></span> Wird ausgewertet` : "Abschließen & Empfehlung"}</button></div>`}
  <//>`;
}

export function SwapSheet({session, onClose}) {
  const [sport, setSport] = useState(session.sport === "event" ? "run" : session.sport), [kind, setKind] = useState(null), [min, setMin] = useState(null);
  const kinds = kindsOfSport(sport), chosen = kind && kinds.includes(kind) ? kind : kinds[0], info = kindInfo(chosen), typ = sport === "strength" ? null : S.typicalFor(sport);
  const eq = Math.max(15, Math.round(session.load / info.loadPerMin / 5) * 5), minutes = min ?? (typ ? typ.minutes : Math.min(eq, Math.round(session.durationMin * 1.3 / 5) * 5));
  return html`<${Sheet} title="Etwas anderes machen" onClose=${onClose}><div class="stack">
    <p class="muted small">Statt „${session.title}“. Der Rest der Woche passt sich an; ausgefallene Kraft wird später als kurzer Snack nachgeholt.</p>
    <${Seg} options=${sportOptions()} value=${sport} onChange=${v => { setSport(v); setKind(null); setMin(null); }} />
    <div class="choices">${kinds.map(k => html`<${Option} sel=${chosen === k} onClick=${() => { setKind(k); setMin(null); }}><div class="ot">${KINDS[k].label}</div><div class="tiny muted">${INTENSITY_TXT[KINDS[k].intensity]}</div><//>`)}</div>
    ${sport !== "strength" && html`<p class="tiny muted">${typ ? `Aus deinen Garmin-Aktivitäten: typisch ${typ.minutes} Min${typ.distanceKm ? ", " + String(typ.distanceKm).replace(".", ",") + " km" : ""}. Die Einheit wird nach dem Training automatisch aus Garmin übernommen.` : "Die Einheit wird nach dem Training automatisch aus Garmin übernommen."}</p>`}
    <label class="field"><span>Dauer: <b style="color:var(--text)">${minutes} Min</b>${typ ? "" : ` · gleiche Belastung ≈ ${eq} Min`}</span><input type="range" min="15" max="180" step="5" value=${minutes} onInput=${e => setMin(+e.target.value)} /></label>
    <button class="btn primary block" onClick=${async () => { await S.swap(session.id, chosen, minutes); onClose(); }}>Tauschen</button></div><//>`;
}
export function MoveSheet({session, onClose}) {
  const t = S.today(), days = Array.from({length: 21}, (_, i) => addDays(t, i));
  return html`<${Sheet} title="Verschieben auf" onClose=${onClose}><div class="grid2">${days.map(d => html`<${Option} compact=${true} sel=${d === session.date} onClick=${async () => { await S.move(session.id, d); onClose(); }}>${fmtShort(d)}<//>`)}</div><//>`;
}
export function AddSheet({date, onClose}) {
  const [mode, setMode] = useState("tpl");
  const [sport, setSport] = useState("run"), [kind, setKind] = useState(null), [d, setD] = useState(date || S.today()), [min, setMin] = useState(null), [done, setDone] = useState(false);
  const kinds = kindsOfSport(sport), chosen = kind && kinds.includes(kind) ? kind : kinds[0], typ = sport === "strength" ? null : S.typicalFor(sport);
  return html`<${Sheet} title="Training hinzufügen" onClose=${onClose}><div class="stack">
    <${Seg} options=${[{value: "tpl", label: "Aus Vorlage"}, {value: "manual", label: "Selbst bauen"}]} value=${mode} onChange=${setMode} />
    ${mode === "manual" ? html`<${ManualBuilder} date=${d} onDate=${setD} onClose=${onClose} />` : html`
    <p class="muted small">Etwas Spontanes vor? Der Plan gleicht die Wochenbelastung automatisch aus. Laufen, Radfahren, Schwimmen & Co. werden nach dem Training <b>automatisch aus Garmin</b> übernommen, du musst nichts eintragen. Nur Krafttraining loggst du selbst.</p>
    <${Seg} options=${S.sportsByUse(PICKABLE_SPORTS).map(s => ({value: s, label: SPORTS[s].label}))} value=${sport} onChange=${v => { setSport(v); setKind(null); setMin(null); }} />
    <div class="choices">${kinds.map(k => html`<${Option} sel=${chosen === k} onClick=${() => setKind(k)}><div class="ot">${KINDS[k].label}</div><div class="tiny muted">${INTENSITY_TXT[KINDS[k].intensity]}</div><//>`)}</div>
    <div class="grid2"><label class="field">Datum<input type="date" value=${d} onChange=${e => setD(e.target.value)} /></label><label class="field">Dauer (Min)<input type="number" inputmode="numeric" min="5" max="400" value=${min ?? (typ ? typ.minutes : 40)} onInput=${e => setMin(+e.target.value)} /></label></div>
    ${typ && html`<p class="tiny muted">Typisch für dich laut Garmin: ${typ.minutes} Min${typ.distanceKm ? ", " + String(typ.distanceKm).replace(".", ",") + " km" : ""}.</p>`}
    <label class="check"><input type="checkbox" checked=${done} onChange=${e => setDone(e.target.checked)} /><span>Schon erledigt${sport !== "strength" ? " (ohne Garmin)" : ""}</span></label>
    <button class="btn primary block" onClick=${async () => { const m = min ?? (typ ? typ.minutes : 40); await S.addSession({date: d, kind: chosen, minutes: m, done, log: done ? {durationMin: m} : null}); onClose(); }}>Hinzufügen</button>`}</div><//>`;
}
// Training komplett selbst zusammenstellen: Name, Datum, Dauer, beliebige Übungen (Kraft, Körpergewicht, Zeit, Ausdauer) mit Sätzen/Wiederholungen
function ManualBuilder({date, onDate, onClose}) {
  const [title, setTitle] = useState(""), [min, setMin] = useState(45), [notes, setNotes] = useState(""), [list, setList] = useState([]), [picker, setPicker] = useState(false), [busy, setBusy] = useState(false);
  const upd = (i, patch) => setList(p => p.map((e, k) => k === i ? {...e, ...patch} : e));
  const move = (i, dlt) => setList(p => { const a = p.slice(), j = i + dlt; if (j < 0 || j >= a.length) return p; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const kind = list.length && list.every(e => e.type === "cardio") ? (list[0].sport === "bike" ? "bike_easy" : "run_easy") : "strength_full";
  const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || lo));
  return html`<p class="muted small">Stell dein Training Übung für Übung zusammen. Es wird genau so gespeichert und kann wie jede andere Einheit geloggt werden. Der Plan berücksichtigt die Belastung.</p>
    <label class="field">Name<input type="text" maxlength="60" placeholder="z. B. Push-Tag oder Heimtraining" value=${title} onInput=${e => setTitle(e.target.value)} /></label>
    <div class="grid2"><label class="field">Datum<input type="date" value=${date} onChange=${e => onDate(e.target.value)} /></label><label class="field">Dauer (Min)<input type="number" inputmode="numeric" min="5" max="300" value=${min} onInput=${e => setMin(e.target.value)} /></label></div>
    <div class="stack tight"><span class="label">Übungen</span>
      ${list.length === 0 && html`<div class="note">Noch keine Übung. Füge unten die erste hinzu.</div>`}
      ${list.map((e, i) => html`<div class="ex stack tight" key=${i}>
        <div class="row between"><div class="bold">${e.name}</div><div class="row" style="gap:4px"><button class="btn ghost sm" aria-label="Nach oben" disabled=${i === 0} onClick=${() => move(i, -1)}>↑</button><button class="btn ghost sm" aria-label="Nach unten" disabled=${i === list.length - 1} onClick=${() => move(i, 1)}>↓</button><button class="btn ghost sm" aria-label=${"Entfernen " + e.name} onClick=${() => setList(p => p.filter((_, k) => k !== i))}>✕</button></div></div>
        ${e.type === "cardio" ? html`<p class="tiny muted">Zeit und Distanz trägst du beim Loggen ein.</p>` : html`<div class="grid2">
          <label class="field">Sätze<input type="number" inputmode="numeric" value=${e.sets} onInput=${ev => upd(i, {sets: num(ev.target.value, 1, 10)})} /></label>
          ${e.type === "time" ? html`<label class="field">Sekunden<input type="number" inputmode="numeric" value=${e.repMin} onInput=${ev => upd(i, {repMin: num(ev.target.value, 5, 600), repMax: num(ev.target.value, 5, 600)})} /></label>`
            : html`<label class="field">Wdh. (von–bis)<span class="row" style="gap:6px"><input type="number" inputmode="numeric" value=${e.repMin} onInput=${ev => upd(i, {repMin: num(ev.target.value, 1, 50)})} /><input type="number" inputmode="numeric" value=${e.repMax} onInput=${ev => upd(i, {repMax: num(ev.target.value, 1, 50)})} /></span></label>`}</div>`}
      </div>`)}
      <button class="btn block" onClick=${() => setPicker(true)}><${Icon} name="plus" size=${16} /> Übung hinzufügen</button></div>
    <${MuscleMap} load=${musclesOfSession({kind, exercises: list, durationMin: Number(min) || 45}, {})} title="Das wird trainiert" />
    <label class="field">Notizen (optional)<input type="text" maxlength="300" value=${notes} onInput=${e => setNotes(e.target.value)} /></label>
    ${picker && html`<${AddExerciseSheet} have=${list.map(e => e.name)} onClose=${() => setPicker(false)} onPick=${ex => { setList(p => [...p, ex]); setPicker(false); }} />`}
    <button class="btn primary block" disabled=${busy || list.length === 0 || date < "2000-01-01"} onClick=${async () => { setBusy(true); try { await S.addSession({date, kind, minutes: num(min, 5, 300), raiseTarget: true, custom: {title, exercises: list, notes}}); onClose(); } catch (e) { S.toast(e.message, "error"); setBusy(false); } }}>Training speichern</button>`;
}

export function AvailabilitySheet({ws, onClose}) {
  const t = S.today(), sess = S.planSessions().filter(s => weekStart(s.date) === ws && s.status === "planned" && s.date >= t);
  const [sel, setSel] = useState(() => [...new Set(sess.map(s => dow(s.date)))]);
  const days = DAY_SHORT.map((d, i) => ({i, d, date: addDays(ws, i), past: addDays(ws, i) < t}));
  return html`<${Sheet} title="Woche anpassen" onClose=${onClose}><div class="stack">
    <p class="muted small">An welchen Tagen kannst du trainieren? ${sess.length} Einheit(en) sind noch offen. Wichtige Einheiten bleiben, weniger wichtige entfallen bei Platzmangel.</p>
    <div class="weekstrip">${days.map(d => html`<button class=${"wd" + (sel.includes(d.i) ? " sel" : "")} disabled=${d.past} style=${d.past ? "opacity:.35" : ""} onClick=${() => setSel(p => p.includes(d.i) ? p.filter(x => x !== d.i) : [...p, d.i])}><span>${d.d}</span><span class="n" style=${sel.includes(d.i) ? "background:var(--ink);color:var(--on-ink)" : ""}>${+d.date.slice(8)}</span></button>`)}</div>
    <button class="btn primary block" disabled=${sel.length === 0} onClick=${async () => { await S.availability(ws, sel); onClose(); }}>Woche neu verteilen</button></div><//>`;
}

const CARDIO = [{name: "Joggen (outdoor)", sport: "run"}, {name: "Joggen (indoor)", sport: "run"}, {name: "Rad fahren (outdoor)", sport: "bike"}, {name: "Rad fahren (indoor)", sport: "bike"}];
export function AddExerciseSheet({have, onPick, onClose}) {
  const plan = S.activePlan(), tier = EQUIPMENT_TIERS[(plan && plan.goal && plan.goal.equipment) || "gym"] ?? 2;
  const [q, setQ] = useState(""), [all, setAll] = useState(false), [custom, setCustom] = useState(""), [type, setType] = useState("weight");
  const mk = (name, t, cue) => ({name, type: t, sets: 3, repMin: t === "time" ? 20 : 8, repMax: t === "time" ? 40 : 12, cue: cue || ""});
  const list = EXERCISES.filter(e => !have.includes(e.name) && (all || e.tier <= tier) && e.name.toLowerCase().includes(q.trim().toLowerCase()));
  const nm = custom.trim();
  return html`<${Sheet} title="Übung hinzufügen" onClose=${onClose}><div class="stack">
    <p class="muted small">Die Übung wird zu diesem Training gespeichert. Gewicht und Wiederholungen trägst du direkt ein.</p>
    <div class="stack tight"><span class="label">Ausdauer (Zeit & Distanz)</span><div class="grid2">${CARDIO.filter(c => !have.includes(c.name) && c.name.toLowerCase().includes(q.trim().toLowerCase())).map(c => html`<button class="opt compact" onClick=${() => onPick({name: c.name, type: "cardio", sport: c.sport, sets: 1, repMin: 0, repMax: 0, cue: ""})}><span class="grow">${c.name}</span></button>`)}</div></div>
    <label class="field">Suchen<input type="text" value=${q} onInput=${e => setQ(e.target.value)} placeholder="z. B. Kreuzheben" /></label>
    <div class="list">${list.length ? list.map(e => html`<button class="li" onClick=${() => onPick(mk(e.name, e.type, e.cue))}><div class="grow"><div class="t">${e.name}</div><div class="s">${e.type === "weight" ? "mit Gewicht" : e.type === "time" ? "auf Zeit" : "Körpergewicht"}</div></div><span class="chev"><${Icon} name="plus" size=${16} /></span></button>`) : html`<div class="note">Keine passende Übung.</div>`}</div>
    ${!all && html`<button class="btn ghost sm" onClick=${() => setAll(true)}>Auch Übungen für anderes Equipment anzeigen</button>`}
    <div class="stack tight"><span class="label">Eigene Übung</span>
      <label class="field">Name<input type="text" maxlength="60" value=${custom} onInput=${e => setCustom(e.target.value)} /></label>
      <${Seg} options=${[{value: "weight", label: "Gewicht"}, {value: "reps", label: "Körpergewicht"}, {value: "time", label: "Zeit"}]} value=${type} onChange=${setType} />
      <button class="btn primary block" disabled=${nm.length < 2 || have.includes(nm)} onClick=${() => onPick(mk(nm, type))}>Eigene Übung hinzufügen</button></div></div><//>`;
}

export function ExerciseGuide({name}) {
  const g = exerciseGuide(name); if (!g) return null;
  return html`<details class="guide"><summary>So geht's</summary><div class="stack tight">
    <div><span class="label">Das brauchst du</span><p class="small">${g.gear}</p></div>
    <div><span class="label">Ausführung</span><ol>${g.steps.map(x => html`<li>${x}</li>`)}</ol></div>
    <div><span class="label">Typische Fehler</span><ul>${g.mistakes.map(x => html`<li>${x}</li>`)}</ul></div>
    ${g.tip && html`<div class="note">${g.tip}</div>`}</div></details>`;
}

export function RuleSheet({session, onClose}) {
  const info = kindInfo(session.kind), [scope, setScope] = useState("kind"), [forever, setForever] = useState(true), [until, setUntil] = useState(""), [rep, setRep] = useState("auto");
  const reps = ["auto", ...PICKABLE_SPORTS.filter(sp => sp !== info.sport && sp !== "strength").flatMap(sp => kindsOfSport(sp).filter(k => KINDS[k].intensity === "easy"))];
  const valid = forever || (until && until >= S.today());
  return html`<${Sheet} title="Dauerhaft ersetzen" onClose=${onClose}><div class="stack">
    <p class="muted small">Nimm diese Art Einheit aus dem Plan. Alle künftigen Einheiten werden ersetzt, auch bei späteren Anpassungen. Du kannst die Regel jederzeit unter Plan wieder entfernen.</p>
    <${Seg} options=${[{value: "kind", label: `Nur „${KINDS[session.kind].label}“`}, {value: "sport", label: `Alle ${SPORTS[info.sport].label}-Einheiten`}]} value=${scope} onChange=${setScope} />
    <div class="stack tight"><span class="label">Ersetzen durch</span><div class="choices">${reps.map(k => html`<${Option} compact=${true} sel=${rep === k} onClick=${() => setRep(k)}>${k === "auto" ? "Automatisch (passend zu deinem Plan)" : KINDS[k].label}<//>`)}</div></div>
    <div class="stack tight"><span class="label">Gilt</span><${Seg} options=${[{value: true, label: "Dauerhaft"}, {value: false, label: "Bis zu einem Datum"}]} value=${forever} onChange=${setForever} />
      ${!forever && html`<label class="field">Bis einschließlich<input type="date" min=${S.today()} value=${until} onChange=${e => setUntil(e.target.value)} /></label>`}</div>
    <button class="btn primary block" disabled=${!valid} onClick=${async () => { await S.addPlanRule({kinds: scope === "kind" ? [session.kind] : [], sports: scope === "sport" ? [info.sport] : [], until: forever ? null : until, replaceWith: rep}); onClose(); }}>Regel anlegen</button></div><//>`;
}

export function ExcludeSheet({onClose}) {
  const [sel, setSel] = useState([]), [mode, setMode] = useState("always"), [from, setFrom] = useState(""), [until, setUntil] = useState("");
  const t = S.today(), fromOk = mode === "always" || !from || from >= t, untilOk = mode === "always" || (until && until >= t && (!from || from <= until));
  const valid = sel.length > 0 && fromOk && untilOk;
  return html`<${Sheet} title="Sportart ausschließen" onClose=${onClose}><div class="stack">
    <p class="muted small">Gewählte Sportarten werden nicht eingeplant, auch nicht bei späteren Anpassungen. Bereits geplante Einheiten werden durch passende Alternativen ersetzt. Die Regel lässt sich jederzeit unter Plan entfernen.</p>
    <div class="grid2">${PICKABLE_SPORTS.map(s => html`<${Option} compact=${true} sel=${sel.includes(s)} onClick=${() => setSel(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s])}>${SPORTS[s].label}<//>`)}</div>
    <div class="stack tight"><span class="label">Gilt</span><${Seg} options=${[{value: "always", label: "Für den ganzen Plan"}, {value: "range", label: "Für einen Zeitraum"}]} value=${mode} onChange=${setMode} />
      ${mode === "range" && html`<div class="grid2"><label class="field">Von<input type="date" min=${t} value=${from} onChange=${e => setFrom(e.target.value)} /></label><label class="field">Bis einschließlich<input type="date" min=${from || t} value=${until} onChange=${e => setUntil(e.target.value)} /></label></div><p class="tiny muted">Ohne Startdatum gilt der Ausschluss ab heute.</p>`}</div>
    <button class="btn primary block" disabled=${!valid} onClick=${async () => { await S.addPlanRule({sports: sel, from: mode === "range" && from ? from : null, until: mode === "range" ? until : null, replaceWith: "auto"}); onClose(); }}>Ausschließen</button></div><//>`;
}

export function SessionSheet({id, onClose}) {
  const s = S.state.sessions.find(x => x.id === id); if (!s) return null;
  const [sub, setSub] = useState(null);
  const isDone = s.status === "done", skipped = s.status === "skipped";
  if (sub === "log") return html`<${LogSheet} session=${s} onClose=${() => setSub(null)} />`;
  if (sub === "swap") return html`<${SwapSheet} session=${s} onClose=${onClose} />`;
  if (sub === "move") return html`<${MoveSheet} session=${s} onClose=${onClose} />`;
  if (sub === "rule") return html`<${RuleSheet} session=${s} onClose=${onClose} />`;
  const act = fn => async () => { await fn(); onClose(); };
  return html`<${Sheet} onClose=${onClose}><div class="stack">
    <div><${SportMark} s=${s} /><h2 style="margin-top:6px">${s.title}</h2>
      <div class="meta" style="margin-top:4px">${fmtShort(s.date)} · ${s.durationMin} Min${s.addon ? ` + ${s.addon.minutes} Min Kraft` : ""} · ${INTENSITY_TXT[s.intensity]}${isDone ? " · erledigt" : skipped ? " · ausgelassen" : ""}</div>
      ${(s.origKind && s.origKind !== s.kind) || (s.locked && !isDone) ? html`<div class="tiny faint" style="margin-top:4px">${s.origKind && s.origKind !== s.kind ? "Getauscht, ursprünglich: " + kindInfo(s.origKind).label + ". " : ""}${s.locked && !isDone ? "Von dir festgelegt." : ""}</div>` : null}</div>
    ${s.auto && html`<div class="note">Angepasst: ${s.auto.reason}</div>`}
    ${(s.blocks || []).map(b => html`<div class="block"><b>${b.label}</b><span>${b.text}</span></div>`)}
    ${(s.flow || []).length > 0 && html`<div class="stack tight"><span class="label">Ablauf</span><div>${s.flow.map(p => html`<div class="ex"><div class="row between"><div class="bold">${p.name}</div><span class="tag">${p.label}</span></div><div class="small muted">${p.cue}</div></div>`)}</div></div>`}
    ${(s.exercises || []).length > 0 && html`<div class="stack tight"><span class="label">Übungen</span><div>${s.exercises.map((e, ei) => html`<div class="ex"><div class="row between"><div class="bold">${e.name}</div><span class="tag">${exTag(e)}</span></div><div class="small muted">${e.type === "cardio" ? cardioText(s.log && s.log.sets && s.log.sets[ei]) : e.cue}</div>${e.type !== "cardio" && loggedText(s.log && s.log.sets && s.log.sets[ei]) && html`<div class="small"><b>Eingetragen:</b> ${loggedText(s.log.sets[ei])}</div>`}${e.target && html`<div class="target">Ziel: ${tgtLabel(e.target)}</div>`}<${ExerciseGuide} name=${e.name} /></div>`)}</div></div>`}
    ${s.addon && s.addon.exercises && html`<div class="stack tight"><span class="label">Kraft-Snack · ${s.addon.minutes} Min</span><div>${s.addon.exercises.map(e => html`<div class="ex"><div class="bold">${e.name}</div><div class="small muted">${e.sets} × ${e.repMin}–${e.repMax} · ${e.cue}</div><${ExerciseGuide} name=${e.name} /></div>`)}</div></div>`}
    ${!skipped && html`<${SessionMuscles} s=${s} done=${isDone} />`}
    ${isDone && s.analysis && html`<${AnalysisCard} a=${s.analysis} sessionId=${s.id} />`}
    ${!skipped && html`<button class="btn primary block" onClick=${() => setSub("log")}>${isDone ? "Log ansehen oder ändern" : "Training loggen"}</button>`}
    ${!isDone && !skipped && html`<div class="list"><${Row} title="Etwas anderes machen" onClick=${() => setSub("swap")} /><${Row} title="Verschieben" onClick=${() => setSub("move")} />
      <${Row} title="Kürzer" sub="Dauer um 25 % verringern" onClick=${act(() => S.scale(s.id, 0.75))} /><${Row} title="Länger" sub="Dauer um 25 % erhöhen" onClick=${act(() => S.scale(s.id, 1.25))} />
      <${Row} title="Diese Art dauerhaft ersetzen" sub="Aus dem Plan nehmen, bis zu einem Datum oder für immer" onClick=${() => setSub("rule")} />
      <${Row} title="Auslassen" danger=${true} onClick=${act(() => S.skip(s.id))} /></div>`}
    ${skipped && html`<button class="btn block" onClick=${act(() => S.restore(s.id))}>Wieder einplanen</button>`}
    ${s.source === "adhoc" || s.source === "garmin" ? html`<button class="btn ghost danger" style="align-self:flex-start" onClick=${act(() => S.remove(s.id))}>Eintrag löschen</button>` : null}</div><//>`;
}
