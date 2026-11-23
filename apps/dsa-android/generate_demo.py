"""Generate deterministic, synthetic OHLCV fixtures for Android's offline demo."""
import json
import random
from datetime import date, timedelta
from pathlib import Path

DESTINATION = Path(__file__).resolve().parent / "build/demo/demo"


def history(seed, initial, volume=True):
    rng = random.Random(seed)
    day = date(2021, 1, 4)
    close = initial
    rows = []
    while len(rows) < 1450:
        if day.weekday() < 5:
            opening = close * rng.uniform(0.992, 1.008)
            close = opening * rng.uniform(0.973, 1.029)
            rows.append({
                "date": day.isoformat(),
                "open": round(opening, 4),
                "close": round(close, 4),
                "high": round(max(opening, close) * rng.uniform(1, 1.009), 4),
                "low": round(min(opening, close) * rng.uniform(0.991, 1), 4),
                "volume": rng.randint(500_000, 5_000_000) if volume else None,
            })
        day += timedelta(days=1)
    return rows


def write(name, data):
    (DESTINATION / f"{name}.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )


def main():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for seed, (symbol, initial) in enumerate([("SPY", 380), ("AAPL", 135), ("600519", 1900)], 1):
        rows = history(seed, initial)
        write(f"{symbol}-history", {"stock_code": symbol, "stock_name": symbol,
                                    "period": "daily", "data": rows})
        close, previous = rows[-1]["close"], rows[-2]["close"]
        write(f"{symbol}-quote", {"stock_code": symbol, "stock_name": symbol,
                                  "current_price": close, "change": close - previous,
                                  "change_percent": (close / previous - 1) * 100,
                                  "update_time": rows[-1]["date"]})
    write("auth", {"authEnabled": False, "loggedIn": False, "setupState": "no_password"})
    assets = []
    for seed, (key, symbol, initial) in enumerate([
        ("sse", "000001.SS", 3450), ("hsi", "^HSI", 27000), ("nasdaq", "^IXIC", 13000),
        ("sp500", "^GSPC", 3800), ("gold", "GC=F", 1900), ("us10y", "^TNX", 1.0),
    ], 5):
        assets.append({"id": key, "symbol": symbol, "source": "模拟样例", "status": "ok",
                       "points": history(seed, initial, volume=key != "us10y")})
    write("macro", {"assets": assets})


if __name__ == "__main__":
    main()
