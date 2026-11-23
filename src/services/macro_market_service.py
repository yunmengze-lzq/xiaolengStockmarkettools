"""Daily cross-asset closes, with exchange-local dates and per-series availability."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from math import isfinite
from threading import Lock
from time import monotonic
from zoneinfo import ZoneInfo

import requests

from data_provider.yahoo_chart import daily_chart

# Yahoo symbol and optional mainland/Hong Kong Tencent symbol.
ASSETS = (("sse", "000001.SS", "sh000001"), ("hsi", "^HSI", "hkHSI"),
          ("nasdaq", "^IXIC", None), ("sp500", "^GSPC", None),
          ("gold", "GC=F", None), ("us10y", "^TNX", None))
_lock = Lock()
_cache = {}
_expires = 0.0


def _daily(symbol, tencent):
    if tencent:
        try:
            response = requests.get("https://web.ifzq.gtimg.cn/appstock/app/fqkline/get",
                                    params={"param": f"{tencent},day,,,1600,qfq"}, timeout=5)
            response.raise_for_status()
            rows = response.json()["data"][tencent]["day"]
            points = [{"date": row[0], "open": float(row[1]), "close": float(row[2]),
                       "high": float(row[3]), "low": float(row[4]), "volume": float(row[5])}
                      for row in rows if len(row) >= 6 and all(isfinite(float(v)) for v in row[1:6])]
            if len(points) >= 2:
                return "Tencent Finance", points
        except (requests.RequestException, KeyError, ValueError, TypeError, IndexError):
            pass
    result = daily_chart(symbol, {"range": "5y"})
    zone = ZoneInfo(result["meta"]["exchangeTimezoneName"])
    points = {}
    quotes = result["indicators"]["quote"][0]
    for i, stamp in enumerate(result["timestamp"]):
        values = {key: quotes[key][i] for key in ("open", "high", "low", "close")}
        if not all(isinstance(v, (float, int)) and isfinite(v) for v in values.values()):
            continue
        day = datetime.fromtimestamp(stamp, zone).date().isoformat()
        volumes = quotes.get("volume") or []
        points[day] = {"date": day, **values, "volume": volumes[i] if i < len(volumes) and symbol != "^TNX" else None}
    if len(points) < 2:
        raise ValueError("Insufficient history")
    return "Yahoo Finance", [points[day] for day in sorted(points)]


def _load_asset(asset):
    key, symbol, tencent = asset
    try:
        source, points = _daily(symbol, tencent)
        return {"id": key, "symbol": symbol, "source": source, "points": points, "status": "ok"}
    except (requests.RequestException, LookupError, ValueError, TypeError, OSError):
        previous = _cache.get(key)
        if previous and previous["points"]:
            return {**previous, "status": "cached"}
        return {"id": key, "symbol": symbol, "source": None, "points": [], "status": "unavailable"}


def macro_snapshot():
    global _expires
    with _lock:
        if monotonic() >= _expires:
            with ThreadPoolExecutor(max_workers=len(ASSETS)) as pool:
                rows = list(pool.map(_load_asset, ASSETS))
            _cache.update({row["id"]: row for row in rows})
            _expires = monotonic() + (300 if all(row["status"] == "ok" for row in rows) else 30)
        return {"assets": list(_cache.values())}
