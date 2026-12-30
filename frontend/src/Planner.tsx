import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarDays,
  Bike,
  Footprints,
  CarFront,
  ChevronDown,
  CircleDot,
  Clock3,
  Globe2,
  LoaderCircle,
  MapPin,
  Route,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  api,
  defaults,
  instant,
  label,
  type Place,
  type EventRow,
  type Report,
} from "./types";

type LocationValue = { text: string; place?: Place; trace?: EventRow[] };
type Actions = {
  show: (d: Report) => void;
  record: (t: EventRow[]) => void;
  busy: boolean;
  loading: (b: boolean) => void;
};

function Search({
  index,
  item,
  change,
  record,
}: {
  index: number;
  item: LocationValue;
  change: (v: LocationValue) => void;
  record: Actions["record"];
}) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Place[]>([]);
  const [note, setNote] = useState("");
  const [active, setActive] = useState(0);
  const [trace, setTrace] = useState<EventRow[]>([]);
  const title = index ? "Destination" : "Starting point";
  const query = item.text.trim();
  useEffect(() => {
    if (!open || item.place || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ places: Place[]; trace: EventRow[] }>(
        "geocode?query=" + encodeURIComponent(query),
        record,
        undefined,
        controller.signal,
      )
        .then((data) => {
          if (controller.signal.aborted) return;
          setTrace(data.trace);
          setList(data.places);
          setNote(
            data.places.length ? "" : "No places found. Try a nearby town.",
          );
        })
        .catch((error) => {
          if (!controller.signal.aborted) setNote(error.message);
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, item.place, query, record]);
  function choose(p: Place) {
    change({ text: label(p), place: p, trace });
    setOpen(false);
  }
  const visible = open && !item.place && query.length >= 2;
  return (
    <div
      className="location"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={"place" + index}>{title}</label>
      <div className="field">
        {index ? <MapPin className="end" /> : <CircleDot className="start" />}
        <input
          id={"place" + index}
          role="combobox"
          autoComplete="off"
          aria-expanded={visible}
          aria-controls={"list" + index}
          placeholder={index ? "Enter destination" : "Enter starting location"}
          value={item.text}
          maxLength={90}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (!visible) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive(
                Math.max(
                  0,
                  Math.min(
                    list.length - 1,
                    active + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (list[active]) choose(list[active]);
            }
          }}
          onChange={(e) => {
            setOpen(true);
            setList([]);
            setActive(0);
            setNote("Searching…");
            change({ text: e.target.value });
          }}
        />
        {item.text && (
          <button
            type="button"
            aria-label={"Clear " + title}
            onClick={() => change({ text: "" })}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {visible && (
        <div className="suggestions" id={"list" + index} role="listbox">
          {note && <p role="status">{note}</p>}
          {list.map((p, i) => (
            <button
              type="button"
              key={i}
              role="option"
              aria-selected={active === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              <MapPin size={17} />
              <span>
                <strong>{p.name}</strong>{" "}
                {[p.admin1, p.country].filter(Boolean).join(", ")}
                <small>
                  {p.latitude}°, {p.longitude}°
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Planner({ show, record, busy, loading }: Actions) {
  const [locations, setLocations] = useState<LocationValue[]>([
    { text: "" },
    { text: "" },
  ]);
  const zone =
    locations[0].place?.timezone ||
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [times, setTimes] = useState(() => defaults(zone));
  const [error, setError] = useState("");
  const [prefs, setPrefs] = useState(false);
  const [rain, setRain] = useState(60);
  const [mode, setMode] = useState("car");
  const [pending, setPending] = useState(false);
  function submit() {
    const [a, b] = locations.map((l) => l.place);
    if (!a || !b)
      throw Error(
        "Select a starting point and destination from the search results.",
      );
    if (a.latitude === b.latitude && a.longitude === b.longitude)
      throw Error("Choose different places.");
    const departures = times.map((v) => instant(v, zone));
    if (departures[0] === departures[1])
      throw Error("Choose two different departure times.");
    if (
      departures.some(
        (t) =>
          Date.parse(t) <= Date.now() ||
          Date.parse(t) > Date.now() + 7 * 86400000,
      )
    )
      throw Error("Choose future departures within the next seven days.");
    return { places: [a, b], departures, rain, mode };
  }
  async function compare() {
    setError("");
    try {
      const body = submit();
      loading(true);
      setPending(true);
      const result = await api<Report>("journeys/compare", record, body);
      result.trace = [
        ...locations.flatMap((l) => l.trace || []),
        ...result.trace,
      ];
      show(result);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Comparison failed. Try again.",
      );
    } finally {
      loading(false);
      setPending(false);
    }
  }
  return (
    <form
      className="panel planner"
      onSubmit={(e) => {
        e.preventDefault();
        void compare();
      }}
    >
      <div className="flex items-center justify-between">
        <h2>
          <Route className="brand-color" size={25} />
          Plan your journey
        </h2>
        <div className="mode">
          {mode === "car" ? (
            <CarFront size={18} />
          ) : mode === "bike" ? (
            <Bike size={18} />
          ) : (
            <Footprints size={18} />
          )}
          <select
            disabled={busy}
            aria-label="Travel mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="car">Driving</option>
            <option value="bike">Cycling</option>
            <option value="foot">Walking</option>
          </select>
          <ChevronDown size={14} />
        </div>
      </div>
      <fieldset disabled={busy}>
        <div className="pair">
          {locations.map((l, i) => (
            <Search
              key={i}
              index={i}
              item={l}
              record={record}
              change={(v) => {
                setError("");
                setLocations(locations.map((s, j) => (i === j ? v : s)));
              }}
            />
          ))}
          <button
            type="button"
            className="swap"
            aria-label="Swap locations"
            onClick={() => setLocations([...locations].reverse())}
          >
            <ArrowRightLeft size={18} />
          </button>
        </div>
        <div className="pair">
          {times.map((value, i) => (
            <div key={i}>
              <label htmlFor={"day" + i}>
                <b className={"letter " + (i ? "b" : "")}>{i ? "B" : "A"}</b>
                Departure {i ? "B" : "A"}
              </label>
              <div className="field departure">
                {(["date", "time"] as const).map((kind, j) => (
                  <div
                    key={kind}
                    className="pick"
                    onClick={(e) => {
                      const input = e.currentTarget.querySelector("input")!;
                      if (e.target !== input) input.showPicker?.();
                    }}
                  >
                    {j ? <Clock3 /> : <CalendarDays />}
                    <input
                      id={(j ? "hour" : "day") + i}
                      aria-label={"Departure " + (i ? "B" : "A") + " " + kind}
                      type={kind}
                      value={value.split("T")[j]}
                      min={j ? undefined : localDay(zone)}
                      onChange={(e) => {
                        const pair = value.split("T");
                        pair[j] = e.target.value;
                        setTimes(
                          times.map((s, k) => (k === i ? pair.join("T") : s)),
                        );
                        setError("");
                      }}
                    />
                    <ChevronDown size={15} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {prefs && (
          <div className="weights">
            <label htmlFor="weight">
              Rain {rain}% · Wind {100 - rain}%
            </label>
            <input
              id="weight"
              type="range"
              step="5"
              value={rain}
              onChange={(e) => setRain(+e.target.value)}
            />
            <button type="button" onClick={() => setRain(60)}>
              Reset
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="controls">
          <button
            type="button"
            className="preferences"
            aria-expanded={prefs}
            onClick={() => setPrefs(!prefs)}
          >
            <SlidersHorizontal size={17} />
            Weather preferences
            <ChevronDown
              size={15}
              style={{ transform: prefs ? "rotate(180deg)" : "" }}
            />
          </button>
          <button className="primary">
            {pending ? (
              <>
                <LoaderCircle className="animate-spin" />
                Checking route &amp; forecasts…
              </>
            ) : (
              <>
                Compare departure times
                <ArrowRight size={20} />
              </>
            )}
          </button>
        </div>
      </fieldset>
      <div className="zone">
        <Globe2 size={14} />
        Times in {zone.replaceAll("_", " ")}
        {locations[0].place ? " · Origin time" : " · Local time"}
      </div>
    </form>
  );
}
function localDay(zone: string) {
  return new Date().toLocaleDateString("sv-SE", { timeZone: zone });
}
