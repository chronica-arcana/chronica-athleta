// Virtuelle Reisen (Gesamtstrecke auf bekannter Route) und Gewichtsvergleiche. Entfernungen sind gerundete Näherungswerte ("ca.").
const S = (km, name) => ({km, name});
export const ROUTES = [
  {id: "camino", name: "Jakobsweg (Camino Francés)", total: 780, text: "Von Saint-Jean-Pied-de-Port nach Santiago de Compostela",
    stops: [S(25, "Roncesvalles"), S(68, "Pamplona"), S(158, "Logroño"), S(285, "Burgos"), S(465, "León"), S(565, "Cruz de Ferro"), S(615, "O Cebreiro"), S(665, "Sarria"), S(780, "Santiago de Compostela")]},
  {id: "de", name: "Quer durch Deutschland", total: 935, text: "Von der Nordsee-Insel Sylt bis zur Zugspitze",
    stops: [S(80, "Flensburg"), S(220, "Hamburg"), S(370, "Hannover"), S(470, "Kassel"), S(620, "Würzburg"), S(700, "Nürnberg"), S(830, "München"), S(920, "Garmisch-Partenkirchen"), S(935, "Zugspitze")]},
  {id: "equator", name: "Einmal um die Erde", total: 40075, text: "Der Äquator misst rund 40.075 km",
    stops: [S(10019, "Ein Viertel der Erde"), S(20038, "Halbe Weltumrundung"), S(30056, "Drei Viertel geschafft"), S(40075, "Wieder am Start")]},
  {id: "moon", name: "Zum Mond", total: 384400, text: "Von der Erde bis zum Mond",
    stops: [S(100, "Rand des Weltraums (Kármán-Linie)"), S(400, "Höhe der Raumstation ISS"), S(35786, "Geostationäre Umlaufbahn"), S(384400, "Mond")]}
];
export const routeOf = id => ROUTES.find(r => r.id === id) || ROUTES[0];

export function journeyProgress(route, km) {
  const total = route.total, d = Math.max(0, Number(km) || 0), reached = route.stops.filter(s => d >= s.km), next = route.stops.find(s => d < s.km) || null;
  const prevKm = reached.length ? reached[reached.length - 1].km : 0;
  return {km: Math.round(d * 10) / 10, total, pct: Math.min(100, Math.round(d / total * 1000) / 10), reached, next, toNext: next ? Math.round((next.km - d) * 10) / 10 : 0, legPct: next ? Math.round((d - prevKm) / (next.km - prevKm) * 100) : 100, finished: d >= total};
}
// Neu erreichte Etappen zwischen zwei Gesamtstrecken (für die Meldung nach dem Training)
export const newStops = (route, before, after) => route.stops.filter(s => before < s.km && after >= s.km);

// Gewichtsvergleiche für das gesamte bewegte Gewicht (Σ Gewicht × Wiederholungen) und für das schwerste Gewicht
export const VOLUME_ITEMS = [[80, "ein Erwachsener"], [250, "ein Klavier"], [1000, "ein Kleinwagen"], [2300, "ein Nashorn"], [6000, "ein Elefant"], [42000, "ein Airbus A320 (leer)"], [150000, "ein Blauwal"], [204000, "die Freiheitsstatue"], [10100000, "der Eiffelturm"]];
export const LIFT_ITEMS = [[10, "ein Kürbis-Riese"], [20, "ein Kleinkind"], [25, "ein Sack Zement"], [50, "zwei Säcke Zement"], [80, "ein Erwachsener"], [100, "ein Riesenpanda"], [190, "ein Löwe"], [250, "ein Klavier"]];
const fmt = n => n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10).replace(".", ",");
export function volumeEquivalent(kg) {
  const k = Number(kg) || 0, items = VOLUME_ITEMS, fit = items.filter(([w]) => k >= w), cur = fit.length ? fit[fit.length - 1] : null, next = items.find(([w]) => k < w) || null;
  return {kg: Math.round(k), text: cur ? `${fmt(k / cur[0])}× ${cur[1].replace(/^(ein|eine|einer|zwei)\s/, "")}`.replace(/^1× /, "") : null, item: cur ? cur[1] : null, count: cur ? Math.round(k / cur[0] * 10) / 10 : 0, next: next ? {name: next[1], kg: next[0], remaining: Math.round(next[0] - k)} : null};
}
export function liftEquivalent(kg) {
  const k = Number(kg) || 0, fit = LIFT_ITEMS.filter(([w]) => k >= w); return fit.length ? fit[fit.length - 1][1] : null;
}
export const fmtKg = kg => kg >= 1000 ? `${String(Math.round(kg / 10) / 100).replace(".", ",")} t` : `${Math.round(kg)} kg`;
