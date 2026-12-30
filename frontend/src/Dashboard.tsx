import { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import {
  Activity,
  ArrowLeft,
  Download,
  Printer,
  Wind,
  CloudRain,
  LocateFixed,
} from "lucide-react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";
import type { LatLngTuple } from "leaflet";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { type Report, type Obs } from "./types";
import "leaflet/dist/leaflet.css";
import "./dashboard.css";

const colors = ["#1763ed", "#8151c7"];
const fmt = (n: number | null, s = "") => (n == null ? "—" : +n.toFixed(1) + s);
const point = ([lng, lat]: number[]): LatLngTuple => [lat, lng];
const type = (o: Obs) =>
  o.rain == null || o.wind == null
    ? "Missing"
    : o.rain >= 50
      ? "Rain likely"
      : o.rain > 0
        ? "Rain possible"
        : "0% rain";
const legend: Record<string, string> = {
  "0% rain": "#128268",
  "Rain possible": "#ce7800",
  "Rain likely": "#1559d7",
  Missing: "#748293",
};
function Fit({ line }: { line: LatLngTuple[] }) {
  const map = useMap();
  return (
    <button
      className="fit"
      aria-label="Fit route"
      onClick={() => map.fitBounds(line, { padding: [30, 30] })}
    >
      <LocateFixed size={18} />
    </button>
  );
}
function save(data: Report) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "RouteWindow-" + data.id.slice(0, 8) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
export default function Dashboard({
  data: d,
  back,
  activity,
}: {
  data: Report;
  back: () => void;
  activity: () => void;
}) {
  const [selected, select] = useState(0);
  const [metric, setMetric] = useState<"rain" | "wind">("rain");
  const line = d.points.map(point);
  const zone = d.places[0].timezone;
  const stamp = (t: string) =>
    new Date(t).toLocaleString("en-GB", {
      timeZone: zone,
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const duration = Math.round(d.time / 60000);
  const chart = d.samples.map((_, i) => ({
    km: +((d.distance * i) / 8000).toFixed(2),
    i,
    A: d.options[0].observations[i][metric],
    B: d.options[1].observations[i][metric],
  }));
  const [expanded, setExpanded] = useState(false);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const current = d.options[selected];
  return (
    <main className="wrap result">
      <div className="toolbar">
        <button onClick={back}>
          <ArrowLeft />
          Edit journey
        </button>
        <button onClick={() => save(d)}>
          <Download />
          JSON
        </button>
        <button onClick={() => window.print()}>
          <Printer />
          Print report
        </button>
      </div>
      <div className="summary">
        <div>
          <strong className="print-title">
            RouteWindow · Departure comparison
          </strong>
          <h2>
            {d.places[0].name} → {d.places[1].name}
          </h2>
          <p>
            {fmt(d.distance / 1000, " km")} · {Math.floor(duration / 60)} h{" "}
            {duration % 60} min ·{" "}
            {{ car: "Driving", bike: "Cycling", foot: "Walking" }[d.mode]} ·{" "}
            {zone}
          </p>
        </div>
        <strong>{d.source}</strong>
      </div>
      {d.warning && <p role="alert">{d.warning}</p>}
      <section className="panel decision">
        <h2>{d.verdict}</h2>
        <p>{d.explanation}</p>
        <p>
          Shared coverage {fmt(100 * d.coverage, "%")} · {d.samples.length}{" "}
          locations · Forecast retrieved{" "}
          {d.retrieved
            ? stamp(d.retrieved) +
              " (" +
              new Date(d.retrieved).getUTCFullYear() +
              ")"
            : "—"}
        </p>
      </section>
      <div className="analysis">
        <section className="panel">
          <div className="toolbar">
            <h3>Route forecast</h3>
            {d.options.map((_, i) => (
              <button
                key={i}
                aria-pressed={i === selected}
                onClick={() => select(i)}
              >
                Departure {"AB"[i]}
              </button>
            ))}
          </div>
          <MapContainer
            bounds={line}
            boundsOptions={{ padding: [32, 32] }}
            scrollWheelZoom={false}
            className="map"
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
            />
            <Polyline
              positions={line}
              pathOptions={{ color: "#FFF", weight: 9 }}
            />
            <Polyline
              positions={line}
              pathOptions={{ color: colors[selected], weight: 5 }}
            />
            {d.samples.map((s, i) => {
              const o = current.observations[i];
              const end = i === 0 || i === 8;
              return (
                <CircleMarker
                  key={i + "-" + selected}
                  center={point(s.point)}
                  radius={end ? 11 : 8}
                  pathOptions={{
                    fillColor: legend[type(o)],
                    fillOpacity: 1,
                    weight: end ? 4 : 2,
                    color: end ? "#132849" : "white",
                  }}
                >
                  <Popup>
                    <b>
                      {end ? d.places[i ? 1 : 0].name : "Point " + (i + 1)} ·{" "}
                      {fmt(chart[i].km, " km")}
                    </b>
                    <br />
                    Departure {"AB"[selected]} · {stamp(o.passage)}
                    <br />
                    Forecast hour {o.hour ? stamp(o.hour) : "—"}
                    <br />
                    {type(o)} · {fmt(o.rain, "%")} · {fmt(o.mm, " mm")}
                    <br />
                    Wind {fmt(o.wind, " km/h")} · Gust {fmt(o.gust, " km/h")}
                    <br />
                    {fmt(o.temp, " °C")} · WMO {fmt(o.code)}
                  </Popup>
                </CircleMarker>
              );
            })}
            <Fit line={line} />
          </MapContainer>
          <div className="legend">
            {Object.entries(legend).map(([k, c]) => (
              <span key={k}>
                <i style={{ background: c }} />
                {k}
              </span>
            ))}
          </div>
        </section>
        <div className="cards">
          {d.options.map((o, i) => (
            <section className="panel" key={i}>
              <div className="flex items-center gap-2">
                <b className={"letter " + (i ? "b" : "")}>{"AB"[i]}</b>
                <h3>{stamp(o.start)}</h3>
                <b className="score">{fmt(o.score)} / 100</b>
              </div>
              <p>
                Arrival {stamp(o.observations[8].passage)} ·{" "}
                {fmt(o.available * 100, "%")} available
              </p>
              <div className="stats">
                <div>
                  <CloudRain size={18} />
                  Rain chance<b>{fmt(o.rain, "%")}</b>Peak{" "}
                  {fmt(o.peakRain, "%")}
                </div>
                <div>
                  <Wind size={18} />
                  Wind<b>{fmt(o.wind, " km/h")}</b>Peak{" "}
                  {fmt(o.peakWind, " km/h")}
                </div>
              </div>
              <p>Peak gust {fmt(o.gust, " km/h")}</p>
            </section>
          ))}
        </div>
      </div>
      <section className="panel route-chart">
        <div className="toolbar">
          <h3>Along the route</h3>
          <button
            aria-pressed={metric === "rain"}
            onClick={() => setMetric("rain")}
          >
            Rain %
          </button>
          <button
            aria-pressed={metric === "wind"}
            onClick={() => setMetric("wind")}
          >
            Wind km/h
          </button>
        </div>
        <div className="legend">
          {colors.map((c, i) => (
            <span key={i}>
              <i style={{ background: c }} />
              Departure {"AB"[i]}
            </span>
          ))}
          <span>Distance (km)</span>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart
            data={chart}
            margin={{ top: 10, right: 22, left: -12, bottom: 5 }}
          >
            <CartesianGrid vertical={false} stroke="#e4e9f3" />
            <XAxis
              type="number"
              domain={[0, "dataMax"]}
              dataKey="km"
              tick={{ fontSize: 12 }}
            />
            <YAxis
              domain={[0, metric === "rain" ? 100 : "auto"]}
              tick={{ fontSize: 12 }}
            />
            <Tooltip
              filterNull={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const { i, km } = payload[0].payload;
                return (
                  <div className="tip">
                    {km} km
                    {d.options.map((o, j) => (
                      <p key={j}>
                        {"AB"[j]} · {stamp(o.observations[i].passage)} ·{" "}
                        {fmt(
                          o.observations[i][metric],
                          metric === "rain" ? "%" : " km/h",
                        )}
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            {["A", "B"].map((k, i) => (
              <Line
                key={k}
                dataKey={k}
                type="linear"
                stroke={colors[i]}
                strokeWidth={3}
                strokeDasharray={i ? "6 4" : undefined}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        <details
          open={printing || expanded}
          onToggle={(e) => {
            if (!printing) setExpanded(e.currentTarget.open);
          }}
        >
          <summary>Passage times and hourly observations</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "km",
                    "Trip",
                    "Passage",
                    "Hour",
                    "Rain",
                    "mm",
                    "Wind km/h",
                    "Gust km/h",
                    "°C",
                    "WMO",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.map(({ km, i }) =>
                  d.options.map((opt, j) => {
                    const o = opt.observations[i];
                    return (
                      <tr key={i + "-" + j}>
                        {[
                          km,
                          "AB"[j],
                          stamp(o.passage),
                          o.hour ? stamp(o.hour) : "—",
                          fmt(o.rain, "%"),
                          fmt(o.mm),
                          fmt(o.wind),
                          fmt(o.gust),
                          fmt(o.temp),
                          fmt(o.code),
                        ].map((x, k) => (
                          <td key={k}>{x}</td>
                        ))}
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <section className="panel">
        <h3>Reading the comparison</h3>
        <p>
          Lower scores indicate less exposure. Rain contributes {d.rainWeight}%
          at 100% probability and wind contributes {100 - d.rainWeight}% at{" "}
          {d.scale} km/h or above. Scores within {d.tie} points are comparable.
          Ranking requires {d.minimum * 100}% shared coverage. Missing readings
          appear as —.
        </p>
        <p>
          {d.approximate
            ? "Passage times use distance-proportional estimates."
            : "Passage times use estimated driving segments."}{" "}
          Each sample uses the nearest forecast hour. {d.limitations}
        </p>
        <p>{d.sources.join(" · ")}</p>
        <button className="brand-color" onClick={activity}>
          <Activity size={17} />
          MCP activity
        </button>
      </section>
    </main>
  );
}
