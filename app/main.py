import asyncio
import os
import time
from collections import deque
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .model import Query, generate

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, max_body_size=80000)
slots = asyncio.Semaphore(3)


class Quota:
    """Single worker. Store only timestamps and peer addresses, at most daily entries."""

    def __init__(self):
        self.events = deque()
        self.daily = int(os.getenv("DAILY_LIMIT", "40"))
        self.hour = int(os.getenv("PER_IP_HOUR", "12"))

    def accept(self, peer):
        now = time.monotonic()
        while self.events and self.events[0][0] <= now - 86400:
            self.events.popleft()
        if len(self.events) >= self.daily:
            return False
        recent = [t for t, ip in self.events if ip == peer and t > now - 3600]
        if len(recent) >= self.hour or sum(t > now - 60 for t in recent) >= 6:
            return False
        self.events.append((now, peer))
        return True


quota = Quota()


def error(code, message):
    return JSONResponse({"detail": message}, status_code=code)


@app.exception_handler(RequestValidationError)
async def bad_request(request, exc):
    return error(422, "Проверьте вопрос и выбранные материалы.")


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method == "POST":
        origin = request.headers.get("origin")
        if origin and urlsplit(origin).netloc != request.headers.get("host"):
            return error(403, "Откройте приложение в текущем окне.")
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return error(415, "Нужен JSON.")
        length = request.headers.get("content-length", "")
        if not length.isdecimal() or len(length) > 6 or int(length) > 80000:
            return error(413, "Слишком большой запрос.")
    res = await call_next(request)
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["Referrer-Policy"] = "no-referrer"
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; font-src 'self' data:; worker-src 'self' blob:; "
        "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'"
    )
    if request.url.path.startswith("/api/"):
        res.headers["Cache-Control"] = "no-store"
    return res


@app.get("/health")
async def health():
    return {"status": "ok", "configured": bool(os.getenv("GEMINI_API_KEY"))}


@app.post("/api/study")
async def study(query: Query, request: Request):
    peer = request.client.host if request.client else "unknown"
    if slots.locked():
        return error(503, "Сервис занят. Повторите запрос чуть позже.")
    if not quota.accept(peer):
        return error(429, "Достигнут лимит запросов. Попробуйте позже.")
    async with slots:
        return await generate(query)


dist = ROOT / "handoff" / ("dist-v2" if os.getenv("OPORA_PREVIEW") == "1" else "dist")
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
