from datetime import date, timedelta
from unittest.mock import patch

from src.services.screening import theme_performance as themes


def test_explicit_refresh_bypasses_cache_and_keeps_last_success_on_outage():
    dates = [(date.today() - timedelta(days=i)).isoformat() for i in range(5, -1, -1)]
    benchmark = dict(zip(dates, [(price, 100) for price in range(100, 106)]))
    sector = dict(zip(dates, [(price, 100) for price in range(100, 111, 2)]))

    from src.services.screening import theme_constituents as stocks

    with patch.object(themes, "_cache", {}), patch.object(stocks, "holdings_snapshot", return_value={"status": "unavailable"}), patch.object(
        themes, "_daily_bars", side_effect=lambda symbol: {"SPY": benchmark, "XLK": sector}.get(symbol, {}),
    ) as read:
        success = themes.market_theme_performance("us")
        xl = next(row for row in success["items"] if row["symbol"] == "XLK")
        assert round(xl["relative_pct"], 2) == 5
        assert xl["heat_score"] is None
        assert not success["cache_used"]
        initial_calls = read.call_count

        assert themes.market_theme_performance("us")["cache_used"]
        assert read.call_count == initial_calls

        read.side_effect = None
        read.return_value = {}
        fallback = themes.market_theme_performance("us", refresh=True)
        assert read.call_count > initial_calls
        assert fallback["cache_used"] and fallback["refresh_failed"]
        assert fallback["fetched_at"] == success["fetched_at"]


def test_theme_constituents_keep_local_stocks_first_and_survive_source_failure():
    from src.services.screening import theme_constituents as stocks

    payload = b"""
      <small data-zrcheck="holdings-daily-asofdate">As of 30 Nov 2026</small>
      <table id="top-ten">
        <tr><td>CATL</td><td>300750 C2</td><td>Shenzhen</td><td></td><td></td><td></td><td>16</td></tr>
        <tr><td>LI AUTO</td><td>2015 HK</td><td>Hong Kong</td><td></td><td></td><td></td><td>2</td></tr>
        <tr><td>LI AUTO</td><td>2015 HK</td><td>Hong Kong</td><td></td><td></td><td></td><td>1</td></tr>
      </table>
    """

    with patch.object(stocks, "_cache", {}), patch.object(stocks, "_read", return_value=payload) as read, patch.object(
        stocks, "market_bars", return_value={},
    ) as prices:
        result = stocks.theme_constituents("hk", "2845.HK")
        assert result["holdings_as_of"] == "2026-11-30"
        assert result["same_market_count"] == 1
        assert [item["symbol"] for item in result["items"]] == ["02015.HK", "300750.SZ"]
        assert result["items"][0]["weight_pct"] == 3
        assert result["items"][0]["five_session_pct"] is None
        assert {call.args[0] for call in prices.call_args_list} == {"2845.HK", "2015.HK", "300750.SZ"}

        read.side_effect = OSError("offline")
        fallback = stocks.theme_constituents("hk", "2845.HK", refresh=True)
        assert fallback["status"] == "stale" and fallback["cache_used"]
        assert fallback["items"] == result["items"]


def test_theme_scores_distinguish_equal_returns_with_different_participation():
    from src.services.screening.theme_scoring import stock_heat, theme_evaluation

    dates = [str(i) for i in range(21)]
    market = {day: (100, 100) for day in dates}
    climbing = {day: (100 + i / 2, 200 if i == 20 else 100) for i, day in enumerate(dates)}
    concentrated = {day: (110 if i == 20 else 100, 100) for i, day in enumerate(dates)}
    rising = [{"change_pct": 1}] * 5
    falling = [{"change_pct": -1}] * 5
    first = theme_evaluation(climbing, market, dates, rising, 5)
    second = theme_evaluation(concentrated, market, dates, falling, 5)
    assert first["score_status"] == "available"
    assert first["persistence_score"] == 100 and first["breadth_score"] == 100
    assert first["volume_ratio"] == 2
    assert first["heat_score"] > second["heat_score"]
    assert first["timeline"][0]["date"] == dates[-1]
    assert [event["event"] for event in first["activity_timeline"]] == ["current"]
    assert first["activity_timeline"][0]["up_count"] == 5
    assert stock_heat(climbing, market, dates) > stock_heat(concentrated, market, dates)

    partial = theme_evaluation(climbing, market, dates, rising[:2], 5)
    assert partial["score_status"] == "partial" and partial["breadth_score"] is None
    assert theme_evaluation(climbing, market, dates[:-1], rising, 5)["heat_score"] is None


def test_full_issuer_table_uses_local_and_cross_market_holdings_without_quote_calls():
    from src.services.screening import theme_constituents as stocks

    rows = "".join(
        f"<tr><td>Stock {i}</td><td>{i} HK</td><td>Hong Kong</td><td></td><td></td><td></td><td>5</td></tr>"
        for i in range(1, 12)
    )
    payload = f"""
      <small data-zrcheck="holdings-daily-asofdate">As of 30 Nov 2026</small>
      <table id="top-ten"><tr><td>Not the full list</td></tr></table>
      <table id="holdingsList">{rows}
        <tr><td>Kioxia</td><td>285A JP</td><td>Tokyo</td><td></td><td></td><td></td><td>3</td></tr>
      </table>
    """.encode()
    with patch.object(stocks, "_cache", {}), patch.object(stocks, "_read", return_value=payload), patch.object(
        stocks, "market_bars",
    ) as prices:
        result = stocks.theme_constituents("hk", "3119.HK", all_holdings=True)
        assert result["full_disclosure"]
        assert result["listed_count"] == 12
        assert result["same_market_count"] == 11
        assert result["items"][-1]["symbol"] == "285A.T"
        assert all(row["change_pct"] is None for row in result["items"])
        prices.assert_not_called()


def test_reading_cached_themes_never_starts_a_refresh():
    saved = {"items": [{"symbol": "XLK"}], "fetched_at": "2026-11-30T15:30:00Z"}
    with patch.object(themes, "_cache", {}), patch.object(themes, "_load") as read:
        assert themes.market_theme_performance("us", cache_only=True)["items"] == []
        themes._cache["us"] = (0.0, saved)
        result = themes.market_theme_performance("us", cache_only=True)
        assert result["cache_used"]
        assert result["items"] == saved["items"]
        read.assert_not_called()


def test_daily_name_is_from_the_matching_security_and_preserves_chinese_names():
    from src.services.screening.theme_constituents import stock_display_names

    chart = {"meta": {"symbol": "GE", "exchangeTimezoneName": "America/New_York",
                      "longName": "GE Aerospace"}, "timestamp": [1764630000],
             "indicators": {"adjclose": [{"adjclose": [100]}]}}
    with patch.object(themes, "daily_chart", return_value=chart):
        assert themes._daily_history("GE").name == "GE Aerospace"
        assert themes._daily_history("TTWO").name is None
    ge = {"symbol": "GE", "market": "us", "name": "GENERAL ELECTRIC"}
    aapl = {"symbol": "AAPL", "market": "us", "name": "APPLE INC"}
    assert stock_display_names(ge, "GE Aerospace") == {"name": "GE Aerospace", "name_zh": None}
    assert stock_display_names(aapl, "Apple Inc.") == {"name": "Apple Inc.", "name_zh": "苹果"}
