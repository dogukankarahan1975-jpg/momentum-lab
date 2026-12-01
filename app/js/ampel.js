// Marktphasen-Ampel: Momentum-Strategie fortführen oder aussetzen? (METHODIK §6a)
// Regel: Liegt der Markt – alle Aktien der gewählten Liste gleich gewichtet – unter seiner 200-Tage-Linie, wird
// ausgesetzt. Grundlage: Daniel & Moskowitz (2016), Cooper, Gutierrez & Hameed (2004); geprüft im Backtest der App
// (Variante „App-Regeln + Markt-Trendfilter“) und im Simulator („Bei roter Ampel aussetzen“).
import { fmtDate, fmtNum, fmtPct } from './fmt.js';
import { html } from './ui.js';

/** Zustand aus den Marktdaten des Datenlaufs: go (grün), pause (rot) oder none (keine Bewertung). */
export function ampelState(market, fr = null) {
  if (!market || typeof market.ew_above_ma200 !== 'boolean') {
    return { state: 'none', reason: 'Die Marktphase wird erst ab dem nächsten Datenlauf berechnet.' };
  }
  if (fr && fr.ok === false) {
    return { state: 'none', reason: `Die Daten sind ${fr.label}. Ohne aktuelle Kurse gibt es keine Bewertung der Marktphase.` };
  }
  return {
    state: market.ew_above_ma200 ? 'go' : 'pause',
    dist: Number.isFinite(market.ew_dist_ma200) ? market.ew_dist_ma200 : null,
    date: market.ew_date || null,
    n: Number.isFinite(market.ew_stocks) ? market.ew_stocks : null,
  };
}

/** Belege aus dem großen Backtest der App: App-Regeln Top 10 ohne und mit Ampel (Markt-Trendfilter). */
export function ampelEvidence(bt) {
  const v = Object.fromEntries((bt?.variants || []).map((x) => [x.id, x]));
  const a = v.app_top10?.metrics;
  const b = v.app_top10_regime?.metrics;
  if (!a || !b || !Number.isFinite(a.cagr) || !Number.isFinite(b.cagr)) return null;
  let missed = null;   // größte verpasste Erholung
  let saved = null;    // größter vermiedener Verlust
  for (const p of bt.regimes?.periods || []) {
    const x = p.returns?.app_top10;
    const y = p.returns?.app_top10_regime;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x - y > 0 && (!missed || x - y > missed.without - missed.with)) missed = { name: p.name, without: x, with: y };
    if (y - x > 0 && (!saved || y - x > saved.with - saved.without)) saved = { name: p.name, without: x, with: y };
  }
  return { from: bt.period?.start || null, to: bt.period?.end || null, without: a, with: b, missed, saved };
}

const TITLE = { go: 'FORTFAHREN', pause: 'AUSSETZEN', none: 'KEINE BEWERTUNG' };
const COLOR = { go: 'var(--good)', pause: 'var(--critical)', none: 'var(--ink-3)' };
const BG = { go: 'var(--good-bg)', pause: 'var(--critical-bg)', none: 'var(--surface)' };

/** Ampel als Kasten. compact = nur Kernaussage (Übersicht). */
export function ampelHTML(market, fr, bt, { compact = false } = {}) {
  const a = ampelState(market, fr);
  const ev = ampelEvidence(bt);
  const what = a.n ? `alle ${fmtNum(a.n, 0)} Aktien der Liste gleich gewichtet` : 'alle Aktien der Liste gleich gewichtet';
  const where = a.dist == null ? '' : ` ${fmtPct(Math.abs(a.dist), 1, false)} ${a.dist >= 0 ? 'über' : 'unter'}`;
  const text = a.state === 'go'
    ? html`Der Markt (${what}) liegt${where} seiner 200-Tage-Linie${a.date ? ` (Stand ${fmtDate(a.date)})` : ''}. Momentum-Strategie wie gewohnt weiterführen.`
    : a.state === 'pause'
      ? html`Der Markt (${what}) liegt${where || ' unter'} seiner 200-Tage-Linie${a.date ? ` (Stand ${fmtDate(a.date)})` : ''}. Regel: <b>keine neuen Momentum-Käufe, Momentum-Aktien verkaufen, Sparrate auf dem Konto sammeln</b>, bis die Ampel wieder grün ist.`
      : html`${a.reason}`;
  const hints = [];
  if (market?.bear_state) hints.push(html`<li>Der Markt liegt über 24 Monate im Minus. Nach solchen Phasen kam es öfter zu Momentum-Crashs, wenn der Markt plötzlich drehte (Daniel & Moskowitz 2016).</li>`);
  if (market?.vol_shock) hints.push(html`<li>Volatilitätsschock (MSCI-Regel): Die Schwankung am Gesamtmarkt ist sprunghaft gestiegen.${volEvidence(bt)}</li>`);
  return String(html`<section class="ampel" role="status" style="border:1px solid ${COLOR[a.state]};border-left-width:6px;background:${BG[a.state]};border-radius:var(--r-group);padding:12px 14px;margin:0 0 14px">
    <div style="display:flex;align-items:center;gap:10px"><span aria-hidden="true" style="width:16px;height:16px;border-radius:50%;flex:none;background:${COLOR[a.state]}"></span>
      <div style="font-weight:800;font-size:19px;letter-spacing:.3px;color:${COLOR[a.state]}">${TITLE[a.state]}</div>
      <div class="xs muted" style="margin-left:auto">Marktphasen-Ampel</div></div>
    <p class="small" style="margin:8px 0 0">${text}</p>
    ${compact ? '' : html`<details style="margin-top:8px"><summary class="small" style="color:var(--ice);cursor:pointer">Warum diese Regel? Belege und Grenzen</summary>
      <div class="small" style="margin-top:6px">
        <p style="margin:0 0 6px">Momentum hat historisch vor allem in und direkt nach Krisen gelitten: nach Kursstürzen und bei hoher Unsicherheit, besonders wenn der Markt dann plötzlich dreht (Daniel & Moskowitz 2016, „Momentum Crashes“). Gewinne gab es fast nur nach steigenden Märkten (Cooper, Gutierrez & Hameed 2004, „Market States and Momentum“). Die 200-Tage-Linie ist ein einfacher, vorab festgelegter Trendfilter dafür.</p>
        ${ev ? html`<p style="margin:0 0 6px">Im Backtest der App (${ev.from ? `${String(ev.from).slice(0, 4)}–${String(ev.to || '').slice(0, 4)}, ` : ''}App-Regeln Top 10, heutige Indexmitglieder): mit Ampel <b>${fmtPct(ev.with.cagr, 1)}</b> statt ${fmtPct(ev.without.cagr, 1)} pro Jahr, größter Verlust ${fmtPct(ev.with.max_drawdown, 0)} statt ${fmtPct(ev.without.max_drawdown, 0)}${Number.isFinite(ev.with.cash_share) ? `, ${fmtNum(ev.with.cash_share * 100, 0)} % der Zeit ausgesetzt` : ''}.${ev.saved ? ` ${ev.saved.name}: ${fmtPct(ev.saved.with, 0)} statt ${fmtPct(ev.saved.without, 0)}.` : ''}${ev.missed ? ` Der Preis: verpasste Erholungen, z. B. ${ev.missed.name}: ${fmtPct(ev.missed.with, 0)} statt ${fmtPct(ev.missed.without, 0)}.` : ''}</p>` : ''}
        <p style="margin:0 0 6px">Mit deinen eigenen Einstellungen prüfen: Übersicht → Backtest → Simulator → „Bei roter Ampel aussetzen“ und „Beste Kombination finden“. Gemessen wird täglich zum Datenstand; im Backtest und Simulator wird nur an den Screening-Terminen geschaut.</p>
        <p class="xs muted" style="margin:0">Grenzen: Vergangene Krisen wiederholen sich nicht genau gleich. Ein Trendfilter steigt oft zu spät aus und zu spät wieder ein. Verkäufe lösen Steuern aus. Das ist keine Anlageberatung.</p>
      </div></details>`}
    ${hints.length && !compact ? html`<div class="xs" style="margin-top:8px"><b>Weitere Hinweise</b> (nicht Teil der Ampel):<ul style="margin:4px 0 0;padding-left:18px">${hints}</ul></div>` : ''}
  </section>`);
}

function volEvidence(bt) {
  const v = Object.fromEntries((bt?.variants || []).map((x) => [x.id, x]));
  const a = v.app_top10?.metrics;
  const b = v.app_top10_volshock?.metrics;
  if (!a || !b || !Number.isFinite(a.cagr) || !Number.isFinite(b.cagr)) return '';
  return ` MSCI rechnet dann nur noch mit 6-Monats-Momentum. Im Backtest brachte diese Regel ${fmtPct(b.cagr, 1)} statt ${fmtPct(a.cagr, 1)} pro Jahr, deshalb ist sie nicht Teil der Ampel.`;
}
