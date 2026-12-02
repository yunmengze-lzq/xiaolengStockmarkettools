"""Daily, benchmark-relative hotspot scores for HK and US screening."""
from statistics import mean, pstdev


def _bounded(value: float) -> float:
    return round(max(0.0, min(100.0, value)), 1)


def _moves(asset: dict, benchmark: dict, dates: list[str]) -> list[tuple[str, float, float]]:
    return [
        (day, 100 * (asset[day][0] / asset[previous][0] - 1),
         100 * (benchmark[day][0] / benchmark[previous][0] - 1))
        for previous, day in zip(dates, dates[1:]) if previous in asset and day in asset
    ]


def score_activity(asset: dict, benchmark: dict, dates: list[str]) -> dict | None:
    """Score trend, frequency of outperformance, and directional volume."""
    moves = _moves(asset, benchmark, dates[-21:])
    if len(moves) < 20:
        return None
    excess = [daily - market for _, daily, market in moves]
    noise = max(pstdev(excess[:-1]), 0.25)
    trend = _bounded(50 + (0.65 * mean(excess[-5:]) + 0.35 * mean(excess)) / noise * 35)
    persistence = 10 * sum(move > 1e-8 for move in excess[-10:])
    volumes = [asset[day][1] for day in dates[-21:-1]]
    latest_volume = asset[dates[-1]][1]
    valid_volumes = [volume for volume in volumes if volume is not None and volume > 0]
    volume_ratio = latest_volume / mean(valid_volumes) if latest_volume and len(valid_volumes) >= 15 else None
    direction = 1 if excess[-1] > 1e-8 else -1 if excess[-1] < -1e-8 else 0
    activity = _bounded(50 + direction * max(0, volume_ratio - 1) * 35) if volume_ratio is not None else None
    return {"trend_score": trend, "persistence_score": persistence, "activity_score": activity,
            "volume_ratio": round(volume_ratio, 2) if volume_ratio is not None else None}


def theme_evaluation(asset: dict, benchmark: dict, dates: list[str], sample: list[dict], sample_size: int) -> dict:
    moves = _moves(asset, benchmark, dates[-6:])
    breadth = None
    if len(sample) >= 3 and len(sample) * 5 >= sample_size * 3:
        up = sum(row["change_pct"] > 1e-8 for row in sample)
        flat = sum(abs(row["change_pct"]) <= 1e-8 for row in sample)
        breadth = _bounded(100 * (up + 0.5 * flat) / len(sample))
    factors = score_activity(asset, benchmark, dates)
    score, stage = None, None
    if factors and factors["activity_score"] is not None:
        trend, persistence, activity = (factors[field] for field in ("trend_score", "persistence_score", "activity_score"))
        # A provisional score stays comparable to itself when breadth is absent,
        # and is placed after fully covered themes in the list.
        total = 0.35 * trend + 0.25 * persistence + 0.20 * activity
        score = _bounded(total / 0.8 if breadth is None else total + 0.20 * breadth)
        if trend < 45 and persistence <= 40:
            stage = "cooling"
        elif score >= 75 and persistence >= 60 and breadth is not None and breadth >= 60:
            stage = "leading"
        elif breadth is not None and breadth >= 60 and persistence >= 60:
            stage = "broadening"
        elif breadth is not None and (trend - breadth) >= 20:
            stage = "diverging"
        else:
            stage = "watch"
    timeline = []
    if score is not None and moves:
        timeline.append({"date": moves[-1][0], "event": "current", "heat_score": score, "stage": stage,
                         "up_count": sum(row["change_pct"] > 1e-8 for row in sample),
                         "priced_count": len(sample)})
    for day, daily, market in reversed(moves):
        if len(timeline) >= 3:
            break
        if abs(daily - market) >= 1 and (not timeline or day != timeline[0]["date"]):
            timeline.append({"date": day, "event": "outperformed" if daily > market else "underperformed",
                             "relative_pct": round(daily - market, 2)})
    return {"heat_score": score, **(factors or {"trend_score": None, "persistence_score": None,
            "activity_score": None, "volume_ratio": None}), "breadth_score": breadth,
            "sample_count": len(sample), "sample_size": sample_size, "stage": stage,
            "score_status": "unavailable" if score is None else "partial" if breadth is None else "available",
            "timeline": [{"date": day, "change_pct": round(change, 2), "relative_pct": round(change - market, 2)}
                         for day, change, market in reversed(moves)], "activity_timeline": timeline}


def stock_heat(asset: dict, benchmark: dict, dates: list[str]) -> float | None:
    factors = score_activity(asset, benchmark, dates)
    if factors is None or factors["activity_score"] is None:
        return None
    return _bounded(0.50 * factors["trend_score"] + 0.30 * factors["persistence_score"] + 0.20 * factors["activity_score"])
