import { createRoot } from "react-dom/client";
import { lazy, Suspense, useRef, useState, useCallback } from "react";
import {
  Activity,
  ArrowLeft,
  CircleHelp,
  Play,
  X,
  MapPinned,
  CloudSun,
  ChartNoAxesCombined,
  ArrowRight,
  Menu,
} from "lucide-react";
import { Planner } from "./Planner";
import { api, type Report, type EventRow } from "./types";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./styles.css";
const Dashboard = lazy(() => import("./Dashboard"));

export function App() {
  const [report, setReport] = useState<Report>();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [help, setHelp] = useState(false);
  const [busy, loading] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const record = useCallback(
    (rows: EventRow[]) => setEvents((old) => [...old, ...rows].slice(-50)),
    [],
  );
  function panel(info: boolean) {
    setMenu(false);
    setHelp(info);
    modal.current?.showModal();
  }
  function show(data?: Report) {
    setReport(data);
    setMenu(false);
    setError("");
    window.scrollTo(0, 0);
  }
  async function demo() {
    loading(true);
    setMenu(false);
    try {
      show(await api<Report>("demo", record));
    } catch {
      setError("Demo unavailable. Check the local server and try again.");
    } finally {
      loading(false);
    }
  }
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <button className="logo" onClick={() => show()}>
            <img src="/mark.svg" width="38" alt="" />
            Route<span>Window</span>
          </button>
          <button
            className="mobile"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "open" : ""}>
            <button onClick={() => panel(true)}>
              <CircleHelp />
              How it works
            </button>
            <button onClick={() => panel(false)}>
              <Activity />
              MCP activity
            </button>
            {report ? (
              <button className="demo" onClick={() => show()}>
                <ArrowLeft />
                Edit journey
              </button>
            ) : (
              <button className="demo" disabled={busy} onClick={demo}>
                <Play fill="currentColor" />
                {busy ? "Working…" : "Try demo"}
              </button>
            )}
          </nav>
        </div>
      </header>
      {error && (
        <p role="alert" className="wrap">
          {error}
        </p>
      )}
      <main hidden={!!report}>
        <section className="hero">
          <div className="wrap">
            <h1>
              Find a better
              <br />
              <span>time to leave.</span>
            </h1>
            <p>
              Compare weather along your route at two different departure times.
            </p>
          </div>
        </section>
        <div className="wrap content">
          <Planner show={show} loading={loading} busy={busy} record={record} />
        </div>
      </main>
      {report && (
        <Suspense
          fallback={
            <p role="status" className="wrap">
              Opening journey…
            </p>
          }
        >
          <Dashboard
            data={report}
            back={() => show()}
            activity={() => panel(false)}
          />
        </Suspense>
      )}
      <footer className="wrap">
        <span>
          Routing by <a href="https://www.graphhopper.com/">GraphHopper</a> ·
          Forecasts by <a href="https://open-meteo.com/">Open-Meteo</a>
        </span>
        <button onClick={() => panel(false)}>
          Powered by <strong>Produck MCP</strong>
        </button>
      </footer>
      <dialog
        ref={modal}
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div className="modal">
          <div className="flex justify-between items-center">
            <h2>{help ? "How it works" : "Produck MCP activity"}</h2>
            <button aria-label="Close" onClick={() => modal.current?.close()}>
              <X />
            </button>
          </div>
          {help ? (
            <>
              <section>
                <MapPinned />
                <div>
                  <b>Choose your drive</b>
                  <p>
                    Select two towns from the search results. GraphHopper finds
                    a single driving route for both departures.
                  </p>
                </div>
              </section>
              <section>
                <CloudSun />
                <div>
                  <b>Pick two local times</b>
                  <p>
                    Use the starting point’s time zone. We match nine estimated
                    passage times to the nearest hourly Open-Meteo forecast at
                    each location.
                  </p>
                </div>
              </section>
              <section>
                <ChartNoAxesCombined />
                <div>
                  <b>Compare the conditions</b>
                  <p>
                    Rain probability and wind speed contribute to the score. Set
                    their relative weights under Weather preferences. Lower
                    scores mean less exposure under your preferences.
                  </p>
                </div>
              </section>
              <p>
                Use this estimate alongside current road conditions and local
                warnings.
              </p>
              <button
                className="primary"
                onClick={() => {
                  modal.current?.close();
                  show();
                }}
              >
                Plan a journey <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <p>
                Last 50 operations in this tab. Search checks provider schemas
                and execute calls the APIs. Cached entries reuse earlier
                responses.
              </p>
              {!events.length ? (
                <p>
                  Search for a town or try the demo to see the call history.
                </p>
              ) : (
                <div className="events">
                  {[...events].reverse().map((e, i) => (
                    <div key={i}>
                      <span>
                        <b>{e.service}</b> · {e.tool}
                        <small>
                          {e.service === "Route" ? "GraphHopper" : "Open-Meteo"}{" "}
                          {e.retries != null && " · " + e.retries + " retries"}
                        </small>
                      </span>
                      <span>
                        {e.status}
                        <small>{e.ms} ms</small>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
