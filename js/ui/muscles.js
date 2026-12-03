import {html} from "../../vendor/preact-htm.js";
import {MUSCLES, musclesOfSession} from "../../engine/muscles.js";

// Schematische Körperansicht (vorn/hinten). Je stärker ein Muskel beansprucht wird, desto kräftiger die Farbe.
const E = (cx, cy, rx, ry, rot = 0) => ({t: "e", cx, cy, rx, ry, rot});
const FRONT = {
  shoulders: [E(14, 23, 5, 5), E(46, 23, 5, 5)], chest: [E(24.5, 30, 6.5, 5.5), E(35.5, 30, 6.5, 5.5)],
  biceps: [E(10.5, 35, 3.5, 7, 8), E(49.5, 35, 3.5, 7, -8)], forearms: [E(8, 50, 3, 7, 6), E(52, 50, 3, 7, -6)],
  core: [{t: "r", x: 24, y: 38, w: 12, h: 20, rx: 4}], quads: [E(23, 80, 6.5, 14), E(37, 80, 6.5, 14)],
  adductors: [E(27.6, 76, 2, 9), E(32.4, 76, 2, 9)], calves: [E(22, 105, 4, 10), E(38, 105, 4, 10)]
};
const BACK = {
  back_upper: [{t: "p", d: "M30 17 L21 22 L24 36 L30 40 L36 36 L39 22 Z"}], shoulders: [E(14, 23, 5, 5), E(46, 23, 5, 5)],
  lats: [E(21.5, 41, 4.5, 8, 8), E(38.5, 41, 4.5, 8, -8)], triceps: [E(10.5, 35, 3.5, 7, 8), E(49.5, 35, 3.5, 7, -8)],
  forearms: [E(8, 50, 3, 7, 6), E(52, 50, 3, 7, -6)], lower_back: [{t: "r", x: 25.5, y: 46, w: 9, h: 10, rx: 3}],
  glutes: [E(24.5, 65, 6.5, 6), E(35.5, 65, 6.5, 6)], hamstrings: [E(23, 85, 6, 13), E(37, 85, 6, 13)], calves: [E(22, 106, 4.5, 10), E(38, 106, 4.5, 10)]
};
const shape = (s, props) => s.t === "e" ? html`<ellipse cx=${s.cx} cy=${s.cy} rx=${s.rx} ry=${s.ry} transform=${s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : null} ...${props} />`
  : s.t === "r" ? html`<rect x=${s.x} y=${s.y} width=${s.w} height=${s.h} rx=${s.rx} ...${props} />` : html`<path d=${s.d} ...${props} />`;

function Body({parts, load, label}) {
  return html`<svg viewBox="0 0 60 126" role="img" aria-label=${label} style="width:100%;max-width:130px;height:auto">
    <g fill="var(--sunken)" stroke="var(--line)" stroke-width="0.8"><circle cx="30" cy="8" r="6" /><rect x="27" y="13" width="6" height="6" /><path d="M15 20 H45 L43 60 H17 Z" />
      <rect x="4.5" y="22" width="9" height="34" rx="4.5" /><rect x="46.5" y="22" width="9" height="34" rx="4.5" /><rect x="17.5" y="58" width="11.5" height="60" rx="5" /><rect x="31" y="58" width="11.5" height="60" rx="5" /></g>
    ${Object.entries(parts).map(([id, shapes]) => { const v = load[id] || 0; return html`<g key=${id} fill="var(--accent)" fill-opacity=${v ? 0.2 + 0.8 * v : 0} stroke=${v ? "var(--accent)" : "var(--line)"} stroke-opacity=${v ? 0.9 : 0.5} stroke-width="0.5">${shapes.map(s => shape(s, {}))}</g>`; })}
    <text x="30" y="124.5" font-size="4.5" text-anchor="middle" fill="var(--muted)" stroke="none">${label}</text></svg>`;
}

export function MuscleMap({load, title = "Trainierte Muskeln"}) {
  const entries = Object.entries(load || {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  return html`<div class="stack tight"><span class="label">${title}</span>
    <div class="row" style="justify-content:center;gap:12px"><${Body} parts=${FRONT} load=${load} label="Vorne" /><${Body} parts=${BACK} load=${load} label="Hinten" /></div>
    <div class="row" style="flex-wrap:wrap;gap:6px;justify-content:center">${entries.map(([k, v]) => html`<span class=${"tag" + (v >= .6 ? " good" : "")}>${MUSCLES[k] || k}${v >= .6 ? " ●●●" : v >= .35 ? " ●●" : " ●"}</span>`)}</div></div>`;
}
export const SessionMuscles = ({s, done}) => html`<${MuscleMap} load=${musclesOfSession(s, {done})} title=${done ? "Trainierte Muskeln" : "Das wird trainiert"} />`;
