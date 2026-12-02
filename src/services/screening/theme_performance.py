"""Representative sector and theme ETFs, compared with a same-market benchmark."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import lru_cache
from math import isfinite
from threading import Lock
from time import monotonic
from typing import NamedTuple
from zoneinfo import ZoneInfo

from data_provider.yahoo_chart import daily_chart

from .theme_scoring import stock_heat, theme_evaluation

_THEME_FUNDS = {
    "us": ("SPY", (
        ("XLK", "科技", "Technology"),
        ("XSD", "半导体", "Semiconductors"),
        ("XLF", "金融", "Financials"),
        ("XLE", "能源", "Energy"),
        ("XLV", "医疗保健", "Health care"),
        ("XLY", "可选消费", "Consumer discretionary"),
        ("XLC", "通信服务", "Communication services"),
        ("XLP", "必需消费", "Consumer staples"),
        ("XLI", "工业", "Industrials"),
        ("XLB", "材料", "Materials"),
        ("XLRE", "房地产", "Real estate"),
        ("XLU", "公用事业", "Utilities"),
    )),
    "hk": ("2800.HK", (
        ("3067.HK", "恒生科技", "Hang Seng Tech"),
        ("2820.HK", "生物科技", "Biotechnology"),
        ("3110.HK", "恒生高股息", "Hang Seng High Dividend"),
        ("2845.HK", "中国电动车与电池", "China EVs and batteries"),
        ("3119.HK", "亚洲半导体", "Asian semiconductors"),
        ("2806.HK", "中国消费品牌", "China consumer brands"),
    )),
}


_CACHE_TTL = 300
_MAX_FALLBACK_AGE = 86400
_cache: dict[str, tuple[float, dict]] = {}
_locks = {market: Lock() for market in _THEME_FUNDS}


class DailyHistory(NamedTuple):
    bars: dict[str, tuple[float, float | None]]
    name: str | None = None


def _daily_history(symbol: str) -> DailyHistory:
    try:
        chart = daily_chart(symbol, {"range": "3mo"})
        meta = chart["meta"]
        exchange_zone = ZoneInfo(meta["exchangeTimezoneName"])
        values = chart["indicators"]["adjclose"][0]["adjclose"]
        quotes = chart["indicators"].get("quote") or [{}]
        volumes = quotes[0].get("volume") or []
        bars = {
            datetime.fromtimestamp(stamp, exchange_zone).date().isoformat(): (
                float(price), float(volumes[i]) if i < len(volumes) and isinstance(volumes[i], (int, float))
                and isfinite(volumes[i]) and volumes[i] >= 0 else None,
            )
            for i, (stamp, price) in enumerate(zip(chart["timestamp"], values))
            if isinstance(price, (int, float)) and isfinite(price) and price > 0
        }
        name = (meta.get("longName") or meta.get("shortName")) if meta.get("symbol") == symbol else None
        return DailyHistory(bars, name.strip() if isinstance(name, str) and name.strip() else None)
    except (LookupError, ValueError, TypeError, OSError, OverflowError):
        return DailyHistory({})


def _daily_bars(symbol: str) -> dict[str, tuple[float, float | None]]:
    return _daily_history(symbol).bars


@lru_cache(maxsize=384)
def _cached_history(symbol: str, bucket: int) -> DailyHistory:
    return _daily_history(symbol)


def market_history(symbol: str) -> DailyHistory:
    return _cached_history(symbol, int(monotonic() // _CACHE_TTL))


def market_bars(symbol: str) -> dict[str, tuple[float, float | None]]:
    return market_history(symbol).bars


def _return(closes: dict[str, float], dates: list[str], sessions: int) -> float | None:
    if len(dates) <= sessions:
        return None
    start, end = dates[-sessions - 1], dates[-1]
    if start not in closes or end not in closes:
        return None
    return (closes[end] / closes[start] - 1) * 100


def _load(market: str) -> dict:
    from .theme_constituents import _HOLDINGS_LIMIT, holdings_snapshot, stock_display_names, yahoo_symbol

    benchmark, funds = _THEME_FUNDS[market]
    symbols = [benchmark, *(symbol for symbol, _, _ in funds)]
    with ThreadPoolExecutor(max_workers=12) as workers:
        price_jobs = {symbol: workers.submit(_daily_bars, symbol) for symbol in symbols}
        holding_jobs = {symbol: workers.submit(holdings_snapshot, market, symbol) for symbol, _, _ in funds}
        daily = {symbol: job.result() for symbol, job in price_jobs.items()}
        benchmark_bars = daily[benchmark]
        dates = sorted(benchmark_bars)
        if dates and (datetime.now(timezone.utc).date() - datetime.fromisoformat(dates[-1]).date()).days > 7:
            dates = []
        samples, disclosures = {}, {}
        for symbol, _, _ in funds:
            holdings = holding_jobs[symbol].result()
            disclosures[symbol] = holdings
            if holdings["status"] == "ok":
                samples[symbol] = [stock for stock in holdings["items"] if stock["market"] == market][:_HOLDINGS_LIMIT]
        tickers = list(dict.fromkeys(yahoo_symbol(stock) for stocks in samples.values() for stock in stocks))
        histories = dict(zip(tickers, workers.map(market_history, tickers)))
    benchmark_closes = {day: bar[0] for day, bar in benchmark_bars.items()}
    benchmark_return = _return(benchmark_closes, dates, 5)
    rows = []
    for symbol, name_zh, name_en in funds:
        closes = {day: bar[0] for day, bar in daily[symbol].items()}
        change, weekly = _return(closes, dates, 1), _return(closes, dates, 5)
        sample, candidates = [], []
        has_fund_history = len(dates) >= 21 and all(day in daily[symbol] for day in dates[-21:])
        for stock in samples.get(symbol, []):
            bars, security_name = histories[yahoo_symbol(stock)]
            stock_closes = {day: bar[0] for day, bar in bars.items()}
            stock_change = _return(stock_closes, dates, 1)
            candidate = {**stock, **stock_display_names(stock, security_name), "change_pct": stock_change,
                         "five_session_pct": _return(stock_closes, dates, 5),
                         "heat_score": stock_heat(bars, daily[symbol], dates) if has_fund_history else None}
            candidates.append(candidate)
            if stock_change is not None:
                sample.append(candidate)
        candidates.sort(key=lambda stock: (-(stock["heat_score"] if stock["heat_score"] is not None else -1),
                                           -stock["weight_pct"]))
        for rank, stock in enumerate(candidates):
            heat, move = stock["heat_score"], stock["change_pct"]
            role = None
            if heat is not None and move is not None and change is not None:
                if rank < 2 and heat >= 65 and move > max(0, change):
                    role = "leader"
                elif heat < 45 and move < change:
                    role = "laggard"
                elif heat >= 55 and move > change:
                    role = "follower"
                else:
                    role = "watch"
            stock["role"] = role
        leaders = [stock for stock in candidates if stock["role"] == "leader"]
        disclosure = disclosures[symbol]
        rows.append({
            "symbol": symbol, "name_zh": name_zh, "name_en": name_en, "change_pct": change, "five_session_pct": weekly,
            "relative_pct": weekly - benchmark_return if weekly is not None and benchmark_return is not None else None,
            "leaders": leaders,
            "listed_count": disclosure.get("listed_count"),
            "same_market_count": disclosure.get("same_market_count"),
            "holdings_as_of": disclosure.get("holdings_as_of"),
            "full_disclosure": disclosure.get("full_disclosure", False),
            "holdings_source": disclosure.get("source"),
            "holdings_source_url": disclosure.get("source_url"),
            "candidates": candidates,
            **theme_evaluation(daily[symbol], benchmark_bars, dates, sample, len(samples.get(symbol, []))),
        })
    order = {"available": 0, "partial": 1, "unavailable": 2}
    rows.sort(key=lambda row: (order[row["score_status"]], -(row["heat_score"] or 0)))
    return {
        "market": market, "source": "Yahoo Finance", "benchmark": benchmark,
        "as_of": dates[-1] if dates else None, "items": rows,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "cache_used": False, "refresh_failed": False,
    }


def market_theme_performance(market: str, *, refresh: bool = False, cache_only: bool = False) -> dict:
    if cache_only:
        cached = _cache.get(market)
        if cached:
            return {**cached[1], "cache_used": True}
        return {"market": market, "benchmark": _THEME_FUNDS[market][0], "source": "Yahoo Finance",
                "as_of": None, "items": [], "fetched_at": None, "cache_used": False, "refresh_failed": False}
    requested_at = monotonic()
    with _locks[market]:
        cached = _cache.get(market)
        if cached and (cached[0] >= requested_at or (not refresh and requested_at - cached[0] < _CACHE_TTL)):
            return {**cached[1], "cache_used": True}
        result = _load(market)
        if any(row["change_pct"] is not None or row["five_session_pct"] is not None for row in result["items"]):
            _cache[market] = monotonic(), result
            return result
        if cached and requested_at - cached[0] < _MAX_FALLBACK_AGE:
            return {**cached[1], "cache_used": True, "refresh_failed": True}
        return {**result, "refresh_failed": True}
