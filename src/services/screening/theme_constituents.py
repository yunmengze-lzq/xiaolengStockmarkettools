"""Issuer-disclosed stock holdings for the ETF behind a screening theme."""

import csv
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO, StringIO
from math import isfinite
from threading import Lock
from time import monotonic
from zipfile import BadZipFile, ZipFile

import requests
from bs4 import BeautifulSoup
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from src.data.stock_index_loader import get_index_stock_name
from src.data.stock_mapping import STOCK_ENGLISH_NAME_MAP, STOCK_NAME_MAP

from .theme_performance import _THEME_FUNDS, _return, market_bars
from .theme_scoring import stock_heat

logger = logging.getLogger(__name__)

_BLACKROCK_FUND = "https://www.blackrock.com/hk/en/products/315923/fund"
_GLOBAL_X_FUNDS = {
    "2820.HK": "china-biotech-etf",
    "3110.HK": "hang-seng-high-dividend-yield-etf",
    "2845.HK": "china-electric-vehicle-etf",
    "3119.HK": "asia-semiconductor-etf",
    "2806.HK": "china-consumer-brand-etf",
}
_HOLDINGS_LIMIT = 10
_EXCHANGE_MARKETS = {"HK": "hk", "C1": "cn", "C2": "cn", "US": "us", "JP": "jp", "TT": "tw", "KS": "kr"}
_ASIAN_SUFFIXES = {"TT": "TW", "KS": "KS"}
_MAX_DOWNLOAD = 2 * 1024 * 1024
_CACHE_TTL = 300
_MAX_FALLBACK_AGE = 86400
_locks = {symbol: Lock() for _, funds in _THEME_FUNDS.values() for symbol, _, _ in funds}
_cache: dict[str, tuple[float, dict]] = {}


def _read(url: str) -> bytes:
    with requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=(4, 9),
                      allow_redirects=False, stream=True) as response:
        response.raise_for_status()
        if response.status_code != 200:
            raise ValueError("Unexpected issuer response")
        payload = bytearray()
        for chunk in response.iter_content(chunk_size=65536):
            payload.extend(chunk)
            if len(payload) > _MAX_DOWNLOAD:
                raise ValueError("Holdings file exceeds the download limit")
        return bytes(payload)


def _date(value: str) -> str:
    raw = value.strip().removeprefix("As of ")
    for pattern in ("%d-%b-%Y", "%d %b %Y", "%d %b. %Y"):
        try:
            return datetime.strptime(raw, pattern).date().isoformat()
        except ValueError:
            continue
    raise ValueError("Holdings date missing or unrecognized")


def _symbol(ticker: str, exchange: str) -> str | None:
    if exchange == "HK" and re.fullmatch(r"\d{1,5}", ticker):
        return f"{int(ticker):05d}.HK"
    if exchange in {"C1", "C2"} and re.fullmatch(r"\d{6}", ticker):
        return ticker + (".SH" if exchange == "C1" else ".SZ")
    if exchange == "US" and re.fullmatch(r"[A-Z]{1,6}(?:[.-][A-Z])?", ticker):
        return ticker.replace("-", ".")
    if exchange == "JP" and re.fullmatch(r"[0-9][0-9A-Z]{3}", ticker):
        return f"{ticker}.T"
    if exchange in _ASIAN_SUFFIXES and re.fullmatch(r"\d{4,6}", ticker):
        return f"{ticker}.{_ASIAN_SUFFIXES[exchange]}"
    return None


def _stock(ticker: str, exchange: str, name: str, weight) -> dict | None:
    symbol = _symbol(ticker, exchange)
    if not symbol or not name:
        return None
    try:
        value = float(str(weight).replace(",", ""))
    except ValueError:
        return None
    if isfinite(value) and 0 < value <= 100:
        return {"symbol": symbol, "name": name, "weight_pct": value,
                "market": _EXCHANGE_MARKETS[exchange]}
    return None


def _state_street(payload: bytes) -> tuple[str, list]:
    with ZipFile(BytesIO(payload)) as archive:
        if sum(item.file_size for item in archive.infolist()) > 10 * _MAX_DOWNLOAD:
            raise ValueError("Holdings workbook exceeds the expanded size limit")
    workbook = load_workbook(BytesIO(payload), read_only=True, data_only=True, keep_links=False)
    try:
        rows = workbook.active.values
        as_of = ""
        for row in rows:
            if row[0] == "Holdings:":
                as_of = _date(str(row[1]))
            if "Ticker" in row and "Name" in row and "Weight" in row:
                ticker, name, weight = (row.index(field) for field in ("Ticker", "Name", "Weight"))
                return as_of, [_stock(str(entry[ticker] or ""), "US", str(entry[name] or ""), entry[weight])
                               for entry in rows]
        raise ValueError("Holdings workbook columns missing")
    finally:
        workbook.close()


def _blackrock(payload: bytes) -> tuple[str, list]:
    rows = csv.reader(StringIO(payload.decode("utf-8-sig")))
    as_of = ""
    for row in rows:
        if row and row[0] == "Fund Holdings as of":
            as_of = _date(row[1])
        if row and row[0] == "Ticker":
            stocks = []
            for values in rows:
                item = dict(zip(row, values))
                exchange = {
                    "Hong Kong Stock Exchange": "HK", "Shanghai Stock Exchange": "C1",
                    "Shenzhen Stock Exchange": "C2", "NASDAQ": "US", "New York Stock Exchange Inc.": "US",
                }.get(item.get("Exchange"))
                if item.get("Asset Class") == "Equity" and exchange:
                    stocks.append(_stock(item["Ticker"], exchange, item["Name"], item["Weight (%)"]))
            return as_of, stocks
    raise ValueError("Holdings CSV columns missing")


def _global_x(payload: bytes) -> tuple[str, list, bool]:
    page = BeautifulSoup(payload.decode("utf-8"), "html.parser")
    full_table = page.select_one("table#holdingsList, table:has(tbody[data-zrchecklist='holdings-daily-rowscount'])")
    table = full_table if full_table is not None else page.select_one("table#top-ten")
    dates = page.select('[data-zrcheck="holdings-daily-asofdate"]')
    if table is None or not dates:
        raise ValueError("Holdings table or disclosure date missing")
    stocks = []
    for row in table.select("tr"):
        fields = [cell.get_text(" ", strip=True) for cell in row.find_all("td")]
        if len(fields) == 7 and len(code := fields[1].split()) == 2:
            exchange = {"Shanghai": "C1", "Shenzhen": "C2"}.get(fields[2], code[1]) if code[1] == "CH" else code[1]
            stocks.append(_stock(code[0], exchange, fields[0], fields[-1]))
    return _date(dates[-1].get_text(strip=True)), stocks, full_table is not None


def _issuer(market: str, symbol: str):
    if market == "us":
        return ("State Street",
                f"https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-{symbol.lower()}.xlsx",
                _state_street)
    if symbol == "3067.HK":
        return ("BlackRock",
                f"{_BLACKROCK_FUND}/1478358625333.ajax?fileType=csv&fileName=3067_holdings&dataType=fund",
                _blackrock)
    return "Global X", f"https://www.globalxetfs.com.hk/funds/{_GLOBAL_X_FUNDS[symbol]}/", _global_x


def yahoo_symbol(stock: dict) -> str:
    symbol = stock["symbol"]
    if stock["market"] == "hk":
        return f"{int(symbol.split('.')[0]):04d}.HK"
    if stock["market"] == "us":
        return symbol.replace(".", "-")
    return symbol.replace(".SH", ".SS")


def stock_display_names(stock: dict, security_name: str | None = None) -> dict:
    symbol = stock["symbol"]
    if stock["market"] == "us":
        aliases = STOCK_ENGLISH_NAME_MAP.get(symbol, ())
        return {"name": security_name or (aliases[0] if aliases else stock["name"]),
                "name_zh": STOCK_NAME_MAP.get(symbol)}
    return {"name": stock["name"], "name_zh": get_index_stock_name(symbol)}


def _quote(stock: dict, market: str, fund: dict) -> dict:
    bars = market_bars(yahoo_symbol(stock))
    closes = {day: bar[0] for day, bar in bars.items()}
    dates = sorted(closes)
    as_of = dates[-1] if dates else None
    if as_of and (datetime.now(timezone.utc).date() - datetime.fromisoformat(as_of).date()).days > 7:
        dates = []
    fund_dates = sorted(fund)
    score = None
    if dates and fund_dates and stock["market"] == market and dates[-1] == fund_dates[-1]:
        score = stock_heat(bars, fund, fund_dates)
    return {**stock, **stock_display_names(stock), "as_of": as_of,
            "change_pct": _return(closes, dates, 1), "five_session_pct": _return(closes, dates, 5),
            "heat_score": score}


def holdings_snapshot(market: str, symbol: str, *, refresh: bool = False) -> dict:
    source, url, parse = _issuer(market, symbol)
    requested_at = monotonic()
    with _locks[symbol]:
        now = monotonic()
        cached = _cache.get(symbol)
        if cached and (cached[0] >= requested_at or (not refresh and now - cached[0] < _CACHE_TTL)):
            return {**cached[1], "cache_used": True}
        result = {"symbol": symbol, "source": source, "source_url": url, "holdings_as_of": None,
                  "items": [], "same_market_count": 0, "listed_count": 0, "full_disclosure": False,
                  "cache_used": False, "status": "ok"}
        try:
            as_of, rows, *coverage = parse(_read(url))
            stocks = {}
            for row in filter(None, rows):
                ticker = row["symbol"]
                if ticker in stocks:
                    stocks[ticker]["weight_pct"] += row["weight_pct"]
                else:
                    stocks[ticker] = row
            if not as_of or not stocks:
                raise ValueError("Holdings data incomplete")
        except (OSError, ValueError, TypeError, KeyError, IndexError, BadZipFile, InvalidFileException) as exc:
            logger.info("Theme holdings unavailable for %s: %s", symbol, type(exc).__name__)
            if cached and now - cached[0] < _MAX_FALLBACK_AGE:
                return {**cached[1], "cache_used": True, "status": "stale"}
            return {**result, "status": "unavailable"}
        candidates = sorted(stocks.values(), key=lambda item: (item["market"] != market, -item["weight_pct"]))
        result.update(holdings_as_of=as_of, items=candidates, listed_count=len(stocks),
                      full_disclosure=coverage[0] if coverage else True,
                      same_market_count=sum(row["market"] == market for row in stocks.values()))
        _cache[symbol] = monotonic(), result
        return result


def theme_constituents(
    market: str, symbol: str, *, refresh: bool = False, all_holdings: bool = False, cache_only: bool = False,
) -> dict:
    if not any(fund[0] == symbol for fund in _THEME_FUNDS[market][1]):
        raise KeyError(symbol)
    if cache_only:
        cached = _cache.get(symbol)
        if cached is None:
            return {"symbol": symbol, "status": "unavailable", "items": []}
        snapshot = {**cached[1], "cache_used": True}
    else:
        snapshot = holdings_snapshot(market, symbol, refresh=refresh)
    if not snapshot["items"]:
        return snapshot
    if all_holdings or cache_only:
        return {**snapshot, "items": [
            {**stock, **stock_display_names(stock), "as_of": None,
             "change_pct": None, "five_session_pct": None, "heat_score": None}
            for stock in snapshot["items"]
        ]}
    fund = market_bars(symbol)
    with ThreadPoolExecutor(max_workers=6) as pool:
        items = list(pool.map(lambda stock: _quote(stock, market, fund), snapshot["items"][:_HOLDINGS_LIMIT]))
    return {**snapshot, "items": items}
