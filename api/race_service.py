"""Regional entry point for Prompt Circuit's shared PostgreSQL rooms."""

import asyncio
import hmac
import os
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request, Response

from . import races, store
from .race_updates import RaceUpdates


@asynccontextmanager
async def lifespan(app):
    if not store.DATABASE_URL or not os.getenv("PROOFLOOP_PROXY_TOKEN"):
        raise RuntimeError("The race service requires PostgreSQL and a proxy credential.")
    await asyncio.to_thread(store.startup)
    await asyncio.to_thread(store.open_pool)
    app.state.race_updates = RaceUpdates()
    relay = asyncio.create_task(app.state.race_updates.relay(store.DATABASE_URL))
    try:
        yield
    finally:
        relay.cancel()
        with suppress(asyncio.CancelledError):
            await relay
        await asyncio.to_thread(store.close_pool)


app = FastAPI(title="ProofLoop Prompt Circuit", lifespan=lifespan)
app.include_router(races.router)


@app.middleware("http")
async def verify_proxy(request: Request, call_next):
    if not hmac.compare_digest(os.environ["PROOFLOOP_PROXY_TOKEN"], request.headers.get("X-ProofLoop-Proxy", "")):
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["X-ProofLoop-API"] = "1"
    return response


@app.get("/health")
async def health():
    return {"status": "ok", "release": os.getenv("PROOFLOOP_RELEASE"), "database": "postgres",
            "service": "races", "region": os.getenv("PROOFLOOP_RUNTIME_REGION")}
