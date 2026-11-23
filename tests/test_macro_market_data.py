from unittest.mock import Mock, patch

import pandas as pd
import requests

from data_provider.tencent_fetcher import TencentFetcher
from data_provider.yfinance_fetcher import YfinanceFetcher
from src.services import macro_market_service as macro


def test_benchmark_failure_retains_last_observation(monkeypatch):
    previous = {"id": "nasdaq", "source": "Yahoo Finance", "points": [{"date": "2026-11-20", "close": 10}]}
    monkeypatch.setattr(macro, "_cache", {"nasdaq": previous})
    monkeypatch.setattr(macro, "_daily", Mock(side_effect=requests.Timeout))
    assert macro._load_asset(("nasdaq", "^IXIC", None)) == {**previous, "status": "cached"}
    missing = macro._load_asset(("gold", "GC=F", None))
    assert missing["status"] == "unavailable" and missing["points"] == []


def test_tencent_batch_index_quote_keeps_amount_in_yuan():
    fields = ["0"] * 38
    fields[1:7] = ["上证指数", "000001", "3500", "3490", "3495", "100"]
    fields[31:38] = ["10", "0.29", "3510", "3480", "", "100", "500"]
    response = Mock(content=('v_sh000001="' + "~".join(fields) + '";').encode("gbk"))
    with patch("data_provider.tencent_fetcher.requests.get", return_value=response):
        row = TencentFetcher().get_main_indices()[0]
    assert (row["code"], row["current"], row["amount"]) == ("sh000001", 3500, 5000000)


def test_yahoo_empty_sdk_history_keeps_adjusted_price_contract():
    payload = {"meta": {"exchangeTimezoneName": "America/New_York"}, "timestamp": [1795185000],
               "indicators": {"quote": [{"open": [100], "high": [105], "low": [98], "close": [104], "volume": [1000]}],
                              "adjclose": [{"adjclose": [52]}]}}
    with patch("yfinance.download", return_value=pd.DataFrame()), patch(
        "data_provider.yfinance_fetcher.daily_chart", return_value=payload
    ):
        frame = YfinanceFetcher()._fetch_raw_data("SPY", "2026-11-19", "2026-11-23")
    assert frame.iloc[0][["Open", "High", "Low", "Close", "Volume"]].tolist() == [50, 52.5, 49, 52, 1000]
