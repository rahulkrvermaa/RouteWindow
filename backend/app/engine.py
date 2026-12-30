from bisect import bisect_left
from datetime import UTC, datetime, timedelta
from itertools import accumulate, pairwise
from math import asin, cos, radians, sin, sqrt
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    AwareDatetime,
    BaseModel,
    Field,
    FiniteFloat,
    PositiveFloat,
    model_validator,
)

from .produck_client import settings

Point = tuple[
    Annotated[float, Field(ge=-180, le=180)], Annotated[float, Field(ge=-90, le=90)]
]
Percent = Annotated[float, Field(ge=0, le=100)]
Speed = Annotated[FiniteFloat, Field(ge=0)]


class Place(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    timezone: str = Field(max_length=80)
    admin1: str = ""
    country: str = ""
    ms: int | None = None

    @model_validator(mode="after")
    def check_zone(self):
        try:
            ZoneInfo(self.timezone)
        except ZoneInfoNotFoundError:
            raise ValueError("Unknown time zone") from None
        return self


class Journey(BaseModel):
    places: tuple[Place, Place]
    departures: tuple[AwareDatetime, AwareDatetime]
    rain: Percent = 60
    mode: Literal["car", "bike", "foot"] = "car"

    @model_validator(mode="after")
    def valid(self):
        a, b = self.places
        if distance((a.longitude, a.latitude), (b.longitude, b.latitude)) < 0.05:
            raise ValueError("Choose different places.")
        now = datetime.now(UTC)
        if any(
            t <= now
            or t
            >= now.replace(hour=0, minute=0, second=0, microsecond=0)
            + timedelta(days=7)
            for t in self.departures
        ):
            raise ValueError("Choose future times inside the seven-day forecast.")
        if self.departures[0] == self.departures[1]:
            raise ValueError("Choose two distinct times.")
        return self


class Instruction(BaseModel):
    interval: tuple[int, int]
    time: Speed


class Line(BaseModel):
    type: Literal["LineString"]
    coordinates: list[Point] = Field(min_length=2)


class Path(BaseModel):
    distance: PositiveFloat
    time: PositiveFloat
    points: Line
    instructions: list[Instruction] = []


def distance(a, b):
    x, y = map(radians, a)
    u, v = map(radians, b)
    h = sin((y - v) / 2) ** 2 + cos(y) * cos(v) * sin((x - u) / 2) ** 2
    return 12742 * asin(sqrt(min(1, h)))


def sample(path):
    points = path.points.coordinates
    d = list(accumulate((distance(a, b) for a, b in pairwise(points)), initial=0))
    if not d[-1]:
        raise ValueError("Empty geometry")
    elapsed = [0.0]
    for step in path.instructions:
        a, b = step.interval
        if a != len(elapsed) - 1 or not a <= b < len(points) or d[b] == d[a]:
            continue
        for i in range(a + 1, b + 1):
            elapsed.append(elapsed[a] + step.time * (d[i] - d[a]) / (d[b] - d[a]))
    approximate = len(elapsed) != len(d) or abs(elapsed[-1] - path.time) > 1000
    if approximate:
        elapsed = [path.time * v / d[-1] for v in d]
    samples = []
    for i in range(9):
        target = d[-1] * i / 8
        j = max(1, bisect_left(d, target))
        while d[j] == d[j - 1]:
            j += 1
        f = (target - d[j - 1]) / (d[j] - d[j - 1])
        pos = [a + (b - a) * f for a, b in zip(points[j - 1], points[j])]
        samples.append(
            {
                "point": pos,
                "elapsed": elapsed[j - 1] + f * (elapsed[j] - elapsed[j - 1]),
            }
        )
    samples[-1]["elapsed"] = path.time
    return {
        "points": points,
        "distance": path.distance,
        "time": path.time,
        "samples": samples,
        "approximate": approximate,
    }


class Observation(BaseModel):
    hour: AwareDatetime | None = None
    passage: AwareDatetime
    rain: Percent | None = None
    mm: Speed | None = None
    wind: Speed | None = None
    gust: Speed | None = None
    code: int | None = None
    temp: FiniteFloat | None = None


fields = [
    "precipitation_probability",
    "precipitation",
    "wind_speed_10m",
    "wind_gusts_10m",
    "weather_code",
    "temperature_2m",
]


def normalize(row, units):
    for index, field, unit in [
        (1, fields[0], "%"),
        (2, fields[1], "mm"),
        (3, fields[2], "km/h"),
        (4, fields[3], "km/h"),
        (5, fields[4], "wmo code"),
        (6, fields[5], "°C"),
    ]:
        if units.get(field) == unit:
            continue
        if index in (3, 4) and units.get(field) == "m/s" and row[index] is not None:
            row[index] *= 3.6
        else:
            row[index] = None
    return row


def match(sample, start):
    passage = start.astimezone(UTC) + timedelta(milliseconds=sample["elapsed"])
    nearest = (passage + timedelta(minutes=30)).replace(
        minute=0, second=0, microsecond=0
    )
    for hour, rain, mm, wind, gust, code, temp in sample.get("hours", []):
        if hour == nearest.strftime("%Y-%m-%dT%H:%M"):
            return Observation(
                passage=passage,
                hour=nearest,
                rain=rain,
                mm=mm,
                wind=wind,
                gust=gust,
                code=code,
                temp=temp,
            )
    return Observation(passage=passage)


def compare(data, starts, rain):
    samples = data["samples"]
    times = [s["elapsed"] for s in samples]
    weights = [
        (times[min(i + 1, len(times) - 1)] - times[max(0, i - 1)]) / (2 * data["time"])
        for i in range(len(times))
    ]
    rows = [[match(s, t) for s in samples] for t in starts]
    valid = [
        i
        for i, pair in enumerate(zip(*rows))
        if all(o.rain is not None and o.wind is not None for o in pair)
    ]
    coverage = sum(weights[i] for i in valid)
    options = []
    for start, row in zip(starts, rows):

        def mean(field, row=row):
            return (
                sum(weights[i] * getattr(row[i], field) for i in valid) / coverage
                if coverage
                else None
            )

        def peak(field, row=row):
            return max(
                (
                    getattr(row[i], field)
                    for i in valid
                    if getattr(row[i], field) is not None
                ),
                default=None,
            )

        score = (
            rain * mean("rain") / 100
            + (100 - rain) * min(mean("wind") / settings.wind_scale, 1)
            if coverage
            else None
        )
        available = sum(
            w * ((o.rain is not None) + (o.wind is not None)) / 2
            for w, o in zip(weights, row)
        )
        options.append(
            {
                "start": start,
                "observations": row,
                "rain": mean("rain"),
                "wind": mean("wind"),
                "peakRain": peak("rain"),
                "peakWind": peak("wind"),
                "gust": peak("gust"),
                "score": score,
                "available": available,
            }
        )
    a, b = options
    if coverage + 1e-9 < settings.coverage:
        verdict = "Insufficient forecast data"
    elif abs(a["score"] - b["score"]) <= settings.tie:
        verdict = "Comparable conditions"
    else:
        verdict = (
            "Departure "
            + ("A" if a["score"] < b["score"] else "B")
            + " has lower forecast exposure"
        )
    description = []
    for key, label, unit in [
        ("rain", "rain probability", "%"),
        ("wind", "wind speed", " km/h"),
    ]:
        if coverage:
            diff = a[key] - b[key]
            description.append(
                f"Mean {label} is similar."
                if abs(diff) < 0.05
                else f"Departure {'A' if diff < 0 else 'B'} has {abs(diff):.1f}{' percentage points' if key == 'rain' else unit} lower mean {label}."
            )
    if coverage + 1e-9 < settings.coverage:
        description.insert(
            0, f"At least {settings.coverage:.0%} shared coverage is required."
        )
    return {
        "options": options,
        "coverage": coverage,
        "verdict": verdict,
        "explanation": " ".join(description),
        "rainWeight": rain,
        "tie": settings.tie,
        "minimum": settings.coverage,
        "scale": settings.wind_scale,
    }
