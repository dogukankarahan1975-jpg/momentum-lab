// Übersicht: Markt- bzw. Depotentwicklung als Chart (1 Monat bis 10 Jahre) und „Markt heute“ in einfachen Worten.
// Alles stammt aus den Kursdaten des Datenlaufs; Gründe aus Nachrichten zeigt die App bewusst nicht (nichts erfinden).
import { lineChart } from '../charts.js';
import { cachedStatus, freshness, getUniverse, loadMarket, loadMonthly, loadStatus, UNIVERSE_LABEL } from '../data.js';
import { depotSeries } from '../depot.js';
import { fmtDate, fmtEUR, fmtNum, fmtPct } from '../fmt.js';
import { PERIOD_TEXT, changeOf, periodButtons, sliceByPeriod } from '../periods.js';
import { state } from '../state.js';
import { db, getSetting, setSetting } from '../store.js';
import { html, note, raw, universeSwitch } from '../ui.js';
import { wireUniverse } from '../main.js';

const LINES = [['msci_world', 'MSCI World'], ['all_world', 'All World'], ['sp500', 'S&P 500'], ['depot', 'Mein Depot']];

export async function render(root) {
  const [status, market, lastBackup, changes] = await Promise.all([
    cachedStatus() ? Promise.resolve(cachedStatus()) : loadStatus().catch(() => null),
    loadMarket().catch(() => null), getSetting('lastBackupAt', null), getSetting('changesSinceBackup', 0),
  ]);
  const fr = freshness(status?.asof);
  let line = await getSetting('homeLine', 'msci_world');
  let per = await getSetting('homePeriod', '1y');
  const parts = [];
  if (status?.demo) parts.push(html`<div class="demo-banner">DEMO-DATEN: erfundene Kurse und Unternehmen</div>`);
  parts.push(html`<h1>Übersicht</h1>
    <p class="lede">${status?.asof ? `Datenstand ${fmtDate(status.asof)} (${fr.label})` : 'Noch keine Daten vom Datenlauf.'}</p>`);
  if (status?.overall === 'fehler') parts.push(note('error', `Der letzte Datenlauf ist fehlgeschlagen. ${status.messages?.filter((m) => m.level === 'fehler').map((m) => m.text).join(' ') || ''}`));
  else if (status && !fr.ok) parts.push(note('warn', `Die Daten sind ${fr.label}. Empfehlungen gibt es erst mit aktuellen Daten wieder.`));

  // Chart
  parts.push(html`<section class="panel">
    <div class="seg" role="group" aria-label="Linie" style="margin:0 0 8px">${LINES.map(([k, l]) => html`<button type="button" data-line="${k}" aria-pressed="${k === line}">${l}</button>`)}</div>
    ${raw(periodButtons(per))}
    <p class="small" id="chgtxt" style="margin:4px 0 6px"></p>
    <div id="homechart"></div>
    <details class="more"><summary>ⓘ So ist das gerechnet</summary><p class="small">Index-Linien: Kurse der ETFs in Euro inklusive wieder angelegter Dividenden (iShares Core MSCI World, iShares MSCI ACWI in Euro umgerechnet mit EZB-Kursen, iShares Core S&P 500). Die Prozentzahl ist die Veränderung vom ersten bis zum letzten Kurs im gewählten Zeitraum. „Mein Depot“: Wert deiner Positionen zu Monatsenden aus deinen Buchungen, danach die Werte deiner Screenings; gestrichelt das investierte Geld. Kurse: Yahoo Finance (inoffiziell).</p></details>
  </section>`);

  // Markt heute
  parts.push(html`<h2 style="display:flex;align-items:baseline;gap:8px">Markt heute${market?.today?.date ? html` <span class="small muted" style="font-weight:500">${fmtDate(market.today.date)}</span>` : ''}</h2>
    ${universeSwitch(getUniverse())}
    <section class="panel">${market ? todayBlock(market) : html`<p class="small muted" style="margin:0">Die Marktzahlen entstehen mit dem nächsten Datenlauf.</p>`}</section>`);

  // Backup-Erinnerung
  const days = lastBackup ? (Date.now() - new Date(lastBackup)) / 86400000 : Infinity;
  if (state.positions.length && (days > (state.settings?.backupReminderDays || 14) || changes > 20)) {
    parts.push(note('warn', html`${lastBackup ? `Letztes Backup vor ${Math.floor(days)} Tagen` : 'Noch kein Backup erstellt'}${changes ? `, seitdem ${changes} Änderungen` : ''}. <a href="#/einstellungen">Jetzt sichern</a>`));
  }
  parts.push(html`<p class="xs muted">Momentum Lab ist ein privates Analysewerkzeug und keine Anlageberatung.</p>`);
  root.innerHTML = parts.join('');
  wireUniverse(root);

  let depot = null;
  const draw = async () => {
    root.querySelectorAll('[data-line]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.line === line)));
    root.querySelectorAll('[data-per]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.per === per)));
    const el = root.querySelector('#homechart');
    const txt = root.querySelector('#chgtxt');
    const short = per === '1m' || per === '3m';
    const xFmt = (d) => d.toLocaleDateString('de-DE', short ? { day: '2-digit', month: '2-digit' } : { month: '2-digit', year: '2-digit' });
    if (line === 'depot') {
      if (!depot) {
        try { depot = depotSeries(state.positions, state.txs, await loadMonthly(), await db.all('valuations')); } catch { depot = { value: [], invested: [] }; }
      }
      const v = sliceByPeriod(depot.value, per);
      const inv = sliceByPeriod(depot.invested, per);
      if (v.length < 2) {
        txt.textContent = '';
        el.innerHTML = String(html`<p class="small muted" style="margin:0">${state.positions.length ? 'Für diesen Zeitraum gibt es zu wenige Depotwerte (Monatswerte und Screenings). Wähle einen längeren Zeitraum.' : 'Noch keine Positionen im Depot.'}</p>`);
        return;
      }
      const last = v[v.length - 1], lastInv = inv[inv.length - 1];
      txt.innerHTML = String(html`<b>${fmtEUR(last[1], 0)}</b> am ${fmtDate(last[0])}, investiert ${fmtEUR(lastInv?.[1], 0)}${lastInv ? html` · <span class="${last[1] >= lastInv[1] ? 'pos' : 'neg'}">${fmtEUR(last[1] - lastInv[1], 0)}</span>` : ''}`);
      lineChart(el, { height: 200, label: 'Depotentwicklung', xIsYear: !short && per !== '6m' && per !== '1y', xFmt, yFmt: (y) => fmtEUR(y, 0).replace(/\s?€/, ''), tipFmt: (y) => fmtEUR(y, 0),
        series: [{ name: 'Depotwert', short: 'Wert', points: v }, { name: 'Investiert', short: 'Einstand', points: inv, color: 'var(--ink-3)', width: 1.5, dash: '4 3' }] });
      return;
    }
    const L = market?.lines?.[line];
    if (!L) { txt.textContent = ''; el.innerHTML = '<p class="small muted" style="margin:0">Die Kurse dieser Linie entstehen mit dem nächsten Datenlauf.</p>'; return; }
    const pts = sliceByPeriod(L.dates.map((d, i) => [d, L.values[i]]), per);
    const ch = changeOf(pts);
    if (!ch) { txt.textContent = ''; el.innerHTML = '<p class="small muted" style="margin:0">Zu wenige Kurse für diesen Zeitraum.</p>'; return; }
    txt.innerHTML = String(html`${L.name}: <b class="${ch.change >= 0 ? 'pos' : 'neg'}">${fmtPct(ch.change)}</b> in ${PERIOD_TEXT[per]} <span class="muted">(${fmtDate(ch.from[0])} bis ${fmtDate(ch.to[0])}, ${L.currency_note})</span>`);
    const base = ch.from[1];
    lineChart(el, { height: 200, label: `${L.name} ${PERIOD_TEXT[per]}`, area: true, zero: true, endLabels: false, xIsYear: !short && per !== '6m' && per !== '1y', xFmt,
      yFmt: (y) => `${fmtNum(y * 100, 0)} %`, tipFmt: (y) => fmtPct(y),
      series: [{ name: L.name, short: fmtPct(ch.change, 0), points: pts.map(([d, v]) => [d, v / base - 1]), color: ch.change >= 0 ? 'var(--good)' : 'var(--critical)' }] });
  };
  root.querySelectorAll('[data-line]').forEach((b) => { b.onclick = () => { line = b.dataset.line; setSetting('homeLine', line); draw(); }; });
  root.querySelectorAll('[data-per]').forEach((b) => { b.onclick = () => { per = b.dataset.per; setSetting('homePeriod', per); draw(); }; });
  draw();
}

/** „Markt heute“: das Wichtigste in einfachen Worten, Einzelheiten zum Aufklappen. Nur gemessene Zahlen. */
export function todayBlock(m) {
  const id = m.index_day || {};
  const t = m.today || {};
  const idx = [['sp500', 'S&P 500'], ['msci_world', 'MSCI World'], ['all_world', 'All World']].filter(([k]) => id[k]);
  const lines = [];
  if (idx.length) lines.push(html`<li>${idx.map(([k, n], i) => html`${i ? ', ' : ''}${n} <b class="${id[k].change >= 0 ? 'pos' : 'neg'}">${fmtPct(id[k].change, 1)}</b>`)} <span class="muted">(ETFs in Euro, letzter Handelstag)</span></li>`);
  if (m.eurusd && Number.isFinite(m.eurusd.change)) {
    const c = m.eurusd.change;
    lines.push(html`<li>${Math.abs(c) < 0.001 ? 'Der Dollar-Kurs blieb fast gleich.'
      : c > 0 ? html`Der Euro wurde ${fmtPct(c, 1, false)} stärker (1 € = ${fmtNum(m.eurusd.eurusd, 4)} $). Das macht US-Aktien für uns in Euro etwas weniger wert.`
        : html`Der Euro wurde ${fmtPct(-c, 1, false)} schwächer (1 € = ${fmtNum(m.eurusd.eurusd, 4)} $). Das macht US-Aktien für uns in Euro etwas mehr wert.`}</li>`);
  }
  if (t.n) {
    const share = t.up / t.n;
    lines.push(html`<li>${t.up} von ${t.n} Aktien der Liste stiegen, ${t.down} fielen: ${share >= 0.6 ? 'breit nach oben' : share <= 0.4 ? 'breit nach unten' : 'gemischt'}.</li>`);
    if (t.sectors?.length >= 2) {
      const best = t.sectors[0], worst = t.sectors[t.sectors.length - 1];
      lines.push(html`<li>Stärkste Branche: ${best.sector} ${fmtPct(best.change, 1)}, schwächste: ${worst.sector} ${fmtPct(worst.change, 1)}.</li>`);
    }
  }
  const up = (t.gainers || []).filter((x) => x.change > 0);
  const down = (t.losers || []).filter((x) => x.change < 0);
  const mover = (x) => html`<div class="row" style="padding:8px 12px"><div class="grow"><div class="title" style="font-size:14px">${x.name}</div><div class="sub">${x.sector}</div></div><div class="end"><b class="${x.change >= 0 ? 'pos' : 'neg'}">${fmtPct(x.change, 1)}</b></div></div>`;
  return html`<ul class="small" style="margin:0;padding-left:18px">${lines.length ? lines : html`<li>Für den letzten Handelstag liegen noch keine Zahlen vor.</li>`}</ul>
    <details class="more"><summary>Details: Gewinner, Verlierer, alle Branchen</summary>
      ${up.length ? html`<p class="small" style="margin:8px 0 4px"><b>Größte Gewinner</b></p><div class="group">${up.map(mover)}</div>` : ''}
      ${down.length ? html`<p class="small" style="margin:8px 0 4px"><b>Größte Verlierer</b></p><div class="group">${down.map(mover)}</div>` : ''}
      ${t.sectors?.length ? html`<p class="small" style="margin:8px 0 4px"><b>Branchen</b> (Durchschnitt der Aktien)</p><div class="group">${t.sectors.map((s) => html`<div class="row" style="padding:7px 12px"><div class="grow">${s.sector} <span class="xs muted">${s.n} Aktien</span></div><div class="end"><b class="${s.change >= 0 ? 'pos' : 'neg'}">${fmtPct(s.change, 1)}</b></div></div>`)}</div>` : ''}
      <p class="xs muted" style="margin:8px 0 0">So ist das gerechnet: Veränderung des letzten Schlusskurses gegenüber dem Handelstag davor, je Aktie in ihrer Börsenwährung; nur Aktien mit Kurs an diesem Tag; Sprünge ab ±50 % gelten als Datenfehler. Liste: ${m.universe || UNIVERSE_LABEL[getUniverse()]}. Warum sich der Markt bewegt hat (Nachrichten), zeigt die App nicht: Dafür gibt es keine kostenlose, verlässliche Quelle, und Gründe zu raten wäre unseriös.</p>
    </details>`;
}
