// Zeiträume für Charts (1 Monat bis 10 Jahre) – überall gleich, damit man Entwicklungen vergleichen kann.
export const PERIODS = [['1m', '1M', 1], ['3m', '3M', 3], ['6m', '6M', 6], ['1y', '1J', 12], ['3y', '3J', 36], ['5y', '5J', 60], ['10y', '10J', 120]];
export const PERIOD_TEXT = { '1m': '1 Monat', '3m': '3 Monaten', '6m': '6 Monaten', '1y': '1 Jahr', '3y': '3 Jahren', '5y': '5 Jahren', '10y': '10 Jahren' };

/** Punkte [[isoDatum, Wert], …] auf den Zeitraum bis zum letzten Punkt zuschneiden. */
export function sliceByPeriod(points, key) {
  if (!points?.length) return [];
  const months = (PERIODS.find((p) => p[0] === key) || PERIODS[3])[2];
  const last = new Date(`${points[points.length - 1][0]}T12:00:00`);
  const cut = new Date(last.getFullYear(), last.getMonth() - months, last.getDate(), 12);
  const iso = `${cut.getFullYear()}-${String(cut.getMonth() + 1).padStart(2, '0')}-${String(cut.getDate()).padStart(2, '0')}`;
  // erster Punkt am oder vor dem Stichtag gehört dazu (Startwert), damit die Veränderung den ganzen Zeitraum misst
  let i = points.findIndex((p) => p[0] > iso);
  if (i < 0) return points.slice(-1);
  if (i > 0) i -= 1;
  return points.slice(i);
}

/** Veränderung über die Punkte (erster bis letzter gültiger Wert). */
export function changeOf(points) {
  const v = points.filter((p) => Number.isFinite(p[1]) && p[1] > 0);
  if (v.length < 2) return null;
  return { from: v[0], to: v[v.length - 1], change: v[v.length - 1][1] / v[0][1] - 1 };
}

/** Knopfleiste für die Zeiträume. */
export function periodButtons(active, attr = 'data-per') {
  return `<div class="seg" role="group" aria-label="Zeitraum" style="margin:0 0 8px">${PERIODS.map(([k, l]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === active}">${l}</button>`).join('')}</div>`;
}
