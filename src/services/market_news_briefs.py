"""Deterministic market-news inbox. The calendar and the storefront share Shanghai time."""
import asyncio
from datetime import datetime, time, timedelta, timezone
from hashlib import sha256
import json
import logging
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from src.services.intelligence_service import IntelligenceService
from src.storage import get_db, IntelligenceItem, IntelligenceSource, MarketNewsBrief

log = logging.getLogger(__name__)
SHANGHAI = ZoneInfo("Asia/Shanghai")
MAJOR = re.compile(r"monetary policy action|fomc statement|federal reserve issues fomc statement|trading suspension|emergency (?:action|order)|熔断|紧急降息|暂停交易", re.I)
KEYWORDS = re.compile(r"earnings|inflation|payroll|rates?|tariff|sanction|财报|业绩|监管|利率|非农|通胀|关税|央行|证监会", re.I)


def _authority(url):
    host = (urlsplit(url).hostname or "").lower()
    return next((domain for domain in ("sec.gov", "federalreserve.gov", "csrc.gov.cn", "pbc.gov.cn")
                 if host == domain or host.endswith("." + domain)), None)


def generate_briefs(now=None):
    now = now or datetime.now(timezone.utc)
    local = now.astimezone(SHANGHAI)
    utc = now.astimezone(timezone.utc).replace(tzinfo=None)
    collected = now.astimezone().replace(tzinfo=None)
    with get_db().get_session() as db:
        recent = db.execute(select(IntelligenceItem, IntelligenceSource.url)
            .join(IntelligenceSource, IntelligenceSource.id == IntelligenceItem.source_id)
            .where(IntelligenceSource.enabled.is_(True),
                   ((IntelligenceItem.published_at >= utc - timedelta(days=1)) |
                    (IntelligenceItem.published_at.is_(None) & (IntelligenceItem.fetched_at >= collected - timedelta(days=1)))))
            .order_by(func.coalesce(IntelligenceItem.published_at, IntelligenceItem.fetched_at).desc())).all()
        entries, alerts, seen = [], [], set()
        for row, feed_url in recent:
            if row.url in seen or not row.url.startswith(("https://", "http://")):
                continue
            seen.add(row.url)
            official = bool(_authority(row.url) and _authority(row.url) == _authority(feed_url))
            item = {"id": row.id, "title": row.title, "source": row.source_name, "url": row.url,
                    "published": row.published_at.isoformat() + "Z" if row.published_at else None,
                    "official": official, "summary": re.sub(r"<[^>]+>", "", row.summary or "").strip()[:200]}
            entries.append(item)
            if official and row.published_at and utc - timedelta(hours=2) <= row.published_at <= utc and MAJOR.search(row.title):
                alerts.append(("event-" + sha256(row.url.encode()).hexdigest(), "event", [item]))
        if entries and local.time() >= time(8, 30):
            entries.sort(key=lambda i: (bool(MAJOR.search(i["title"])), i["official"], bool(KEYWORDS.search(i["title"]))), reverse=True)
            # Keep the daily reading list balanced when one publisher sends a burst.
            chosen, counts = [], {}
            for item in entries:
                source = item["source"]
                if counts.get(source, 0) >= 3:
                    continue
                chosen.append(item)
                counts[source] = counts.get(source, 0) + 1
                if len(chosen) == 10:
                    break
            alerts.append(("daily-" + local.date().isoformat(), "daily", chosen))
        for key, kind, items in alerts:
            if db.get(MarketNewsBrief, key):
                continue
            try:
                with db.begin_nested():
                    db.add(MarketNewsBrief(key=key, kind=kind, created_at=utc, entries=json.dumps(items, ensure_ascii=False)))
                    db.flush()
            except IntegrityError:
                continue
        db.commit()


def recent_briefs():
    with get_db().get_session() as db:
        rows = db.scalars(select(MarketNewsBrief).order_by(MarketNewsBrief.created_at.desc()).limit(30)).all()
        return [{"key": r.key, "kind": r.kind, "createdAt": r.created_at.isoformat()+"Z",
                 "entries": json.loads(r.entries)} for r in rows]


async def poll_briefs(initial_delay: float = 0):
    if initial_delay:
        await asyncio.sleep(initial_delay)
    while True:
        try:
            await asyncio.to_thread(IntelligenceService().fetch_enabled_sources)
            await asyncio.to_thread(generate_briefs)
        except Exception:
            log.exception("Market news refresh failed")
        await asyncio.sleep(300)
