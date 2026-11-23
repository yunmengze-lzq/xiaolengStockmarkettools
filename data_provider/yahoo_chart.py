"""Yahoo Finance daily chart transport shared by stocks and market benchmarks."""
from urllib.parse import quote

import requests


def daily_chart(symbol, params):
    response = requests.get(
        f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}",
        params={**params, "interval": "1d"},
        headers={"User-Agent": "Mozilla/5.0"}, timeout=8,
    )
    response.raise_for_status()
    return response.json()["chart"]["result"][0]
