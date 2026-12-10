"""Marktdaten für die Übersicht: Tageskurse wichtiger Index-ETFs in Euro (Chart 1 Monat bis 10 Jahre) und
„Markt heute“ – nur gemessene Zahlen aus den eigenen Kursdaten (keine Nachrichten, keine erfundenen Gründe)."""
from __future__ import annotations

import numpy as np
import pandas as pd

# Linien im Chart: (Schlüssel, Name, Symbol, Währung). Total-Return-Näherung über bereinigte Kurse.
LINES = [
    ("msci_world", "MSCI World", "EUNL.DE", "EUR"),
    ("all_world", "MSCI ACWI (All World)", "ACWI", "USD"),
    ("sp500", "S&P 500", "SXR8.DE", "EUR"),
]
MAX_ABS_DAY = 0.5        # Tagesbewegungen ab ±50 % gelten als Datenfehler
MIN_SECTOR = 3           # Branchen-Durchschnitt erst ab 3 Aktien


def _eur(series: pd.Series, cur: str, fx: pd.DataFrame) -> pd.Series:
    if cur == "EUR":
        return series
    if fx is None or cur not in fx.columns:
        return pd.Series(dtype=float)
    rate = fx[cur].reindex(fx.index.union(series.index)).ffill().reindex(series.index)
    return series / rate


def index_lines(bench_frames: dict, fx: pd.DataFrame, asof: pd.Timestamp, years: int = 10) -> dict:
    out = {}
    start = asof - pd.DateOffset(years=years)
    for key, name, sym, cur in LINES:
        df = bench_frames.get(sym)
        if df is None or "adj" not in df:
            continue
        s = _eur(df["adj"].dropna(), cur, fx).dropna()
        s = s[(s.index >= start) & (s.index <= asof)]
        if len(s) < 20:
            continue
        out[key] = {"name": name, "symbol": sym, "currency_note": "in Euro" if cur == "EUR" else f"in Euro umgerechnet ({cur}, EZB-Kurse)",
                    "dates": [d.strftime("%Y-%m-%d") for d in s.index], "values": [round(float(v), 4) for v in s.values]}
    return out


def day_change(s: pd.Series):
    s = s.dropna()
    if len(s) < 2:
        return None
    return {"date": s.index[-1].strftime("%Y-%m-%d"), "prev": s.index[-2].strftime("%Y-%m-%d"),
            "change": round(float(s.iloc[-1] / s.iloc[-2] - 1), 5)}


def market_today(adj: pd.DataFrame, meta: pd.DataFrame, asof: pd.Timestamp, top: int = 5) -> dict:
    """Bewegung des letzten Handelstags (asof) gegenüber dem Handelstag davor, je Aktie in Landeswährung.
    Nur Aktien mit Kurs genau am asof-Tag und am Vortag ihrer eigenen Börse."""
    rets = {}
    for s in adj.columns:
        col = adj[s].dropna()
        col = col[col.index <= asof]
        if len(col) < 2 or col.index[-1] != asof:
            continue
        r = float(col.iloc[-1] / col.iloc[-2] - 1)
        if np.isfinite(r) and abs(r) < MAX_ABS_DAY:
            rets[s] = r
    if not rets:
        return {"date": asof.strftime("%Y-%m-%d"), "n": 0}
    r = pd.Series(rets)
    sec = meta.reindex(r.index)["sector"].fillna("").replace("", "Sonstige")
    by = r.groupby(sec).agg(["mean", "count"])
    by = by[by["count"] >= MIN_SECTOR].sort_values("mean", ascending=False)
    name = meta.reindex(r.index)["name"].fillna(pd.Series(r.index, index=r.index))
    mk = lambda idx: [{"symbol": s, "name": str(name[s]), "sector": str(sec[s]), "change": round(float(r[s]), 5)} for s in idx]  # noqa: E731
    order = r.sort_values(ascending=False)
    return {
        "date": asof.strftime("%Y-%m-%d"), "n": int(len(r)), "up": int((r > 0).sum()), "down": int((r < 0).sum()),
        "median": round(float(r.median()), 5), "mean": round(float(r.mean()), 5),
        "sectors": [{"sector": k, "change": round(float(v["mean"]), 5), "n": int(v["count"])} for k, v in by.iterrows()],
        "gainers": mk(order.index[:top]), "losers": mk(order.index[::-1][:top]),
    }


def build_market(bench_frames: dict, fx: pd.DataFrame, adj: pd.DataFrame, meta: pd.DataFrame, asof: pd.Timestamp,
                 universe_label: str) -> dict:
    lines = index_lines(bench_frames, fx, asof)
    days = {k: day_change(pd.Series(v["values"], index=pd.to_datetime(v["dates"]))) for k, v in lines.items()}
    fxd = None
    if fx is not None and "USD" in fx.columns:
        u = fx["USD"].dropna()
        u = u[u.index <= asof]
        if len(u) >= 2:
            fxd = {"date": u.index[-1].strftime("%Y-%m-%d"), "eurusd": round(float(u.iloc[-1]), 4),
                   "change": round(float(u.iloc[-1] / u.iloc[-2] - 1), 5)}
    return {"schema": 1, "asof": asof.strftime("%Y-%m-%d"), "universe": universe_label, "lines": lines,
            "index_day": days, "eurusd": fxd, "today": market_today(adj, meta, asof)}
