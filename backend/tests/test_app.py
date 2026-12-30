import asyncio
import json
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from app import main
from app import produck_client as client
from app.engine import Path, compare, distance, fields, match, normalize, sample
from fastapi.testclient import TestClient
from pydantic import ValidationError

api = TestClient(main.app)
now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
starts = [now + timedelta(hours=h) for h in (2, 6)]
route = {
    "distance": 10000,
    "time": 3600000,
    "points": {"type": "LineString", "coordinates": [[0, 0], [1, 0], [4, 0]]},
    "instructions": [
        {"interval": [0, 1], "time": 1800000},
        {"interval": [1, 2], "time": 1800000},
    ],
}
places = [
    {"name": name, "latitude": 0, "longitude": i, "timezone": "Asia/Kolkata"}
    for i, name in enumerate(["Munger", "Bhagalpur"])
]
request_body = {"places": places, "departures": [s.isoformat() for s in starts]}


def test_path():
    data = sample(Path(**route))
    assert distance([0, 0], [1, 0]) == pytest.approx(111.195, abs=0.01)
    assert len(data["samples"]) == 9
    assert data["samples"][2] == {"point": [1, 0], "elapsed": 1800000}
    assert data["samples"][-1]["elapsed"] == 3600000
    assert not data["approximate"]


def test_fallback():
    line = Path(**route)
    line.instructions = []
    assert sample(line)["samples"][2]["elapsed"] == 900000


def test_reject_geometry():
    with pytest.raises(ValidationError):
        Path(
            **{
                **route,
                "points": {"type": "LineString", "coordinates": [[0, 92], [0, 90]]},
            }
        )


def test_midnight():
    start = datetime.fromisoformat("2026-12-31T23:10:00+05:30")
    obs = match(
        {
            "elapsed": 3600000,
            "hours": [["2026-12-31T19:00", 0, None, 15, None, 0, None]],
        },
        start,
    )
    assert obs.passage.astimezone(start.tzinfo).day == 1
    assert obs.hour.hour == 19 and obs.rain == 0 and obs.mm is None


def test_units():
    assert normalize(["", 5, 0, 2, None, 0, 17], {fields[2]: "m/s"}) == [
        "",
        None,
        None,
        7.2,
        None,
        None,
        None,
    ]


def weather(rain=0):
    data = sample(Path(**route))
    for s in data["samples"]:
        s["hours"] = [
            [
                (start + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M"),
                rain if j else 0,
                0,
                25,
                None,
                0,
                20,
            ]
            for j, start in enumerate(starts)
            for h in (0, 1)
        ]
    return data


def test_weighted_score():
    data = weather(100)
    data["samples"][0]["hours"][0][1] = 100
    result = compare(data, starts, 60)
    assert result["options"][0]["score"] == pytest.approx(27.5)
    assert result["options"][1]["score"] == pytest.approx(80)
    assert result["verdict"].startswith("Departure A")


def test_tie():
    assert compare(weather(2), starts, 60)["verdict"].startswith("Comparable")


def test_shared_missing():
    data = weather(100)
    data["samples"][2]["hours"][1][1] = None
    data["samples"][1]["hours"] = []
    result = compare(data, starts, 60)
    assert result["coverage"] < 0.8
    assert result["verdict"].startswith("Insufficient")
    assert result["options"][0]["observations"][2].rain is None


def test_validation():
    assert (
        api.post(
            "/api/journeys/compare", json={**request_body, "places": places * 2}
        ).status_code
        == 422
    )
    assert (
        api.post(
            "/api/journeys/compare", json={**request_body, "mode": "plane"}
        ).status_code
        == 422
    )
    assert (
        api.post(
            "/api/journeys/compare",
            json={**request_body, "departures": [starts[0].isoformat()] * 2},
        ).status_code
        == 422
    )


def test_recording():
    result = api.get("/api/demo").json()
    assert result["source"] == "Demo fixture"
    assert result["coverage"] == pytest.approx(1)
    assert result["verdict"].startswith("Departure B")
    assert len(result["points"]) == 635


@pytest.mark.parametrize("status,retry", [(401, 0), (403, 0), (503, 1), (429, 1)])
def test_policy(status, retry, monkeypatch):
    client.cache.clear()

    @asynccontextmanager
    async def connect():
        yield None

    async def fail(*args):
        raise client.status_error(status, {})

    async def skip(_):
        pass

    monkeypatch.setattr(client, "connect", connect)
    monkeypatch.setattr(client, "invoke", fail)
    monkeypatch.setattr(client.asyncio, "sleep", skip)
    res = api.get("/api/geocode?query=test")
    assert res.status_code == status
    assert res.json()["trace"][0]["retries"] == retry


def test_router_templates():
    class Session:
        async def call_tool(self, name, args):
            assert name == "execute"
            assert 'x\\"}' in args["code"]
            return SimpleNamespace(
                isError=False,
                content=[
                    SimpleNamespace(
                        text=json.dumps(
                            {"result": {"status": 200, "body": {"results": []}}}
                        )
                    )
                ],
            )

    assert asyncio.run(client.invoke(Session(), "Places", {"name": 'x"}'})) == {
        "results": []
    }


@pytest.mark.parametrize("missing", [False, True])
def test_pipeline(monkeypatch, missing):
    async def fetch(self, stage, **params):
        self.trace.append({"status": "Live", "service": stage})
        if stage == "Places":
            return {"results": places}
        if stage == "Route":
            return {"paths": [route]}
        if missing:
            raise client.Failure("Forecast service offline.")
        self.retrieved = now
        rows = weather(100)["samples"][0]["hours"]
        hourly = dict(zip(["time", *fields], zip(*rows)))
        return [
            {
                "utc_offset_seconds": 0,
                "hourly": hourly,
                "hourly_units": dict(
                    zip(fields, ["%", "mm", "km/h", "km/h", "wmo code", "°C"])
                ),
            }
            for _ in range(9)
        ]

    monkeypatch.setattr(client.Router, "fetch", fetch)
    assert len(api.get("/api/geocode?query=Munger").json()["places"]) == 2
    result = api.post("/api/journeys/compare", json=request_body).json()
    assert result["coverage"] == pytest.approx(0 if missing else 1)
    assert ("warning" in result) == missing
    assert len(result["samples"]) == 9
