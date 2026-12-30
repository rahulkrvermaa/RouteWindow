import asyncio
import json
import random
import time
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).parents[1] / ".env", extra="ignore"
    )
    produck_api_key: SecretStr = SecretStr("")
    cors_origins: str = "http://localhost:5173"
    cache_seconds: int = Field(600, ge=0, le=3600)
    tie: float = Field(2, ge=0)
    coverage: float = Field(0.8, gt=0, le=1)
    wind_scale: float = Field(50, gt=0)


settings = Settings()
URL = "https://agentic.tryproduck.com/mcp"
routes = {
    "Places": "open-meteo-geocoding:get:/v1/search",
    "Route": "graphhopper:get:/route",
    "Weather": "open-meteo:get:/v1/forecast",
}
slots = asyncio.Semaphore(3)
cache = {}
locks = [asyncio.Lock() for _ in range(32)]


class Failure(Exception):
    def __init__(self, message, status=502):
        self.message = message
        self.status = status


@asynccontextmanager
async def connect():
    if not settings.produck_api_key.get_secret_value():
        raise Failure(
            "Set PRODUCK_API_KEY on the server or open the recorded journey.", 503
        )
    headers = {"Authorization": "Bearer " + settings.produck_api_key.get_secret_value()}
    async with (
        httpx.AsyncClient(headers=headers, timeout=35) as client,
        streamable_http_client(URL, http_client=client) as (read, write, _),
        ClientSession(read, write) as session,
    ):
        await session.initialize()
        tools = {t.name: t.inputSchema for t in (await session.list_tools()).tools}
        if any(
            tools.get(name, {}).get("properties", {}).get("code", {}).get("type")
            != "string"
            for name in ("search", "execute")
        ):
            raise Failure("Produck tool definitions changed. Check discovery.")
        yield session


def cause(error):
    if isinstance(error, BaseExceptionGroup):
        return cause(error.exceptions[0])
    if isinstance(error, Failure):
        return error
    if isinstance(error, httpx.HTTPStatusError):
        return status_error(error.response.status_code, error.response.headers)
    if isinstance(error, (TimeoutError, httpx.TimeoutException)):
        return Failure("Produck timed out. Try again shortly.", 504)
    return Failure("Could not reach Produck. Check the connection and retry.", 503)


def status_error(status, headers):
    if status in (401, 403):
        return Failure("Check the server Produck key and provider access.", status)
    if status == 429:
        error = Failure("Provider rate limit reached. Wait before retrying.", 429)
        try:
            error.delay = float(headers.get("retry-after", 1))
        except ValueError:
            error.delay = 60
        return error
    if status >= 500:
        return Failure("Provider unavailable. Try again shortly.", 503)
    return Failure("Provider rejected the query. Check the locations and dates.", 422)


async def invoke(session, stage, query):
    rid = routes[stage]
    if query is None:
        code = (
            "async () => {const r=await produck.getRoute("
            + json.dumps(rid)
            + ");return [r.routeId,r.auth_status,r.schema.parameters.map(p=>p.name)]}"
        )
        tool = "search"
    else:
        args = json.dumps({"route_id": rid, "query": query}, allow_nan=False)
        code = (
            "async () => {const r=await produck.call("
            + args
            + ");return {status:r.status,body:r.body,truncated:r.body_truncated,retry:r.headers?.['retry-after']}}"
        )
        tool = "execute"
    response = await session.call_tool(tool, {"code": code})
    if response.isError:
        raise Failure("Produck rejected the tool call. Check access and quota.")
    data = json.loads(response.content[0].text)["result"]
    if query is None:
        if data[0] != rid or data[1] not in ("instant", "public"):
            raise Failure("Provider access changed. Review credentials and costs.")
        return data[2]
    if not isinstance(data, dict) or not isinstance(data.get("status"), int):
        raise Failure("Invalid response from Produck.")
    if data["status"] != 200:
        raise status_error(data["status"], {"retry-after": data.get("retry") or 1})
    if data.get("truncated"):
        raise Failure("Incomplete provider response. Try a shorter route.")
    return data["body"]


class Router:
    def __init__(self):
        self.retrieved = None
        self.trace = []
        self.session = None

    async def call(self, stage, query=None):
        key = (stage, json.dumps(query, sort_keys=True))
        start = time.monotonic()
        record = {
            "service": stage,
            "tool": "search" if query is None else "execute",
            "status": "Failed",
            "retries": 0,
        }
        self.trace.append(record)
        try:
            async with locks[hash(key) % len(locks)]:
                if key in cache and cache[key][0] > time.monotonic():
                    record["status"] = "Cached"
                    self.retrieved = cache[key][2]
                    return cache[key][1]
                async with slots:
                    for attempt in range(2):
                        try:
                            async with asyncio.timeout(40):
                                if self.session is None:
                                    self.session = await self.stack.enter_async_context(
                                        connect()
                                    )
                                value = await invoke(self.session, stage, query)
                            break
                        except Exception as exc:  # noqa: BLE001 - sanitize nested SDK errors
                            error = cause(exc)
                            delay = getattr(error, "delay", 0.5)
                            if (
                                attempt
                                or error.status not in (429, 503, 504)
                                or delay > 4
                            ):
                                raise error from None
                            self.session = None
                            record["retries"] += 1
                            await asyncio.sleep(
                                max(0, delay) + random.uniform(0.1, 0.4)
                            )
                record["status"] = "Live"
                if len(cache) >= 128:
                    cache.pop(next(iter(cache)))
                self.retrieved = datetime.now(UTC)
                cache[key] = (
                    time.monotonic()
                    + (3600 if query is None else settings.cache_seconds),
                    value,
                    self.retrieved,
                )
                return value
        finally:
            record["ms"] = round((time.monotonic() - start) * 1000)

    async def fetch(self, stage, **query):
        params = await self.call(stage)
        if not set(query).issubset(params):
            raise Failure("The provider schema has changed. Refresh discovery.")
        return await self.call(stage, query)
