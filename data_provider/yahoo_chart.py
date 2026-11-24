"""Yahoo Finance chart transport shared by stocks and market benchmarks."""
from urllib.parse import quote

import requests


def daily_chart(symbol, params):
    error = None
    for host in ('query1', 'query2'):
        try:
            response = requests.get(
                f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}",
                params={**params, "interval": "1d"},
                headers={"User-Agent": "Mozilla/5.0"}, timeout=(3, 5),
            )
            response.raise_for_status()
            result = response.json()["chart"]["result"]
            if result:
                return result[0]
            raise ValueError('Yahoo chart returned no result')
        except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
            error = exc
            if getattr(getattr(exc, 'response', None), 'status_code', None) == 404:
                break  # Unknown symbol; changing hosts won't add coverage.
    raise error
