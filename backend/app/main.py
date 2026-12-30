import json
from contextlib import AsyncExitStack
from datetime import UTC, datetime, timedelta
from pathlib import Path
from time import monotonic
from uuid import uuid4

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from .engine import Journey, Place, compare, fields, normalize, sample
from .engine import Path as Route
from .produck_client import Failure, Router, cache, cause, routes, settings

app = FastAPI(title="RouteWindow")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc):
    message = exc.errors()[0]
    detail = (
        message["msg"].removeprefix("Value error, ")
        if message["type"] == "value_error"
        else "Check the places and departure times."
    )
    return JSONResponse({"detail": detail, "trace": []}, 422)


@app.get("/api/health")
@app.get("/api/integrations/status")
def health():
    return {
        "configured": bool(settings.produck_api_key.get_secret_value()),
        "services": routes,
        "metadata": [
            stage
            for (stage, key), (expiry, _, _) in cache.items()
            if key == "null" and expiry > monotonic()
        ],
    }


async def run(operation):
    router = Router()
    try:
        async with AsyncExitStack() as stack:
            router.stack = stack
            result = await operation(router)
        return {**result, "trace": router.trace}
    except Exception as exc:  # noqa: BLE001 - keep provider payloads private
        error = cause(exc)
        if isinstance(
            error.__context__,
            (ValidationError, KeyError, IndexError, ValueError, TypeError),
        ) or isinstance(
            exc, (ValidationError, KeyError, IndexError, ValueError, TypeError)
        ):
            error = Failure("Incomplete provider data. Try different locations.")
        return JSONResponse(
            {"detail": error.message, "trace": router.trace}, error.status
        )


@app.get("/api/geocode")
async def geocode(query: str = Query(min_length=2, max_length=90)):
    async def resolve(router):
        result = await router.fetch(
            "Places", name=query.strip(), count=8, language="en"
        )
        return {"places": [Place.model_validate(p) for p in result.get("results", [])]}

    return await run(resolve)


def report(data, places, starts, rain, demo=False):
    return dict(
        id=str(uuid4()),
        places=places,
        **data,
        **compare(data, starts, rain),
        source="Demo fixture" if demo else "Live data",
        sources=[
            "GraphHopper / OpenStreetMap contributors",
            "Open-Meteo / GeoNames",
            "Produck MCP",
        ],
        limitations="Planning estimate only. Traffic and changing road conditions are excluded. Hourly rain amounts apply to the preceding hour. Forecasts can change.",
    )


@app.get("/api/demo")
def demo(rain: float = Query(default=60, ge=0, le=100)):
    fixture = json.loads((Path(__file__).parents[1] / "bihar.json").read_text())
    starts = [
        datetime.fromisoformat("2026-12-31T" + hour + ":00+05:30")
        for hour in ("11:30", "19:30")
    ]
    trace = [
        {
            "service": stage,
            "tool": "execute",
            "ms": ms,
            "status": "Recorded",
            "retries": None,
        }
        for stage, ms in zip(
            ["Places", "Places", "Route", "Weather"],
            [
                *(p["ms"] for p in fixture["places"]),
                fixture["routeMs"],
                fixture["weatherMs"],
            ],
        )
    ]
    response = report(
        {
            "mode": "car",
            "points": fixture["points"],
            "samples": fixture["samples"],
            "distance": fixture["distance"],
            "time": fixture["time"],
            "retrieved": fixture["retrieved"],
            "approximate": False,
        },
        [Place(**p) for p in fixture["places"]],
        starts,
        rain,
        True,
    )
    for s in response["samples"]:
        s.pop("hours", None)
    return dict(**response, trace=trace)


async def forecast(router, data):
    points = [s["point"] for s in data["samples"]]

    def coords(axis):
        return ",".join(f"{p[axis]:.5f}" for p in points)

    frames = await router.fetch(
        "Weather",
        latitude=coords(1),
        longitude=coords(0),
        hourly=fields,
        timezone="GMT",
        forecast_days=7,
        wind_speed_unit="kmh",
    )
    if not isinstance(frames, list):
        raise Failure("Missing weather locations.")
    for i, frame in enumerate(frames):
        if not frame or frame.get("utc_offset_seconds") != 0:
            continue
        index = frame.get("location_id", i)
        if index >= len(points):
            continue
        hourly = frame.get("hourly", {})
        rows = []
        for j, hour in enumerate(hourly.get("time", [])):
            row = [hour]
            for field in fields:
                values = hourly.get(field) or []
                row.append(values[j] if j < len(values) else None)
            rows.append(normalize(row, frame.get("hourly_units", {})))
        data["samples"][index]["hours"] = rows
    return router.retrieved


@app.post("/api/journeys/compare")
async def journey(request: Journey):
    async def calculate(router):
        result = await router.fetch(
            "Route",
            point=[f"{p.latitude},{p.longitude}" for p in request.places],
            profile=request.mode,
            points_encoded=False,
            instructions=True,
        )
        if not result.get("paths"):
            raise Failure("No driving route found. Choose another destination.", 422)
        data = sample(Route.model_validate(result["paths"][0]))
        for start in request.departures:
            if (
                start.astimezone(UTC) + timedelta(milliseconds=data["time"], minutes=30)
            ).date() > (datetime.now(UTC).date() + timedelta(days=6)):
                raise Failure(
                    "Arrival exceeds the forecast. Choose earlier departures.", 422
                )
        try:
            data["retrieved"] = await forecast(router, data)
        except Failure as error:
            data["warning"] = "Route found. " + error.message
            data["retrieved"] = None
        data["mode"] = request.mode
        response = report(data, request.places, request.departures, request.rain)
        if router.trace[-1]["status"] == "Cached":
            response["source"] = "Cached live response"
        if not data["retrieved"]:
            response["source"] = "Forecast unavailable"
        for s in data["samples"]:
            s.pop("hours", None)
        return response

    return await run(calculate)
