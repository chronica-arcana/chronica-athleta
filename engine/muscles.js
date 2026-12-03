// Welche Muskeln werden trainiert? Schematische Zuordnung (keine exakte Anatomie): Übung/Bewegungsmuster -> Muskelgruppen mit Gewicht 0..1.
import {EXERCISES, KINDS} from "./catalog.js";

export const MUSCLES = {
  chest: "Brust", shoulders: "Schultern", biceps: "Bizeps", triceps: "Trizeps", forearms: "Unterarme", core: "Bauch/Rumpf",
  back_upper: "Oberer Rücken", lats: "Latissimus", lower_back: "Unterer Rücken", glutes: "Gesäß", quads: "Oberschenkel vorn",
  hamstrings: "Oberschenkel hinten", adductors: "Adduktoren", calves: "Waden"
};

const PATTERN = {
  squat: {quads: 1, glutes: .7, adductors: .3, core: .3, hamstrings: .2},
  hinge: {hamstrings: 1, glutes: 1, lower_back: .6, core: .3},
  lunge: {quads: .9, glutes: .9, adductors: .4, hamstrings: .3, core: .3},
  calves: {calves: 1},
  push: {chest: 1, shoulders: .6, triceps: .7, core: .2},
  push2: {shoulders: 1, triceps: .6, chest: .3, core: .3},
  pull: {lats: 1, back_upper: .6, biceps: .7, forearms: .3},
  pull2: {back_upper: 1, shoulders: .5, lats: .3, biceps: .3, lower_back: .3},
  hamstring: {hamstrings: 1, calves: .2, glutes: .3},
  adductor: {adductors: 1, core: .6, glutes: .2},
  core: {core: 1, lower_back: .3, shoulders: .2}, core2: {core: 1, lower_back: .3}, core3: {core: 1, glutes: .3, lower_back: .3}
};
const SPORT = {
  run: {quads: .7, hamstrings: .6, glutes: .6, calves: .8, core: .3},
  bike: {quads: .9, glutes: .6, hamstrings: .4, calves: .5, core: .2},
  swim: {lats: .8, shoulders: .8, triceps: .5, core: .5, back_upper: .4, quads: .2},
  climb: {forearms: 1, lats: .8, biceps: .7, shoulders: .6, core: .6, back_upper: .5},
  football: {quads: .8, hamstrings: .6, glutes: .6, calves: .7, adductors: .5, core: .4},
  cardio: {quads: .6, glutes: .4, calves: .5, core: .3},
  walk: {quads: .4, glutes: .4, calves: .5},
  mobility: {core: .3, lower_back: .3, hamstrings: .3, glutes: .3, shoulders: .2}
};
const WORDS = [
  [/bank|brust|liegest|push-?up|fliegen|dip/i, "push"], [/schulter|military|überkopf|seitheben|pike/i, "push2"], [/klimm|latzug|zug|pull/i, "pull"], [/rudern|row|face ?pull|reverse|superman/i, "pull2"],
  [/kniebeuge|squat|beinpresse|presse/i, "squat"], [/kreuzheb|deadlift|good ?morning|hip ?thrust|glute|bridge/i, "hinge"], [/ausfall|lunge|split|step/i, "lunge"], [/wade|calf/i, "calves"],
  [/nordic|beinbeuger|leg ?curl/i, "hamstring"], [/adduktor|copenhagen/i, "adductor"], [/plank|crunch|sit-?up|bauch|rumpf|dead ?bug|bird|stütz|russian|beinheben/i, "core"]
];
const ARMS = [[/bizeps|curl(?!.*bein)|hammer/i, {biceps: 1, forearms: .4}], [/trizeps|extension|kickback|stirnd/i, {triceps: 1}], [/unterarm|griff|farmer/i, {forearms: 1, core: .2}]];

export function musclesForExercise(ex) {
  const name = String(ex.name || "");
  if (ex.type === "cardio") return SPORT[/rad|bike/i.test(name) ? "bike" : ex.sport === "bike" ? "bike" : "run"];
  const lib = EXERCISES.find(e => e.name === name);
  if (lib) return PATTERN[lib.pattern] || {};
  for (const [re, m] of ARMS) if (re.test(name)) return m;
  for (const [re, p] of WORDS) if (re.test(name)) return PATTERN[p];
  return {};
}

// Ergebnis: {muskel: 0..1}. Geplant: nach Anzahl Sätze der Übungen. Erledigt (done): nur tatsächlich geloggte Sätze.
export function musclesOfSession(s, {done = false} = {}) {
  const acc = {}, add = (m, f) => { for (const [k, w] of Object.entries(m)) acc[k] = (acc[k] || 0) + w * f; };
  const exs = [...(s.exercises || []), ...((s.log && s.log.extraExercises) || [])];
  const sets = (s.log && s.log.sets) || {};
  let any = false;
  exs.forEach((e, i) => {
    let n;
    if (done) { const arr = Array.isArray(sets[i]) ? sets[i] : []; n = arr.filter(x => x && Object.values(x).some(v => v !== "" && v != null && v !== false)).length; if (e.type === "cardio") n = n ? 3 : 0; }
    else n = e.type === "cardio" ? 3 : (e.sets || 3);
    const m = musclesForExercise(e);
    if (n > 0 && Object.keys(m).length) { add(m, n / 3); any = true; }
  });
  if (!any && (!exs.length || !done)) {
    const info = KINDS[s.kind], base = info && SPORT[info.sport];
    if (base && (!exs.length || info.sport !== "strength")) { const f = Math.min(1.2, (s.durationMin || 30) / 45) * (info.intensity === "hard" ? 1.3 : info.intensity === "easy" ? 0.8 : 1); add(base, f * (info.sport === "mobility" ? .6 : 1)); }
  }
  const out = {};
  for (const [k, v] of Object.entries(acc)) { const x = 1 - Math.exp(-v * 0.9); if (x >= .08) out[k] = Math.round(x * 100) / 100; }
  return out;
}
