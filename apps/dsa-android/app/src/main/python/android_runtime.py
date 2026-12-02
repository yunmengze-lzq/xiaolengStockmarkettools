"""Start the bundled application on a private, authenticated loopback socket."""
import errno
import hmac
import logging
import os
import socket
import threading
from http.cookies import SimpleCookie, CookieError
from pathlib import Path


def _seed_news_defaults(root):
    from src.services.intelligence_service import IntelligenceService

    marker = root / "mainstream-news-v2-initialized"
    if marker.exists():
        return
    defaults = (
        ("中国新闻网 · 财经", "https://www.chinanews.com.cn/rss/finance.xml", "cn"),
        ("SEC Press Releases", "https://www.sec.gov/news/pressreleases.rss", "us"),
        ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", "us"),
        ("Reuters · Google News 索引", "https://news.google.com/rss/search?q=site%3Areuters.com%20markets%20when%3A1d&hl=en-US&gl=US&ceid=US%3Aen", "us"),
        ("Bloomberg Markets", "https://feeds.bloomberg.com/markets/news.rss", "us"),
    )
    importer = IntelligenceService()
    for name, url, market in defaults:
        if not importer.repo.get_source_by_name(name):
            importer.repo.create_source({
                "name": name, "url": url, "market": market, "source_type": "rss",
                "scope_type": "market", "enabled": True,
            })
    # Retire the original bundled relay only when the saved row still matches it.
    if (root / "news-defaults-initialized").exists():
        for name, wire in (
            ("财联社电报 · NewsNow", "cls-telegraph"), ("金十数据 · NewsNow", "jin10"),
        ):
            row = importer.repo.get_source_by_name(name)
            if row and row.url == f"https://newsnow.busiyi.world/api/s?id={wire}":
                importer.repo.update_source_enabled(row.id, False)
    marker.touch()


def start(private_directory, static_directory, session_secret, preferred_port=0):
    root = Path(private_directory)
    root.mkdir(parents=True, exist_ok=True)
    os.chdir(root)
    env_file = root / ".env"
    if not env_file.exists():
        env_file.write_text("STOCK_LIST=SPY,QQQ,NVDA,AAPL,600519\nMARKET_NEWS_BRIEFS_ENABLED=true\n", encoding="utf-8")
    os.environ["DSA_ANDROID_RUNTIME"] = "1"
    os.environ["ENV_FILE"] = str(env_file)
    os.environ["DATABASE_PATH"] = str(root / "stock_analysis.db")
    os.environ["LOG_DIR"] = str(root / "logs")
    # Android's OpenSSL distribution does not ship the legacy provider.
    os.environ["CRYPTOGRAPHY_OPENSSL_NO_LEGACY"] = "1"
    os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

    import uvicorn
    from src.config import setup_env
    setup_env()
    from api.app import create_app
    app = create_app(Path(static_directory))
    listener = socket.socket()
    try:
        listener.bind(("127.0.0.1", preferred_port))
    except OSError as exc:
        if exc.errno != errno.EADDRINUSE:
            listener.close()
            raise
        listener.bind(("127.0.0.1", 0))
    port = listener.getsockname()[1]
    host = f"127.0.0.1:{port}".encode()

    async def private_app(scope, receive, send):
        headers = dict(scope.get("headers", []))
        cookie = SimpleCookie()
        try:
            cookie.load(headers.get(b"cookie", b"").decode("latin-1"))
        except CookieError:
            pass
        token = cookie.get("dsa_mobile")
        origin = headers.get(b"origin")
        allowed = (
            headers.get(b"host") == host
            and (not origin or origin == b"http://" + host)
            and token is not None
            and hmac.compare_digest(token.value.encode(), session_secret.encode())
        )
        if scope["type"] == "lifespan" or allowed:
            await app(scope, receive, send)
        elif scope["type"] == "http":
            await send({"type": "http.response.start", "status": 403, "headers": []})
            await send({"type": "http.response.body", "body": b"Forbidden"})
        else:
            await send({"type": "websocket.close", "code": 1008})

    server = uvicorn.Server(uvicorn.Config(private_app, host="127.0.0.1", port=port, http="h11", loop="asyncio", proxy_headers=False, access_log=False))
    def seed_when_ready():
        from time import monotonic, sleep
        deadline = monotonic() + 25
        while not server.started and not server.should_exit and monotonic() < deadline:
            sleep(0.1)
        if server.started:
            try:
                _seed_news_defaults(root)
            except Exception:
                logging.exception("Could not initialize news sources")

    threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True).start()
    if not (root / "mainstream-news-v2-initialized").exists():
        threading.Thread(target=seed_when_ready, name="android-news-defaults", daemon=True).start()
    return port
