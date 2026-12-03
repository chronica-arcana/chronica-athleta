import test from "node:test";
import assert from "node:assert/strict";
import {musclesOfSession, musclesForExercise, MUSCLES} from "../engine/muscles.js";
import {EXERCISES} from "../engine/catalog.js";

test("jede Bibliotheksübung hat Muskeln, alle Muskel-IDs sind bekannt", () => {
  for (const e of EXERCISES) { const m = musclesForExercise(e); assert.ok(Object.keys(m).length, e.name); Object.keys(m).forEach(k => assert.ok(MUSCLES[k], k)); }
});
test("Eigene Übungen werden über den Namen zugeordnet", () => {
  assert.ok(musclesForExercise({name: "Schrägbankdrücken", type: "weight"}).chest);
  assert.ok(musclesForExercise({name: "Hammer Curls", type: "weight"}).biceps);
  assert.ok(musclesForExercise({name: "Joggen (indoor)", type: "cardio", sport: "run"}).calves);
  assert.deepEqual(musclesForExercise({name: "Irgendwas", type: "reps"}), {});
});
test("Geplant nach Sätzen, erledigt nur nach geloggten Sätzen", () => {
  const s = {kind: "strength_full", exercises: [{name: "Bankdrücken", type: "weight", sets: 3}, {name: "Kniebeuge (Körpergewicht)", type: "reps", sets: 3}]};
  const plan = musclesOfSession(s);
  assert.ok(plan.chest > 0.5 && plan.quads > 0.5);
  const done = musclesOfSession({...s, log: {sets: {0: [{weight: 60, reps: 8}, {weight: 60, reps: 8}, {weight: 60, reps: 8}], 1: [{reps: ""}]}}}, {done: true});
  assert.ok(done.chest > 0.5); assert.equal(done.quads, undefined, "ungeloggte Übung zählt nicht");
});
test("Ausdauer ohne Übungen: Beinmuskulatur nach Sportart", () => {
  const m = musclesOfSession({kind: "run_easy", exercises: [], durationMin: 40});
  assert.ok(m.calves && m.quads && !m.chest);
  assert.ok(musclesOfSession({kind: "climb_easy", exercises: [], durationMin: 60}).forearms);
});
