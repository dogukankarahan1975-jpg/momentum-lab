import numpy as np
import pandas as pd
import pytest

from pipeline import market


def test_market_today_hand_calculated():
    """Drei Tech-Aktien +10 %, +2 %, −4 % (Ø +2,667 %), eine Energie-Aktie +1 %, eine ohne Kurs heute,
    eine mit unplausiblem Sprung (+80 %, ausgelassen). Branchen-Durchschnitt erst ab 3 Aktien."""
    idx = pd.bdate_range("2026-12-07", periods=2)
    adj = pd.DataFrame({"A": [100, 110], "B": [50, 51], "C": [25, 24], "E": [10, 10.1],
                        "X": [20, np.nan], "J": [5, 9]}, index=idx)
    meta = pd.DataFrame({"name": ["Alpha", "Beta", "Gamma", "Energy", "Ex", "Jump"],
                         "sector": ["IT", "IT", "IT", "Energie", "IT", "IT"]}, index=list("ABCEXJ"))
    t = market.market_today(adj, meta, idx[-1], top=2)
    assert t["n"] == 4 and t["up"] == 3 and t["down"] == 1
    assert t["median"] == pytest.approx((0.02 + 0.01) / 2)
    assert [s["sector"] for s in t["sectors"]] == ["IT"]                       # Energie nur 1 Aktie
    assert t["sectors"][0]["change"] == pytest.approx((0.10 + 0.02 - 0.04) / 3, abs=1e-5)
    assert [g["symbol"] for g in t["gainers"]] == ["A", "B"]
    assert [g["symbol"] for g in t["losers"]] == ["C", "E"]
    assert t["gainers"][0]["name"] == "Alpha" and t["gainers"][0]["change"] == pytest.approx(0.10)


def test_index_lines_in_euro_and_day_change():
    idx = pd.bdate_range("2026-01-01", periods=30)
    usd = pd.DataFrame({"adj": np.linspace(100, 129, 30)}, index=idx)
    eur = pd.DataFrame({"adj": np.linspace(50, 79, 30)}, index=idx)
    fx = pd.DataFrame({"USD": [1.25] * 30}, index=idx)            # 1 EUR = 1,25 USD
    out = market.index_lines({"ACWI": usd, "EUNL.DE": eur}, fx, idx[-1])
    assert set(out) == {"all_world", "msci_world"}
    assert out["all_world"]["values"][0] == pytest.approx(80.0)    # 100 USD / 1,25
    assert out["msci_world"]["values"][-1] == pytest.approx(79.0)
    d = market.day_change(pd.Series(out["msci_world"]["values"], index=pd.to_datetime(out["msci_world"]["dates"])))
    assert d["change"] == pytest.approx(79 / 78 - 1, abs=1e-5)
