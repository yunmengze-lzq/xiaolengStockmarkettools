"""Start the bundled application on a private, authenticated loopback socket."""
import errno
import hmac
import logging
import os
import socket
import threading
from http.cookies import SimpleCookie, CookieError
from pathlib import Path


def start(private_directory, static_directory, session_secret, preferred_port=0):
    root = Path(private_directory)
    root.mkdir(parents=True, exist_ok=True)
    os.chdir(root)
    env_file = root / ".env"
    if not env_file.exists():
        env_file.write_text("STOCK_LIST=SPY,AAPL,600519\nMARKET_NEWS_BRIEFS_ENABLED=true\n", encoding="utf-8")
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
    from src.services.intelligence_service import IntelligenceService

    defaults_marker = root / "news-defaults-initialized"
    if not defaults_marker.exists():
        importer = IntelligenceService()
        feeds = [
            ("SEC Press Releases", "https://www.sec.gov/news/pressreleases.rss", "us", "rss"),
            ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", "us", "rss"),
            ("Reuters · Google News 索引", "https://news.google.com/rss/search?q=site%3Areuters.com%20markets%20when%3A1d&hl=en-US&gl=US&ceid=US%3Aen", "us", "rss"),
            ("Bloomberg Markets", "https://feeds.bloomberg.com/markets/news.rss", "us", "rss"),
            ("财联社电报 · NewsNow", "https://newsnow.busiyi.world/api/s?id=cls-telegraph", "cn", "newsnow"),
            ("金十数据 · NewsNow", "https://newsnow.busiyi.world/api/s?id=jin10", "cn", "newsnow"),
        ]
        seeded = True
        for name, url, market, source_type in feeds:
            if not importer.repo.get_source_by_name(name):
                # The built-in constants are public HTTPS feeds. Fetch-time validation still runs.
                try:
                    importer.repo.create_source({
                        "name": name, "url": url, "market": market, "source_type": source_type,
                        "scope_type": "market", "enabled": True,
                    })
                except Exception:
                    seeded = False
                    logging.exception("Could not seed built-in feed %s", name)
        if seeded:
            defaults_marker.touch()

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
    threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True).start()
    return port
