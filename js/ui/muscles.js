import {html} from "../../vendor/preact-htm.js";
import {MUSCLES, musclesOfSession} from "../../engine/muscles.js";

// Schematische Körperansicht (vorn/hinten): Silhouette aus Bézierkurven, Muskeln als Flächen. Gezeichnet wird die linke Hälfte, die rechte ist gespiegelt.
// Je stärker ein Muskel beansprucht wird, desto kräftiger die Farbe.
const OUT = {
  torso: "M50 24 L45 24 L45 31 C39 33 31 35 27 39 C28.5 52 30 60 31 70 C32 80 34 90 34 96 C33 100 31.5 103 31 106 C36 110 44 113 50 114",
  arm: "M27 38 C22 39 19 44 18 52 C17 62 16 72 15 80 C14 88 12.5 96 11.5 104 C10.5 110 10 115 10.5 120 C10 124 9.5 128 10.5 132 C12 137 15.5 137 16.5 132 C17 126 17.5 122 18 118 C19.5 108 22 98 24 90 C25.5 84 27 76 28 68 C28.5 60 29 52 28.5 46 Z",
  leg: "M31 106 C29 116 28.5 128 29.5 138 C30.5 146 31.5 150 32 154 C31 162 30.5 170 31.5 178 C32 184 33.5 190 34.5 196 C33 199 33 203 35 204 L47 204 C48 202 46 198 45.5 195 C45.5 188 44.5 180 44.5 172 C44.5 164 45 158 45.5 154 C46.5 142 48 130 50 116"
};
const DELT = "M27 39 C23 39.5 20 43 19 50 C19 55 20 58 22 60 C25 57 27.5 52 28.5 46 C28.5 43 28 40.5 27 39 Z";
const UARM = "M20.5 54 C19.2 62 18.2 70 18 77 C21.5 79 25.5 78.5 27.2 74 C27.8 66 27 58 25 53 C23.5 52 22 52.5 20.5 54 Z";
const FARM = "M17.5 84 C16 92 14 100 13 108 C13 112 14.5 114 16.5 113.5 C19 104 21.5 96 23.5 90 C24 87 23 84.5 21 83.5 C19.5 83 18.5 83.3 17.5 84 Z";
const FRONT = {
  shoulders: [DELT], chest: ["M49 43 C42 41 34 43 30 47 C29.5 52 31 58 35 61 C40 63 46 62 49 59 Z"],
  core: ["M49 64 C45 63 40 64 38 66 C37.5 76 38 86 39 94 C42 97 46 98 49 98 Z", "M37 66 C34 68 32.5 74 32.5 82 C33 90 34 94 35.5 98 C37 97 38 96 38.5 94 C37.5 86 37 76 37.5 67 Z"],
  biceps: [UARM], forearms: [FARM],
  quads: ["M31.5 112 C30 122 29.8 134 31 146 C34 150 40 150 44.5 146 C46.5 136 48 124 49 116 C44 114 37 113 31.5 112 Z"],
  adductors: ["M49 118 C48 128 46.5 138 45 146 C42.5 144 41 138 42 130 C44 124 46.5 120 49 118 Z"],
  calves: ["M32.5 162 C32 170 32.5 178 34 186 C36 188 39 188 41 186 C42.5 178 43 170 42.5 162 C39.5 160 35.5 160 32.5 162 Z"]
};
const BACK = {
  back_upper: ["M50 28 L45 31 C38 34 33 36 30 39 C33 44 38 50 44 54 C47 55 49 55 50 55 Z"], shoulders: [DELT],
  lats: ["M31 58 C30.5 66 32 78 36 88 C41 88 46 86 49 84 C48 74 47 64 45 57 C40 58 35 57 31 58 Z"],
  triceps: [UARM], forearms: [FARM],
  lower_back: ["M49 90 C45 88 40 89 38 92 C38 98 40 102 44 104 C46 104 48 104 49 104 Z"],
  glutes: ["M50 104 C44 101 36 102 31.5 107 C31 114 33 120 38 122 C44 123 48 120 50 117 Z"],
  hamstrings: ["M31.5 124 C30 134 30 144 31.5 152 C35 155 41 155 45 152 C47 142 48.5 132 49.5 124 C44 125 36 125 31.5 124 Z"],
  calves: ["M32 158 C31 166 32 174 34 181 C36 184 40 184 42.5 180 C44.5 172 44 164 42.5 158 C39 156 35 156 32 158 Z"]
};
const MIRROR = "translate(100 0) scale(-1 1)";

function Body({parts, load, label, back}) {
  const half = (flip, key) => html`<g key=${key} transform=${flip ? MIRROR : null}>
    <g fill="var(--sunken)" stroke="var(--faint)" stroke-width="0.9" stroke-linejoin="round" stroke-linecap="round"><path d=${OUT.leg} /><path d=${OUT.torso} /><path d=${OUT.arm} /></g>
    ${Object.entries(parts).map(([id, shapes]) => { const v = load[id] || 0; return html`<g key=${id} fill="var(--accent)" fill-opacity=${v ? 0.25 + 0.75 * v : 0} stroke=${v ? "var(--accent)" : "var(--faint)"} stroke-opacity=${v ? 1 : 0.55} stroke-width="0.6" stroke-linejoin="round">${shapes.map(d => html`<path d=${d} />`)}</g>`; })}</g>`;
  return html`<svg viewBox="0 0 100 216" role="img" aria-label=${label} style="width:100%;max-width:150px;height:auto">
    ${half(false, "l")}${half(true, "r")}
    <ellipse cx="50" cy="13" rx="8.5" ry="10.5" fill="var(--sunken)" stroke="var(--faint)" stroke-width="0.9" />
    ${back ? html`<path d="M50 30 V104" stroke="var(--faint)" stroke-width="0.6" stroke-dasharray="1.5 1.5" fill="none" />` : html`<path d="M50 62 V98" stroke="var(--faint)" stroke-width="0.5" fill="none" />`}
    <text x="50" y="213.5" font-size="6" text-anchor="middle" fill="var(--muted)" stroke="none" letter-spacing="0.5">${label.toUpperCase()}</text></svg>`;
}

export function MuscleMap({load, title = "Trainierte Muskeln"}) {
  const entries = Object.entries(load || {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  return html`<div class="stack tight"><span class="label">${title}</span>
    <div class="row" style="justify-content:center;gap:12px"><${Body} parts=${FRONT} load=${load} label="Vorne" back=${false} /><${Body} parts=${BACK} load=${load} label="Hinten" back=${true} /></div>
    <div class="row" style="flex-wrap:wrap;gap:6px;justify-content:center">${entries.map(([k, v]) => html`<span class=${"tag" + (v >= .6 ? " good" : "")}>${MUSCLES[k] || k}${v >= .6 ? " ●●●" : v >= .35 ? " ●●" : " ●"}</span>`)}</div></div>`;
}
export const SessionMuscles = ({s, done}) => html`<${MuscleMap} load=${musclesOfSession(s, {done})} title=${done ? "Trainierte Muskeln" : "Das wird trainiert"} />`;
