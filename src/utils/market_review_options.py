"""Bounded evidence choices for an on-demand market review."""
from typing import Literal
import logging

ReviewApproach = Literal["balanced", "trend", "risk", "events"]
ReviewIndicator = Literal["breadth", "sectors", "news", "gold", "us10y"]

APPROACH_GUIDANCE = {
    "balanced": "Summarize the index picture, confirmed drivers, and the next observations.",
    "trend": "Compare index directions and relative performance. Contrast confirmation with divergence; use 20-session evidence where supplied.",
    "risk": "Identify risk signals and what would invalidate the assessment. Compare equity behavior with gold and Treasury yields only when available.",
    "events": "Build a timeline of verified catalysts. Separate facts, timing and plausible explanations; do not infer causation from coincidence.",
}


logger = logging.getLogger(__name__)


def review_cross_asset_lines(indicators: list[ReviewIndicator], language: str = "en") -> list[str]:
    """Summarize daily closes without computing returns on a yield series."""
    selected = set(indicators) & {"gold", "us10y"}
    if not selected:
        return []
    from src.services.macro_market_service import macro_snapshot

    try:
        assets = {row["id"]: row for row in macro_snapshot()["assets"]}
    except Exception:
        logger.warning("Cross-asset evidence unavailable", exc_info=True)
        assets = {}
    chinese = language == "zh"
    sessions_label = "个交易日" if chinese else " sessions"
    lines = []
    for key, name in (("gold", "黄金期货" if chinese else "Gold futures"), ("us10y", "美国十年期国债收益率" if chinese else "US 10Y Treasury yield")):
        if key not in selected:
            continue
        asset = assets.get(key) or {}
        points = asset.get("points") or []
        if not points:
            lines.append(f"- {name}: " + ("暂无数据" if chinese else "N/A"))
            continue
        latest = points[-1]
        close = latest["close"]
        is_yield = key == "us10y"
        unit = "%" if is_yield else "USD/oz"
        changes = []
        for sessions in (1, 20):
            if len(points) <= sessions:
                continue
            baseline = points[-1 - sessions]["close"]
            if is_yield:
                changes.append(f"{sessions}{sessions_label} {(close - baseline) * 100:+.2f} bp")
            elif baseline:
                changes.append(f"{sessions}{sessions_label} {(close / baseline - 1) * 100:+.2f}%")
        detail = "; ".join([str(latest["date"]), asset.get("source") or "N/A", *changes])
        cached = (" [缓存]" if chinese else " [cached]") if asset.get("status") == "cached" else ""
        lines.append(f"- {name}: {close:.2f} {unit} ({detail}){cached}")
    return lines
