// Backtest-Simulator: rechnet Sparpläne mit echten historischen Kursen und den damals sichtbaren Screening-Listen.
// Datenquelle: simulator.json (Pipeline). Reine Rechenlogik, im Browser und in Node testbar.

export const STRATEGIES = {
  world: { label: 'MSCI World ETF-Sparplan', short: 'MSCI World', kind: 'etf', bench: 'msci_world' },
  sp500: { label: 'S&P 500 ETF-Sparplan', short: 'S&P 500', kind: 'etf', bench: 'sp500' },
  s1top5: { label: 'Stage 1: Top-5-Liste', short: 'Stage 1 Top 5', kind: 'list', n: 5, list: 'cand' },
  s1top10: { label: 'Stage 1: Top-10-Liste', short: 'Stage 1 Top 10', kind: 'list', n: 10, list: 'cand' },
  s2top5: { label: 'Stage 2: Top 5 der Fortsetzungs-Rangfolge (Kursteil)', short: 'Stage 2 Top 5', kind: 'list', n: 5, list: 's2' },
  s1min4: { label: 'Stage 1: nur Kandidaten mit Momentum-Score ab 4', short: 'Minimum Score 4', kind: 'list', n: null, list: 'min' },
  // „Gewinner halten“: an jedem Screening-Termin das ganze verfügbare Geld in die Nr. 1 der Stage-1-Liste, nie verkaufen.
  // Nur Monatsbudget (kein Startkapital). Verkauft wird nur, wenn die Kursdaten enden (Übernahme/Delisting).
  hold1: { label: 'Gewinner halten: Nr. 1 kaufen, nie verkaufen', short: 'Gewinner halten', kind: 'list', n: 1, list: 'cand', never: true },
};

export const DEFAULTS = {
  startYear: 2011, budget: 500, dyn: 2, feeBuy: 1, feeSell: 1, feeEtf: 0, spread: 0.2, spreadEtf: 0.1,
  initial: 0, budgetMonths: null, hold: 'signal', rest: 'top', biasCorr: false, endYear: null, freq: 'monthly', shift: 0, budgetMode: 'reinvest', minScore: 4, sellScore: 3, redEtf: '', redRule: 'ma', strategies: ['world', 'sp500', 's1top5', 's1top10', 's2top5', 's1min4', 'hold1'],
};

export const HOLD_LABEL = {
  signal: 'bis zum ersten Verkaufssignal der App',
  score: 'bis der Momentum-Score an einem Monatsende unter die Verkaufsgrenze fällt',
  1: 'immer 1 Monat, dann verkaufen (auch im Minus)', '1be': '1 Monat; im Minus weiter halten, bis wieder ±0 erreicht ist',
  3: 'immer 3 Monate, dann verkaufen (auch im Minus)', '3be': '3 Monate; im Minus weiter halten, bis wieder ±0 erreicht ist',
  6: 'immer 6 Monate, dann verkaufen (auch im Minus)', 12: 'immer 12 Monate, dann verkaufen (auch im Minus)',
  '6be': '6 Monate; im Minus weiter halten, bis wieder ±0 erreicht ist', '12be': '12 Monate; im Minus weiter halten, bis wieder ±0 erreicht ist',
};
export const BUDGET_LABEL = {
  reinvest: 'Monatsbudget plus Verkaufserlöse werden angelegt',
  fixed: 'Nur das feste Monatsbudget wird angelegt, Verkaufserlöse bleiben auf dem Konto (nach Ende der Starthilfe werden auch die Erlöse angelegt)',
};
export const REST_LABEL = {
  etf: 'Rest fließt in den MSCI World ETF',
  cash: 'Nur Kandidaten kaufen, Rest bleibt auf dem Konto (0 % Zins) und wird im nächsten Monat mit angelegt',
  top: 'Top 5/Top 10 kaufen immer 5 bzw. 10 Aktien (fehlende Kandidaten werden mit den nächsten der Momentum-Rangliste aufgefüllt)',
};

const TAX = 0.26375;
// Basiszins für die Vorabpauschale (BMF, § 18 Abs. 4 InvStG); negative Werte = 0. Vor 2018 gab es keine Vorabpauschale.
export const BASISZINS = { 2018: 0.0087, 2019: 0.0052, 2020: 0.0007, 2021: 0, 2022: 0, 2023: 0.0255, 2024: 0.0229, 2025: 0.0253, 2026: 0.032 };
// Sparer-Pauschbetrag (Einzelperson): 801 € bis 2022, 1.000 € ab 2023 (§ 20 Abs. 9 EStG)
export const allowance = (y) => (y >= 2023 ? 1000 : 801);
const ETF_EXEMPT = 0.3;

const yearOf = (iso) => Number(iso.slice(0, 4));
// Ein gemeinsamer Formatierer: toLocaleString legt bei jedem Aufruf einen neuen an und war der größte Zeitfresser.
const EUR_FMT = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = (x) => `${EUR_FMT.format(x)} €`;
const dmy = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Wie oft gescreent (und gekauft) wird. Stichtage: erster Handelstag im Januar/April/Juli/Oktober usw. */
export const FREQ_STEP = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12 };
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MON_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** Screening-Monate (1–12) für Häufigkeit und Verschiebung (0 = ab Januar, 1 = ab Februar …). */
export function screenMonths(freq, shift = 0) {
  const st = FREQ_STEP[freq] || 1;
  if (st === 1) return null;
  const sh = ((Number(shift) || 0) % st + st) % st;
  return Array.from({ length: 12 / st }, (_, j) => 1 + sh + j * st);
}
export const FREQ_MONTHS = { monthly: null, quarterly: [1, 4, 7, 10], semiannual: [1, 7], annual: [1] };
export function monthsText(freq, shift = 0) {
  const ms = screenMonths(freq, shift);
  if (!ms) return '';
  return ms.length === 1 ? MON_LONG[ms[0] - 1] : ms.map((m) => MON[m - 1]).join(', ');
}
export const FREQ_LABEL = { monthly: 'monatlich', quarterly: 'vierteljährlich (Jan, Apr, Jul, Okt)', semiannual: 'halbjährlich (Jan, Jul)', annual: 'jährlich (Januar)' };
export const FREQ_NAME = { monthly: 'monatlich', quarterly: 'vierteljährlich', semiannual: 'halbjährlich', annual: 'jährlich' };
export function freqText(freq, shift = 0) {
  const t = monthsText(freq, shift);
  return t ? `${FREQ_NAME[freq]} (${t})` : 'monatlich';
}
export function isScreenMonth(date, freq, shift = 0) {
  const ms = screenMonths(freq, shift);
  return !ms || ms.includes(Number(String(date).slice(5, 7)));
}

/** Letzter Bewertungspunkt bis Ende des Endjahres (null = bis heute). */
export function endIndex(data, year) {
  // „Ende 2019“ = Schlusskurs am letzten Handelstag 2019. Die Stichtage liegen am Monatsanfang, daher ist das der
  // erste Stichtag 2020 (Kurs vom 2.1. ≈ 31.12.); eingezahlt und gehandelt wird nur bis Dezember 2019.
  const last = data.points.length - 1;
  if (!year || yearOf(data.points[last]) <= year) return last;
  const k = data.points.findIndex((d) => yearOf(d) > year);
  return k < 0 ? last : k;
}

export function startIndex(data, year) {
  const i = data.signal_dates.findIndex((d) => yearOf(d) >= year);
  return i < 0 ? 0 : i;
}

function newBook() {
  return {
    cash: 0, lots: new Map(), etfUnits: 0, etfBasis: 0, gains: {}, div: {}, carry: 0, curYear: null, vpT: {}, paidYear: {}, monthTax: 0,
    contrib: 0, fees: 0, spreadCost: 0, taxes: 0, trades: 0, hcount: new Map(), zmiss: new Map(), yearly: {}, flows: [], log: [], months: [],
  };
}

function buyStock(b, data, i, amount, px, o, k, why) {
  if (!(px > 0) || amount <= o.feeBuy) return false;
  const sym = data.syms[i];
  const sc = amount * (o.spread / 200);
  const shares = (amount - o.feeBuy - sc) / px;
  if (!b.lots.has(sym)) b.lots.set(sym, []);
  b.lots.get(sym).push({ shares, basis: amount, k, px });
  b.cash -= amount; b.fees += o.feeBuy; b.spreadCost += sc; b.trades += 1;
  b.log.push({ k, type: 'Kauf', sym, name: data.names[i], px, shares, amount, fee: o.feeBuy, spread: sc, why, cash: b.cash });
  return true;
}

function sellLots(b, data, i, px, o, k, year, why, pred = () => true) {
  const sym = data.syms[i];
  const lots = b.lots.get(sym) || [];
  const keep = [];
  let shares = 0, basis = 0, firstK = null;
  for (const l of lots) {
    if (pred(l)) { shares += l.shares; basis += l.basis; firstK = firstK === null ? l.k : Math.min(firstK, l.k); } else keep.push(l);
  }
  if (!shares || !(px > 0)) return false;
  const gross = shares * px;
  const sc = gross * (o.spread / 200);
  const proceeds = gross - sc - o.feeSell;
  b.cash += proceeds; b.fees += o.feeSell; b.spreadCost += sc; b.trades += 1;
  b.gains[year] = (b.gains[year] || 0) + (proceeds - basis);
  if (keep.length) b.lots.set(sym, keep); else { b.lots.delete(sym); b.hcount.delete(sym); }
  b.log.push({ k, type: 'Verkauf', sym, name: data.names[i], px, shares, amount: proceeds, basis, gain: proceeds - basis,
    buyPx: basis / shares, firstK, fee: o.feeSell, spread: sc, why, cash: b.cash });
  withhold(b, year, k, `Verkauf ${data.names[i]}`);
  return true;
}

function buyEtf(b, amount, px, o, k, why) {
  if (!(px > 0) || amount <= o.feeEtf) return false;
  const sc = amount * (o.spreadEtf / 200);
  const units = (amount - o.feeEtf - sc) / px;
  b.etfUnits += units;
  b.etfBasis += amount; b.cash -= amount; b.fees += o.feeEtf; b.spreadCost += sc; b.trades += 1;
  if (b.etfYear) b.etfYear.buys.push({ units, month: Number(why.date?.slice(5, 7) || 1) - 1 });
  b.log.push({ k, type: 'ETF-Kauf', sym: 'ETF', name: why.name, px, shares: units, amount, fee: o.feeEtf, spread: sc, why: why.text, cash: b.cash });
  return true;
}

// Steuer wie beim deutschen Broker: sofort bei jedem Verkauf einbehalten (bzw. erstattet), mit Aktien-Verlusttopf,
// allgemeinem Topf (ETF: Vorabpauschale) und Sparer-Pauschbetrag des laufenden Jahres. Die Vorabpauschale wird am
// ersten Handelstag des Folgejahres belastet. Nicht verrechnete Aktienverluste werden ins nächste Jahr vorgetragen.
function liability(b, y, extraStock = 0, extraGeneral = 0) {
  const g = (b.gains[y] || 0) + b.carry + extraStock;           // Aktien-Verlusttopf: nur mit Aktiengewinnen
  const general = (b.vpT[y] || 0) + (b.div[y] || 0) + extraGeneral;  // allgemeiner Topf (Dividenden, Vorabpauschale, ETF)
  const taxable = Math.max(0, g) + general;                       // allgemeine Verluste dürfen Aktiengewinne mindern
  return Math.max(0, taxable - allowance(y)) * TAX;
}

function withhold(b, y, k, what) {
  const due = liability(b, y);
  const d = due - (b.paidYear[y] || 0);
  if (Math.abs(d) < 0.005) return 0;
  b.paidYear[y] = due;
  b.cash -= d; b.taxes += d; b.monthTax += d;
  if (b.yearly[y]) b.yearly[y].tax += d;
  const g = (b.gains[y] || 0) + b.carry;
  const parts = [`Aktien ${y} bisher ${eur(b.gains[y] || 0)}${b.carry ? ` (Verlustvortrag ${eur(b.carry)})` : ''}`];
  if (b.vpT[y]) parts.push(`Vorabpauschale steuerpflichtig ${eur(b.vpT[y])}`);
  if (b.div[y]) parts.push(`Dividenden ${y} ${eur(b.div[y])}`);
  b.log.push({ k, type: 'Steuer', name: d > 0 ? `einbehalten (${what})` : `erstattet (${what})`, amount: d,
    why: `${parts.join('; ')}. Steuerpflichtig ${eur(Math.max(0, g) + (b.vpT[y] || 0) + (b.div[y] || 0))} − ${eur(allowance(y))} Sparer-Pauschbetrag → Steuer im Jahr ${eur(due)}, davon schon gezahlt ${eur(due - d)}.`, cash: b.cash });
  return d;
}

function newYear(b, year, k, pxE) {
  if (b.curYear === null) { b.curYear = year; return; }
  if (year === b.curYear) return;
  const prev = b.curYear;
  b.carry = Math.min(0, (b.gains[prev] || 0) + b.carry);          // Aktienverluste vortragen
  vorabpauschale(b, prev, pxE);
  const vp = b.vp?.[prev] || 0;
  b.curYear = year;
  if (vp > 0) {
    b.vpT[year] = vp * (1 - ETF_EXEMPT);
    b.log.push({ k, type: 'Info', name: `Vorabpauschale ${prev}`, amount: 0, why: `ETF-Vorabpauschale ${prev}: ${eur(vp)}, nach 30 % Teilfreistellung steuerpflichtig ${eur(b.vpT[year])}. Wird Anfang ${year} belastet.`, cash: b.cash });
    withhold(b, year, k, `Vorabpauschale ${prev}`);
  }
}

function vorabpauschale(b, y, pxNow) {
  // § 18 InvStG je Anteil: Basisertrag = Kurs am Jahresanfang × Basiszins × 0,7, höchstens der Kursanstieg im Jahr
  // (letzter minus erster Kurs; thesaurierender ETF ohne Ausschüttungen). Im Erwerbsjahr: minus 1/12 je vollem Monat
  // vor dem Kaufmonat (§ 18 Abs. 2 InvStG).
  const e = b.etfYear;
  if (!e || e.year !== y) return;
  const bz = BASISZINS[y] || 0;
  if (!bz || !(pxNow > 0) || !(e.p0 > 0)) return;
  const perUnit = Math.max(0, Math.min(e.p0 * bz * 0.7, pxNow - e.p0));
  const vp = perUnit * (e.units0 + e.buys.reduce((s, x) => s + x.units * (12 - x.month) / 12, 0));
  if (!b.vp) b.vp = {};
  b.vp[y] = vp;
  b.vpTotal = (b.vpTotal || 0) + vp;
}

// Dividenden: Die Kurse (bereinigt) enthalten sie bereits als wiederangelegt. Die Bank versteuert sie aber im Jahr der
// Zahlung (allgemeiner Topf – Aktienverluste dürfen nicht gegengerechnet werden, § 20 Abs. 6 Satz 4 EStG).
// Daher: Dividendenbetrag ermitteln, Steuer sofort einbehalten, Einstand um die wiederangelegte Dividende erhöhen.
function payDividends(b, data, k, y, idx) {
  const map = data.div;
  if (!map) return;
  for (const [sym, lots] of b.lots) {
    const i = idx.get(sym);
    const hit = map[String(i)]?.find?.((x) => x[0] === k);
    const px = data.px[i]?.[k];
    if (!hit || !(px > 0)) continue;
    const f = hit[1] / (1 + hit[1]);            // Anteil der Dividende am heutigen (bereinigten) Wert
    let total = 0;
    for (const l of lots) { const d = l.shares * px * f; l.basis += d; total += d; }
    if (total < 0.005) continue;
    b.div[y] = (b.div[y] || 0) + total;
    b.divTotal = (b.divTotal || 0) + total;
    if (b.yearly[y]) b.yearly[y].div = (b.yearly[y].div || 0) + total;
    withhold(b, y, k, `Dividende ${data.names[i]} ${eur(total)}`);
  }
}

function lastPx(data, i, k) {
  const row = data.px[i];
  for (let j = k; j >= 0; j--) if (row[j] > 0) return row[j];
  return null;
}

function stockValue(b, data, k, idx) {
  let v = 0;
  for (const [sym, lots] of b.lots) {
    const px = lastPx(data, idx.get(sym), k) || 0;
    for (const l of lots) v += l.shares * px;
  }
  return v;
}

/** ETF der Aktien-Strategien: MSCI World (Standard) oder – beim ETF-Wechsel in roten Phasen – der gewählte ETF. */
function etfPx(data, k, o = null) {
  const s = data.bench?.[o?.redEtf === 'sp500' ? 'sp500' : 'msci_world']?.px;
  return s ? s[k] : null;
}

/** Name der Strategie „Minimum Score“ mit der eingestellten Grenze. */
export function minLabel(o, long = false) {
  const f = (x) => String(x).replace('.', ',');
  return long ? `Stage 1: nur Kandidaten mit Momentum-Score ab ${f(o.minScore)}` : `Minimum Score ab ${f(o.minScore)}`;
}

/** Rote Phase am Stichtag k: 'ma' = Markt unter seiner 200-Tage-Linie, 'panic' = Krisenlage (Daniel & Moskowitz). */
export function isRed(data, k, rule = 'ma') {
  return rule === 'panic' ? data.phase_panic?.[k] === 1 : data.phase_ma?.[k] === 0;
}

/** Liste, die eine Strategie im Monat k kaufen würde. */
export function targetList(data, key, k, rest, minScore = 4, ex = null) {
  const st = STRATEGIES[key];
  const okI = (i) => !ex || !ex.has(i);
  if (st.list === 'min') {
    // nur Stage-1-Kandidaten mit Momentum-Score ab minScore, sonst nichts
    const z = data.cand_z?.[k] || [];
    return (data.cand[k] || []).filter((i, j) => z[j] != null && z[j] >= minScore && okI(i));
  }
  const src = (st.list === 's2' ? (data.s2[k] || []) : (data.cand[k] || [])).filter(okI);
  let t = src.slice(0, st.n);
  if ((rest === 'top' || st.never) && t.length < st.n) {   // „Gewinner halten“: immer die Nr. 1, notfalls aus der Rangliste
    const extra = (data.rank[k] || []).filter((i) => !t.includes(i) && okI(i));
    t = t.concat(extra).slice(0, st.n);
  }
  return t;
}

// Korrektur Überlebenden-Effekt: alle Aktienkurse verlieren gleichmäßig den gemessenen Vorsprung pro Jahr
const dragCache = new WeakMap();
export function withDrag(data, pa) {
  const c = dragCache.get(data);
  if (c && c.pa === pa) return c.d;
  const t0 = Date.parse(data.points[0]);
  const f = data.points.map((p) => (1 + pa) ** (-(Date.parse(p) - t0) / (365.25 * 86400000)));
  const d = { ...data, px: data.px.map((row) => row.map((v, k) => (v == null ? v : v * f[k]))) };
  dragCache.set(data, { pa, d });
  return d;
}

/** Simuliert eine Strategie. Liefert Monatswerte, Kennzahlen, Jahres- und Transaktionsprotokoll. */
export function simulate(data, key, opts) {
  const o = { ...DEFAULTS, ...opts };
  if (o.biasCorr && data.bias?.pa > 0 && STRATEGIES[key].kind !== 'etf') data = withDrag(data, data.bias.pa);
  const st = STRATEGIES[key];
  const idx = new Map(data.syms.map((s, i) => [s, i]));
  const exSet = o.exclude?.length ? new Set(o.exclude.map((s) => idx.get(s)).filter((i) => i != null)) : null;
  const k0 = startIndex(data, o.startYear);
  const kStop = endIndex(data, o.endYear);
  const K = kStop === data.points.length - 1 ? data.signal_dates.length : Math.max(k0 + 1, kStop);
  const b = newBook();
  const series = [];
  const twr = [1];
  let prevVal = null, peak = 1, maxDD = 0;
  const worldName = data.bench?.[o.redEtf === 'sp500' ? 'sp500' : 'msci_world']?.name || 'MSCI World ETF';
  for (let k = k0; k < K; k++) {
    const date = data.points[k];
    const year = yearOf(date);
    const newYearRow = !b.yearly[year];
    if (newYearRow) b.yearly[year] = { contrib: 0, tax: 0, trades0: b.trades, value: 0, holdings: [], buys: [], sells: [] };
    const pxE = st.kind === 'etf' ? data.bench?.[st.bench]?.px?.[k] : etfPx(data, k, o);
    b.monthTax = 0;
    if (k > k0 && st.kind !== 'etf') payDividends(b, data, k, yearOf(data.points[k - 1]), idx);  // Zahlung im Vormonat
    newYear(b, year, k, pxE);
    if (!b.etfYear || b.etfYear.year !== year) b.etfYear = { year, units0: b.etfUnits, p0: pxE || 0, buys: [] };
    const taxPaid = b.monthTax;
    // Monatsbudget nur in den ersten o.budgetMonths Monaten (Starthilfe), danach trägt sich die Strategie selbst
    const paying = !(o.budgetMonths > 0) || k - k0 < o.budgetMonths;
    const budget = (paying ? o.budget * Math.pow(1 + o.dyn / 100, Math.floor((k - k0) / 12)) : 0)
      + (k === k0 && !st.never ? (o.initial || 0) : 0);
    if (!paying && k - k0 === o.budgetMonths && o.budget > 0) {
      b.log.push({ k, type: 'Info', name: 'Starthilfe beendet', amount: 0, why: `Nach ${o.budgetMonths} Monaten kein Monatsbudget mehr – ab jetzt werden nur noch die Verkaufserlöse angelegt.`, cash: b.cash });
    }
    const cashBefore = b.cash;
    b.cash += budget; b.contrib += budget;
    b.flows.push([k, -budget]);
    b.yearly[year].contrib += budget;
    const m = { k, budget, carried: cashBefore + taxPaid, tax: taxPaid, proceeds: 0, invest: 0, each: 0, n: 0, bought: [], sold: [] };
    if (st.kind === 'etf') {
      // reiner Sparplan: jeden Monat kaufen, nie verkaufen
      const px = data.bench?.[st.bench]?.px?.[k];
      if (px > 0 && b.cash > o.feeEtf) {
        const sc = b.cash * (o.spreadEtf / 200);
        const units = (b.cash - o.feeEtf - sc) / px;
        b.log.push({ k, type: 'ETF-Kauf', sym: 'ETF', name: data.bench[st.bench].name, px, shares: units, amount: b.cash, fee: o.feeEtf, spread: sc, why: 'Sparrate', cash: 0 });
        b.etfUnits += units; b.etfBasis += b.cash; b.fees += o.feeEtf; b.spreadCost += sc; b.trades += 1;
        b.etfYear.buys.push({ units, month: Number(date.slice(5, 7)) - 1 });
        m.invest = b.cash; b.cash = 0;
      }
    } else {
      const screenNow = k === k0 || isScreenMonth(date, o.freq, o.shift);
      // ETF-Wechsel (METHODIK §7b): An einem Screening-Termin in roter Phase wird nicht gescreent; Budget und Erlöse
      // fließen in den gewählten ETF (nie verkauft), die Aktien im Bestand laufen nach ihren Regeln aus.
      const redNow = screenNow && !!o.redEtf && isRed(data, k, o.redRule);
      const target = screenNow && !redNow ? targetList(data, key, k, o.rest, o.minScore, exSet) : [];
      const targetSyms = new Set(target.map((i) => data.syms[i]));
      // 1) Verkäufe
      const cashPreSell = b.cash;
      for (const sym of [...b.lots.keys()]) {
        const i = idx.get(sym);
        const px = data.px[i][k];
        if (st.never) {
          // nie verkaufen – außer die Kursdaten enden (Übernahme, Delisting): dann zum letzten bekannten Kurs
          const endK = data.ended?.[i];
          if (endK != null && k > endK && sellLots(b, data, i, px > 0 ? px : data.px[i][endK], o, k, year,
            `Kursdaten enden am ${dmy(data.points[endK])} (Übernahme/Delisting) – Verkauf zum letzten bekannten Kurs angenommen, tatsächlicher Ausgang unbekannt`)) {
            b.yearly[year].sells.push(sym); m.sold.push(data.names[i]);
          }
          continue;
        }
        if (o.hold === 'score') {
          // Verkaufsregel „Momentum-Score unter X“: an JEDEM Monatsende geprüft (unabhängig vom Screening-Termin),
          // verkauft am nächsten Handelstag (bzw. am 15.). Ohne gültigen Score (Datenproblem, nicht mehr im Index)
          // wie beim Verkaufssignal erst am zweiten Monatsende in Folge.
          if (!data.zall) continue;
          const z = data.zall[i]?.[k];
          if (z == null) {
            const n = (b.zmiss.get(sym) || 0) + 1;
            b.zmiss.set(sym, n);
            if (n >= 2) {
              const endK = data.ended?.[i];
              const why = endK != null && k > endK
                ? `Kursdaten enden am ${dmy(data.points[endK])} (Übernahme/Delisting) – Verkauf zum letzten bekannten Kurs angenommen, tatsächlicher Ausgang unbekannt`
                : `Kein gültiger Momentum-Score am 2. Monatsende in Folge (${dmy(data.signal_dates[k])}; Datenproblem oder nicht mehr im Index)`;
              if (sellLots(b, data, i, px, o, k, year, why)) { b.zmiss.delete(sym); b.yearly[year].sells.push(sym); m.sold.push(data.names[i]); }
            }
          } else {
            b.zmiss.delete(sym);
            if (z < o.sellScore && sellLots(b, data, i, px, o, k, year,
              `Momentum-Score am Monatsende ${dmy(data.signal_dates[k])}: ${EUR_FMT.format(z)} – unter ${String(o.sellScore).replace('.', ',')}`)) {
              b.yearly[year].sells.push(sym); m.sold.push(data.names[i]);
            }
          }
          continue;
        }
        if (o.hold === 'signal') {
          const c = data.hold[k][i];
          const cond = c === '1' || c === '3';
          const n = cond ? (b.hcount.get(sym) || 0) + 1 : 0;
          b.hcount.set(sym, n);
          // Verkaufssignale werden nur an Screening-Terminen gelesen (dazwischen schaut man nicht in die App)
          if (screenNow && ((cond && n >= 2) || c === '2')) {
            const endK = data.ended?.[i];
            const why = c === '2' ? 'Verkaufssignal sofort (Rang unter Median oder 12 M unter −10 %)'
              : c === '3' ? (endK != null && k > endK ? `Kursdaten enden am ${dmy(data.points[endK])} (Delisting/Übernahme) – Verkauf zum letzten bekannten Kurs angenommen, tatsächlicher Ausgang unbekannt`
                : 'Nicht mehr im Index oder Datenproblem (2. Monat)') : 'Verkaufssignal: 2. Monatsende außerhalb der besten 20 %';
            if (sellLots(b, data, i, px, o, k, year, why)) { b.yearly[year].sells.push(sym); m.sold.push(data.names[i]); }
          }
        } else {
          const be = String(o.hold).endsWith('be');
          const h = parseInt(o.hold, 10);
          const due = (l) => k - l.k >= h;
          const lots = b.lots.get(sym) || [];
          if (!lots.some(due) || !(px > 0)) continue;
          if (be) {
            // nur verkaufen, wenn der Erlös nach Spread und Gebühr mindestens den Einstand deckt
            const dl = lots.filter(due);
            const sh = dl.reduce((x, l) => x + l.shares, 0), bas = dl.reduce((x, l) => x + l.basis, 0);
            const net = sh * px * (1 - o.spread / 200) - o.feeSell;
            if (net < bas) {
              if (!b.waiting) b.waiting = new Set();
              if (!b.waiting.has(sym)) { b.waiting.add(sym); b.log.push({ k, type: 'Halten', sym, name: data.names[i], px, shares: sh, amount: 0, why: `Haltedauer ${h} Monate erreicht, aber im Minus (${eur(net - bas)}). Weiter halten bis ±0.`, cash: b.cash }); }
              continue;
            }
            const was = b.waiting?.has(sym);
            if (sellLots(b, data, i, px, o, k, year, was ? 'Wieder bei ±0 oder im Plus nach Wartezeit' : `Haltedauer ${h} Monate erreicht, im Plus`, due)) {
              b.waiting?.delete(sym); b.yearly[year].sells.push(sym); m.sold.push(data.names[i]);
            }
          } else if (sellLots(b, data, i, px, o, k, year, `Haltedauer ${h} Monate erreicht`, due)) {
            b.yearly[year].sells.push(sym); m.sold.push(data.names[i]);
          }
        }
      }
      m.proceeds = b.cash - cashPreSell + (b.monthTax - taxPaid);   // Erlöse vor Steuer
      // 2) Anlagebetrag: fest = nur Monatsbudget(s) seit dem letzten Screening; mit Erlösen = alles verfügbare Geld.
      //    Zwischen zwei Screening-Terminen wird nichts gekauft: Budget und Erlöse sammeln sich auf dem Konto.
      b.pendingBudget = (b.pendingBudget || 0) + budget;
      const avail = Math.max(0, b.cash);
      const invest = !screenNow ? 0 : o.budgetMode === 'fixed' && paying && !st.never ? Math.min(b.pendingBudget, avail) : avail;
      if (screenNow) b.pendingBudget = 0;
      m.screen = screenNow;
      m.red = redNow;
      const slots = st.n || target.length;
      m.invest = invest; m.n = target.length;
      if (redNow) {
        if (invest > 1) buyEtf(b, invest, etfPx(data, k, o), o, k, { name: worldName, text: 'rote Phase', date });
      } else if (slots > 0 && invest > 0) {
        const each = invest / slots;
        m.each = each;
        let used = 0;
        for (const i of target) {
          if (buyStock(b, data, i, each, data.px[i][k], o, k, st.never ? `Nr. 1 der Liste vom ${dmy(data.signal_dates[k])} – wird nie verkauft` : `auf der Liste vom ${dmy(data.signal_dates[k])}`)) {
            used += 1; b.yearly[year].buys.push(data.syms[i]); m.bought.push(data.names[i]);
          }
        }
        const rest = invest - used * each;
        if (rest > 1 && o.rest === 'etf' && st.list !== 'min') buyEtf(b, rest, etfPx(data, k, o), o, k, { name: worldName, text: `${slots - used} freie Plätze`, date });
      } else if (screenNow && invest > 1 && o.rest === 'etf' && st.list !== 'min') {
        buyEtf(b, invest, etfPx(data, k, o), o, k, { name: worldName, text: 'kein Kandidat in diesem Monat', date });
      }
    }
    m.tax = b.monthTax;
    m.cashAfter = b.cash;
    b.months.push(m);
    const v = st.kind === 'etf'
      ? b.cash + b.etfUnits * (data.bench?.[st.bench]?.px?.[k] || 0)
      : b.cash + stockValue(b, data, k, idx) + b.etfUnits * (etfPx(data, k, o) || 0);
    if (prevVal !== null && prevVal > 0) {
      const r = (v - budget) / prevVal;
      const t = twr[twr.length - 1] * r;
      if (t > 0) { twr.push(t); peak = Math.max(peak, t); maxDD = Math.min(maxDD, t / peak - 1); }
    }
    prevVal = v;
    series.push([date, v, b.contrib]);
    // Jahreswerte zum Jahresende: Der erste Stichtag eines Jahres (2.1.) zeigt den Stand vom 31.12. des Vorjahres
    // (vor der Januar-Einzahlung). Rendite im Jahr = zeitgewichtet, also ohne den Effekt der Einzahlungen.
    if (newYearRow) {
      const py = Object.keys(b.yearly).map(Number).filter((x) => x < year).pop();
      if (py !== undefined) { b.yearly[py].valueEnd = v - budget; b.yearly[py].twr1 = twr[twr.length - 1]; }
      b.yearly[year].twr0 = twr[twr.length - 1];
    }
    b.yearly[year].value = v;
    b.yearly[year].cash = b.cash;
    b.yearly[year].holdings = [...b.lots.keys()].map((sym) => data.names[idx.get(sym)]);
    b.yearly[year].etf = b.etfUnits > 0;
  }
  // Endbewertung am letzten Kurstag
  const kEnd = Math.max(kStop, k0);
  const pxEtf = st.kind === 'etf' ? data.bench?.[st.bench]?.px?.[kEnd] : etfPx(data, kEnd, o);
  let stockVal = 0, unrealStock = 0;
  const open = [];
  for (const [sym, lots] of b.lots) {
    const i = idx.get(sym);
    const px = lastPx(data, i, kEnd) || 0;
    let sh = 0, bas = 0;
    for (const l of lots) { stockVal += l.shares * px; unrealStock += l.shares * px - l.basis; sh += l.shares; bas += l.basis; }
    open.push({ sym, name: data.names[i], shares: sh, basis: bas, value: sh * px, px, firstK: Math.min(...lots.map((l) => l.k)) });
  }
  const etfVal = b.etfUnits * (pxEtf || 0);
  const final = b.cash + stockVal + etfVal;
  series.push([data.points[kEnd], final, b.contrib]);
  // Steuer, falls am Ende alles verkauft würde (rein rechnerisch)
  const endYear = o.endYear && yearOf(data.points[kEnd]) > o.endYear ? o.endYear : yearOf(data.points[kEnd]);
  // Kosten des Schlussverkaufs (Ordergebühr + halber Spread je Position) mindern Erlös und Gewinn
  const liqStock = open.reduce((a, p) => a + (p.value > 0 ? o.feeSell + p.value * (o.spread / 200) : 0), 0);
  const liqEtf = etfVal > 0 ? o.feeEtf + etfVal * (o.spreadEtf / 200) : 0;
  const etfGain = (etfVal - liqEtf - b.etfBasis - (b.vpTotal || 0)) * (1 - ETF_EXEMPT);
  const endTax = liability(b, endYear, unrealStock - liqStock, etfGain) - (b.paidYear[endYear] || 0);
  const afterTax = final - liqStock - liqEtf - endTax;
  const years = (Date.parse(data.points[kEnd]) - Date.parse(data.points[k0])) / (365.25 * 864e5);
  const ys = Object.keys(b.yearly).map(Number).sort((a, c) => a - c);
  ys.forEach((y, j) => { b.yearly[y].trades = (j + 1 < ys.length ? b.yearly[ys[j + 1]].trades0 : b.trades) - b.yearly[y].trades0; });
  if (b.yearly[endYear]) b.yearly[endYear].value = final;
  // Zeitgewichtete Rendite p. a. (unabhängig vom Einzahlungszeitpunkt) und – beim ETF – die Kursentwicklung des
  // Fonds selbst in Euro (so rechnen die meisten Online-Fondsrechner)
  if (prevVal > 0 && final !== prevVal) { const t = twr[twr.length - 1] * (final / prevVal); if (t > 0) twr.push(t); }
  const lastY = Object.keys(b.yearly).map(Number).pop();
  if (lastY !== undefined) { b.yearly[lastY].valueEnd = final; b.yearly[lastY].twr1 = twr[twr.length - 1]; }
  for (const y of Object.keys(b.yearly)) {
    const r = b.yearly[y];
    r.ret = r.twr0 > 0 && r.twr1 > 0 ? r.twr1 / r.twr0 - 1 : null;
  }
  // Schlussrechnung „falls heute alles verkauft“: jede Zahl einzeln, damit sie in der App nachvollziehbar ist
  const stockGainNet = unrealStock - liqStock;
  const etfGainRaw = etfVal - liqEtf - b.etfBasis;
  const potStock = (b.gains[endYear] || 0) + b.carry + stockGainNet;
  const general = (b.vpT[endYear] || 0) + (b.div[endYear] || 0) + etfGain;
  const taxableEnd = Math.max(0, potStock) + general;
  const endCalc = {
    year: endYear, cash: b.cash, stockVal, etfVal, final, liqStock, liqEtf,
    stockBasis: open.reduce((a, p) => a + p.basis, 0), stockGainNet, realizedYear: b.gains[endYear] || 0, carry: b.carry,
    etfBasis: b.etfBasis, etfGainRaw, vpTotal: b.vpTotal || 0, etfExempt: ETF_EXEMPT, etfGain,
    vpYear: b.vpT[endYear] || 0, divYear: b.div[endYear] || 0, potStock, general, taxable: taxableEnd,
    allowance: allowance(endYear), rate: TAX, liabilityYear: liability(b, endYear, stockGainNet, etfGain),
    paidYear: b.paidYear[endYear] || 0, endTax, taxesBefore: b.taxes, afterTax: final - liqStock - liqEtf - endTax,
    contrib: b.contrib,
  };
  const twrPa = years >= 1 && twr[twr.length - 1] > 0 ? Math.pow(twr[twr.length - 1], 1 / years) - 1 : null;
  const bpx = st.kind === 'etf' ? data.bench?.[st.bench]?.px : null;
  const fundPa = bpx && bpx[k0] > 0 && bpx[kEnd] > 0 && years >= 1 ? Math.pow(bpx[kEnd] / bpx[k0], 1 / years) - 1 : null;
  return {
    twrPa, fundPa, endCalc,
    key, label: key === 's1min4' ? minLabel(o, true) : st.label, short: key === 's1min4' ? minLabel(o) : st.short, kind: st.kind, series, contrib: b.contrib, final, afterTax, endTax,
    taxesPaid: b.taxes, vpTotal: b.vpTotal || 0, divTotal: b.divTotal || 0, fees: b.fees, spreadCost: b.spreadCost, trades: b.trades, maxDD, years,
    irr: irr(b.flows, k0, kEnd, final, data), irrAfter: irr(b.flows, k0, kEnd, afterTax, data),
    yearly: b.yearly, log: b.log, months: b.months, open, cash: b.cash, etfValue: etfVal, etfBasis: b.etfBasis,
    start: data.points[k0], end: data.points[kEnd], k0, kEnd,
  };
}

/** Interner Zinsfuß p. a. (Einzahlungen monatlich, Endwert am letzten Tag). */
export function irr(flows, k0, kEnd, finalValue, data) {
  if (!(finalValue > 0) || !flows.length) return null;
  const t = (k) => (Date.parse(data.points[k]) - Date.parse(data.points[k0])) / (365.25 * 864e5);
  const T = t(kEnd);
  const dt = flows.map(([k, cf]) => [T - t(k), cf]);   // Zeitabstände einmal rechnen statt in jeder Iteration
  const npv = (r) => dt.reduce((s, [d, cf]) => s + cf * Math.pow(1 + r, d), 0) + finalValue;
  let lo = -0.99, hi = 2;
  let fLo = npv(lo);
  if (fLo * npv(hi) > 0) return null;
  // Bisektion; npv(lo) nur neu rechnen, wenn sich lo ändert, und Ende, sobald das Intervall nicht mehr kleiner wird
  // (gleiches Ergebnis wie 120 volle Schritte, nur schneller)
  for (let it = 0; it < 120; it++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    const fMid = npv(mid);
    if (fLo * fMid <= 0) hi = mid; else { lo = mid; fLo = fMid; }
  }
  return (lo + hi) / 2;
}

/** Liste eines Monats so, wie das Screening sie damals gezeigt hätte. */
export function monthList(data, k) {
  const cand = new Set(data.cand[k]);
  const s2 = data.s2?.[k] || [];
  const s2sc = data.s2_score?.[k] || [];
  const zr = data.rank_z?.[k] || [];
  return (data.rank[k] || []).map((i, r) => {
    const p = s2.indexOf(i);
    return {
      rank: r + 1, symbol: data.syms[i], name: data.names[i], sector: data.sectors[i], score: zr[r] ?? null,
      cand: cand.has(i), s2rank: p >= 0 ? p + 1 : null, s2score: p >= 0 ? s2sc[p] ?? null : null, s2top: p >= 0 && p < 5,
    };
  });
}

/** Alle Haltedauern des Simulators (Reihenfolge wie im Auswahlfeld). */
export const HOLD_KEYS = ['signal', '1', '1be', '3', '3be', '6', '6be', '12', '12be'];
export const HOLD_SHORT = {
  signal: 'bis Verkaufssignal', 1: '1 Monat halten', '1be': '1 Monat, im Minus warten', 3: '3 Monate halten',
  '3be': '3 Monate, im Minus warten', 6: '6 Monate halten', '6be': '6 Monate, im Minus warten', 12: '12 Monate halten',
  '12be': '12 Monate, im Minus warten', score: 'bis Momentum-Score unter Grenze',
};
const holdsFor = (data, st) => (st.never ? ['signal'] : data.zall ? [...HOLD_KEYS, 'score'] : HOLD_KEYS);

/**
 * Rangliste aller Kombinationen aus Screening-Häufigkeit und Haltedauer für eine
 * Strategie, mit allen übrigen Einstellungen unverändert. Sortiert nach Rendite p. a. nach allem (irrAfter = der fette
 * Wert auf der Kachel). Gewertet wird mit den Standard-Startmonaten (Januar, Januar/Juli, Jan/Apr/Jul/Okt); min/max
 * zeigen die Spanne über alle möglichen Startmonate (Timing-Glück). Gibt zwischendurch die Kontrolle ab, damit die
 * App bedienbar bleibt; token.aborted = true bricht ab (Ergebnis null).
 */
export async function rankCombos(data, key, opts, { onProgress = null, token = null } = {}) {
  const st = STRATEGIES[key];
  if (!st || st.kind === 'etf') return [];
  const holds = holdsFor(data, st);
  const jobs = [];
  for (const freq of Object.keys(FREQ_STEP)) for (const hold of holds) jobs.push({ freq, hold });
  const total = jobs.reduce((a, j) => a + FREQ_STEP[j.freq], 0);
  let done = 0;
  let last = Date.now();
  const rows = [];
  for (const j of jobs) {
    let main = null;
    const vals = [];
    for (let sh = 0; sh < FREQ_STEP[j.freq]; sh++) {
      if (token?.aborted) return null;
      const r = simulate(data, key, { ...opts, freq: j.freq, hold: j.hold, shift: sh });
      if (sh === 0) main = r;
      if (Number.isFinite(r.irrAfter)) vals.push(r.irrAfter);
      done += 1;
      if (Date.now() - last > 40) {
        onProgress?.(done, total);
        await new Promise((res) => setTimeout(res, 0));
        last = Date.now();
      }
    }
    rows.push({
      ...j, irrAfter: main.irrAfter, afterTax: main.afterTax, contrib: main.contrib, gain: main.afterTax - main.contrib,
      maxDD: main.maxDD, trades: main.trades, min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null, n: vals.length,
    });
  }
  if (token?.aborted) return null;
  onProgress?.(total, total);
  return rows.sort((a, b) => (Number.isFinite(b.irrAfter) ? b.irrAfter : -Infinity) - (Number.isFinite(a.irrAfter) ? a.irrAfter : -Infinity));
}

/**
 * Robustheit: dieselbe Einstellung über alle Zeiträume von mindestens 3 Kalenderjahren (Start Jan. des Startjahres,
 * Ende Dez. des Endjahres oder heute) gegen einen ETF-Sparplan mit denselben Einzahlungen, jeweils nach Verkauf,
 * Kosten und Steuern (irrAfter). Nur Zeiträume, in denen der ETF ab dem Start Kurse hat.
 */
function robWindows(data, etfKey) {
  const fy = Number(data.signal_dates[0].slice(0, 4));
  const ly = Number(data.points[data.points.length - 1].slice(0, 4));
  const bpx = data.bench?.[STRATEGIES[etfKey]?.bench]?.px || [];
  const wins = [];
  for (let s = fy; s <= ly - 2; s++) {
    if (!(bpx[startIndex(data, s)] > 0)) continue;
    for (let e = s + 2; e <= ly - 1; e++) wins.push([s, e]);
    wins.push([s, null]);
  }
  return wins;
}

export async function robustness(data, key, opts, etfKey = 'sp500', { onProgress = null, token = null } = {}) {
  const wins = robWindows(data, etfKey);
  const out = [];
  let last = Date.now();
  for (const [i, [s, e]] of wins.entries()) {
    if (token?.aborted) return null;
    const o = { ...opts, startYear: s, endYear: e };
    const v = simulate(data, key, o).irrAfter;
    const etf = simulate(data, etfKey, o).irrAfter;
    out.push({ start: s, end: e, v, etf, diff: Number.isFinite(v) && Number.isFinite(etf) ? v - etf : null });
    if (Date.now() - last > 40) { onProgress?.(i + 1, wins.length); await new Promise((r) => setTimeout(r, 0)); last = Date.now(); }
  }
  const ok = out.filter((x) => x.diff != null);
  return {
    windows: out, n: ok.length, beat: ok.filter((x) => x.diff > 0).length, beat3: ok.filter((x) => x.diff >= 0.03).length,
    worst: ok.reduce((a, x) => (!a || x.diff < a.diff ? x : a), null), best: ok.reduce((a, x) => (!a || x.diff > a.diff ? x : a), null),
  };
}

/**
 * Option „am 15. kaufen“: dieselben Screening-Listen (Monatsende), aber alle Käufe, Verkäufe und Bewertungen am ersten
 * Handelstag ab dem 15. des Folgemonats (data.mid aus der Pipeline). Signale, deren 15. noch nicht erreicht ist,
 * fallen weg. Ohne data.mid: null.
 */
const midCache = new WeakMap();
export function atDay15(data) {
  if (!data?.mid?.points?.length) return null;
  if (midCache.has(data)) return midCache.get(data);
  const K = data.mid.k;
  const cut = (a) => (Array.isArray(a) ? a.slice(0, K) : a);
  const d = { ...data, points: data.mid.points, px: data.mid.px, div: data.mid.div, bench: data.mid.bench, ended: data.mid.ended, day15: true };
  for (const f of ['signal_dates', 'rank', 'cand', 'cand_z', 'rank_z', 'hold', 's2', 's2_score', 's2_world', 'phase_ma', 'phase_panic']) d[f] = cut(data[f]);
  if (data.zall) d.zall = data.zall.map(cut);
  midCache.set(data, d);
  return d;
}


/**
 * Robustheits-Rangliste: jede Kombination aus Screening-Häufigkeit, Startmonat und Haltedauer über alle Zeiträume ab
 * 3 Jahren gegen den ETF. Je Kombination: wie oft besser (beat), wie oft um ≥ 3 Prozentpunkte p. a. besser (beat3),
 * durchschnittlicher und schlechtester Vorsprung. Sortiert nach mode ('beat' oder 'beat3'), dann nach dem anderen
 * Wert, dann nach dem durchschnittlichen Vorsprung.
 */
export async function robustRank(data, key, opts, etfKey = 'sp500', { mode = 'beat', onProgress = null, token = null } = {}) {
  const st = STRATEGIES[key];
  if (!st || st.kind === 'etf') return [];
  const wins = robWindows(data, etfKey);
  const etf = wins.map(([s, e]) => simulate(data, etfKey, { ...opts, startYear: s, endYear: e }).irrAfter);
  const holds = holdsFor(data, st);
  const combos = [];
  for (const freq of Object.keys(FREQ_STEP)) for (let shift = 0; shift < FREQ_STEP[freq]; shift++) for (const hold of holds) combos.push({ freq, shift, hold });
  const total = combos.length * wins.length;
  let done = 0;
  let last = Date.now();
  const rows = [];
  for (const c of combos) {
    let beat = 0, beat3 = 0, n = 0, sum = 0, worst = null;
    for (const [i, [s, e]] of wins.entries()) {
      if (token?.aborted) return null;
      const v = simulate(data, key, { ...opts, freq: c.freq, shift: c.shift, hold: c.hold, startYear: s, endYear: e }).irrAfter;
      done += 1;
      if (Number.isFinite(v) && Number.isFinite(etf[i])) {
        const d = v - etf[i];
        n += 1; sum += d;
        if (d > 0) beat += 1;
        if (d >= 0.03) beat3 += 1;
        if (!worst || d < worst.diff) worst = { start: s, end: e, diff: d };
      }
      if (Date.now() - last > 40) { onProgress?.(done, total); await new Promise((r) => setTimeout(r, 0)); last = Date.now(); }
    }
    rows.push({ ...c, beat, beat3, n, avg: n ? sum / n : null, worst });
  }
  onProgress?.(total, total);
  return sortRobust(rows, mode);
}

export function sortRobust(rows, mode = 'beat') {
  const a = mode === 'beat3' ? 'beat3' : 'beat';
  const b = a === 'beat' ? 'beat3' : 'beat';
  return [...rows].sort((x, y) => (y[a] - x[a]) || (y[b] - x[b]) || ((y.avg ?? -9) - (x.avg ?? -9)));
}
