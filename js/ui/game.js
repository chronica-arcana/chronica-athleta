import {html} from "../../vendor/preact-htm.js";
import {Icon} from "./common.js";
import {SPORTS} from "../../engine/catalog.js";
import {fmtDay} from "../../engine/dates.js";
import * as S from "../store.js";
import {ROUTES} from "../../engine/journeys.js";
import {fmtKg} from "../../engine/journeys.js";

const Bar = ({pct}) => html`<div class="meter"><i style=${`width:${Math.max(0, Math.min(100, pct))}%`}></i></div>`;
const num = v => String(v).replace(".", ",");
const fmtPb = p => p.id === "pace_run" ? `${Math.floor(p.value)}:${String(Math.round((p.value % 1) * 60)).padStart(2, "0")} Min/km` : `${num(p.value)}${p.unit ? " " + p.unit : ""}`;

export function GamePanel() {
  const g = S.getGame(), j = g.journey, w = g.weight, lv = g.level, st = g.streak, pbs = g.pbs.slice().sort((a, b) => (b.recent - a.recent)).slice(0, 8), sn = g.season;
  return html`<div class="stack gap-lg">
    <div class="card stack"><div class="row between"><div><div class="eyebrow">Level ${lv.level}</div><div class="bold" style="font-size:1.15rem">${lv.title}</div></div><span class="tag">${lv.xp} XP</span></div>
      <${Bar} pct=${lv.pct} /><div class="tiny muted">Noch ${lv.need - lv.into} XP bis Level ${lv.level + 1}. Punkte gibt es für Belastung und für geschaffte Wochen-Quests. Erholung zählt mit.</div></div>

    <div class="section"><span class="label">Wochen-Quests · ${g.questsDone} von ${g.quests.length}</span><div class="list">${g.quests.map(q => html`<div class="li"><div class="grow"><div class="t">${q.title}</div><div class="s">${q.text}</div><div style="margin-top:6px"><${Bar} pct=${Math.round(q.value / q.target * 100)} /></div></div>${q.done ? html`<span class="tag good"><${Icon} name="check" size=${12} stroke=${2.4} /> +${q.xp} XP</span>` : html`<span class="tag">${q.pct ? q.value + " %" : q.value + "/" + q.target}</span>`}</div>`)}
      ${g.quests.length === 0 && html`<div class="li"><div class="grow"><div class="s">Für diese Woche gibt es keine Quests.</div></div></div>`}</div>
      ${g.quests.length > 0 && g.questsDone === g.quests.length && html`<div class="note">Alle Quests geschafft: +20 XP Bonus.</div>`}</div>

    <div class="section"><span class="label">Serie</span><div class="card stack"><div class="row between"><div><div class="bold" style="font-size:1.15rem">${st.weeks} ${st.weeks === 1 ? "Woche" : "Wochen"} in Folge</div><div class="tiny muted">Mindestens eine Einheit pro Woche</div></div>
      <span class=${"tag " + (st.shieldFree ? "good" : "")}>Schonfrist ${st.shieldFree ? "frei" : "genutzt"}</span></div>
      <p class="tiny muted">Pro Monat darf eine Woche ausfallen, ohne dass die Serie bricht, etwa bei Krankheit oder Urlaub.${st.shieldsUsed.length ? " Bisher überbrückt: " + st.shieldsUsed.map(w => "Woche ab " + fmtDay(w)).join(", ") + "." : ""}</p></div></div>

    <div class="section"><span class="label">Streckenreise</span><div class="card stack">
      <div class="seg">${ROUTES.map(r => html`<button class=${"chip" + (g.route.id === r.id ? " sel" : "")} onClick=${() => S.setJourney(r.id)}>${r.name}</button>`)}</div>
      <div class="row between"><div><div class="bold" style="font-size:1.1rem">${num(j.km)} von ${j.total.toLocaleString("de-DE")} km</div><div class="tiny muted">${g.route.text}. Zählt alle Strecken aus Laufen, Rad, Schwimmen und mehr.</div></div><span class="tag">${num(j.pct)} %</span></div>
      <${Bar} pct=${j.pct} />
      ${j.finished ? html`<div class="note">Ziel erreicht! Such dir oben die nächste Reise aus.</div>` : html`<div class="small">Nächste Etappe: <span class="bold">${j.next.name}</span> in ${j.toNext.toLocaleString("de-DE")} km</div>`}
      <div class="stack tight">${g.route.stops.map(s => html`<div class="row" style="gap:8px;align-items:flex-start;opacity:${j.km >= s.km ? 1 : .4}"><span style="flex:none;margin-top:2px"><${Icon} name=${j.km >= s.km ? "check" : "clock"} size=${16} stroke=${j.km >= s.km ? 2.4 : 1.7} /></span><div class="grow">${s.name}</div><span class="tiny muted">${s.km.toLocaleString("de-DE")} km</span></div>`)}</div>
      <p class="tiny muted">Entfernungen sind gerundete Näherungswerte.</p></div></div>

    <div class="section"><span class="label">Bewegtes Gewicht</span><div class="card stack">${w.volume > 0 ? html`<div class="bold" style="font-size:1.1rem">${fmtKg(w.volume)} bewegt</div>
      <div class="small">${w.equiv.item ? html`Das entspricht etwa <span class="bold">${w.equiv.count > 1 ? num(w.equiv.count) + " × " : "einem "}${w.equiv.item.replace(/^(ein|eine|einer)\s/, "")}</span>.` : "Noch weniger als ein Erwachsener, aber das wächst schnell."}</div>
      ${w.equiv.next && html`<div class="tiny muted">Noch ${fmtKg(w.equiv.next.remaining)} bis zum Vergleich „${w.equiv.next.name}“.</div>`}
      ${w.top && html`<hr /><div class="small">Dein schwerstes Gewicht: ${w.top.name} mit ${num(w.top.kg)} kg${w.top.equiv ? html` – etwa ${w.top.equiv}` : ""}.</div>`}` : html`<div class="small muted">Sobald du Übungen mit Gewicht einträgst, siehst du hier, wie viel du bewegt hast und was das entspricht.</div>`}</div></div>

    ${pbs.length > 0 && html`<div class="section"><span class="label">Persönliche Bestwerte</span><div class="list">${pbs.map(p => html`<div class="li"><div class="grow"><div class="t">${p.label}</div><div class="s">${fmtDay(p.date)} ${p.date.slice(0, 4)}</div></div>${p.recent && html`<span class="tag good">neu</span>`}<span class="bold">${fmtPb(p)}</span></div>`)}</div></div>`}

    ${g.skills.length > 0 && html`<div class="section"><span class="label">Fähigkeiten</span><div class="stack">${g.skills.map(gr => html`<div class="card stack"><div class="row between"><span class="bold">${SPORTS[gr.sport].label}</span><span class="tag">${gr.done} / ${gr.total}</span></div>
      <div class="stack tight">${gr.nodes.map(n => html`<div class="row" style="gap:8px;align-items:flex-start"><span style=${"flex:none;margin-top:2px;opacity:" + (n.done ? 1 : n.next ? .75 : .35)}><${Icon} name=${n.done ? "check" : "award"} size=${16} stroke=${n.done ? 2.4 : 1.6} /></span><div><div class=${n.done ? "bold" : n.next ? "" : "muted"}>${n.label}</div>${(n.next || n.done) && html`<div class="tiny muted">${n.done ? "Freigeschaltet" : "Nächstes Ziel: " + n.hint}</div>`}</div></div>`)}</div></div>`)}</div></div>`}

    ${sn && html`<div class="section"><span class="label">Planphasen</span><div class="card stack"><div class="row between"><div class="bold">Woche ${sn.weekNo} von ${sn.totalWeeks}</div>${sn.daysToEvent != null && sn.daysToEvent >= 0 && html`<span class="tag">noch ${sn.daysToEvent} ${sn.daysToEvent === 1 ? "Tag" : "Tage"} bis zum Ziel</span>`}</div><${Bar} pct=${sn.pct} />
      <div class="stack tight">${sn.phases.map(p => html`<div class="row" style="gap:8px;align-items:flex-start"><span style=${"flex:none;margin-top:2px;opacity:" + (p.state === "next" ? .35 : 1)}><${Icon} name=${p.state === "done" ? "check" : p.state === "current" ? "chevR" : "clock"} size=${16} stroke=${p.state === "done" ? 2.4 : 1.7} /></span><div class="grow"><div class=${p.state === "current" ? "bold" : p.state === "next" ? "muted" : ""}>${p.name} <span class="tiny muted">Wo. ${p.from + 1}–${p.to + 1}</span></div>${p.state === "current" && html`<div class="tiny muted">${p.focus}</div>`}</div></div>`)}</div></div></div>`}
  </div>`;
}
