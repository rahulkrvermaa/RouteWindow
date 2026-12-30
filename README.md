# RouteWindow

**Same route. Different departure times. Better-informed decisions.**

Should you leave before lunch or after dinner? RouteWindow compares the weather you could encounter on the way. Pick two departure times and follow the same route on a map. Each marker shows when you would reach that point and which forecast hour the comparison used.

![RouteWindow journey planner with origin, destination, and departure-time fields](docs/formcheck.png)

Start with the recorded journey below to explore a credential-free comparison, or configure live comparisons after setup. Choose two departure times for the same route, then inspect the weather along the route on the map and chart.

[Quackathon submission](docs/SUBMISSION.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Produck validation](docs/ROUTEWINDOW_API_VALIDATION.md) · [Test report](docs/TEST_REPORT.md)

## Try the recorded journey

Start both local servers below and click **Try demo**. This path needs no credentials. The basemap still uses online OpenStreetMap tiles.

The **Demo fixture** replays a 59.2 km drive from Munger to Bhagalpur, Bihar. It uses forecasts retrieved on 30 December 2026 at 16:26 UTC for travel on 31 December, local time in India. These are recorded forecasts for those departures. The app recomputes the comparison from [the saved observations](backend/bihar.json).

| Departure (IST) | Mean rain probability | Mean wind speed | Exposure score / 100 |
| --- | ---: | ---: | ---: |
| A · 11:30 | 0% | 15.0 km/h | 12.0 |
| B · 19:30 | 0% | 7.4 km/h | 5.9 |

Both options had complete coverage. The lower wind speed favored B. Choose **Departure B** on the map, click a marker and select **Wind km/h** on the chart to see where the difference came from. **JSON** exports the comparison, including precise locations. **Print report** opens the browser’s print dialog for a paper copy or PDF.

## Run locally

Tested with Python 3.14 and Node.js 24 on Windows. Use two PowerShell terminals at the repository root. The setup below uses Python’s built-in virtual environment and the committed npm lockfile.

**Terminal 1 · API**

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --no-access-log
```

**Terminal 2 · Planner**

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open [RouteWindow](http://127.0.0.1:5174/) or [FastAPI’s interactive API reference](http://127.0.0.1:8000/docs). Vite forwards requests under `/api` to the local backend.

### Live comparisons

The backend reads `PRODUCK_API_KEY` from its process environment or the local file `backend/.env`. If your key is already in the Windows user environment, start the API from a fresh terminal that inherits it. Otherwise copy [the blank configuration](backend/.env.example) to `backend/.env` and set the key there privately. Restart FastAPI after changing configuration. Keep credentials out of the frontend. [The health endpoint](http://127.0.0.1:8000/api/health) reports whether a key is configured. A successful live comparison verifies provider access.

1. Enter **Munger** and **Bhagalpur** and select the Bihar, India results. Choose driving, cycling or walking. Availability depends on the routing provider.
2. Choose two distinct future departures in the starting point’s time zone. Allow the whole trip to fit within the seven-day forecast. **Weather preferences** adjusts the relative importance of rain and wind.
3. Click **Compare departure times**. Check the source, retrieval time and shared coverage. Open **MCP activity** to inspect statuses, timing and retry counts.

Search text, coordinates and forecast queries pass through Produck to the relevant providers. The local backend caches responses in memory. Reports include journey details, so use a public example when sharing. Live use requires appropriate account access and may be subject to provider limits.

## What Produck does

The [FastAPI client](backend/app/produck_client.py) connects to the hosted Produck MCP server over Streamable HTTP. It initializes the session, lists tools and checks the `code` input for `search` and `execute`. The backend fixes the three route IDs and constructs the JavaScript templates. User input supplies validated parameters.

| Stage | Operation via Produck | Result used by RouteWindow |
| --- | --- | --- |
| Places | Open-Meteo Geocoding | Selectable town, region, country, coordinates and time zone |
| Route | GraphHopper routing | One route line, distance, duration and instruction timings |
| Weather | Open-Meteo Forecast | Hourly values for nine coordinates in one batch |

On a schema cache miss, `search` runs `produck.getRoute` with a known ID. The backend checks access and parameter names. On a data miss, `execute` runs `produck.call` with that ID and query. Schema metadata lasts an hour and data defaults to ten minutes. **Cached** means reuse. **Recorded** entries in the demo come from saved execution timings. Map tiles load separately from OpenStreetMap.

## How the comparison works

RouteWindow samples nine equally spaced positions including both endpoints. It estimates passage times from route instructions, falling back to a distance-based estimate when timing is incomplete. Each departure uses the nearest hourly UTC forecast at that position. Both scores use the same locations with complete rain and wind readings, weighted by estimated travel time.

At the default settings the score is `0.60 × mean rain probability (%) + 40 × min(mean wind speed (km/h) / 50, 1)`. Lower scores indicate less forecast exposure. Differences of two points or less yield **Comparable conditions**. Below 80% shared time coverage the app reports **Insufficient forecast data**.

The score reflects preferences. It cannot certify road safety. Traffic, closures and changing road conditions are outside the model. Long, detailed routes may exceed the MCP response limit. The app reports incomplete responses and keeps the recorded example opt-in.

## Verify locally

From the repository root, after installing dependencies, generate the ignored frontend test input before running Vitest. The automated suite uses recorded and simulated responses and requires no live provider calls.

```powershell
.\.venv\Scripts\python.exe -m backend.tests.export_fixture
.\.venv\Scripts\python.exe -m pytest backend/tests
.\.venv\Scripts\ruff.exe check backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

## Project and data credits

React, TypeScript, Vite and Tailwind power the planner. Leaflet displays the route and Recharts compares the samples. FastAPI, Pydantic and the Python MCP SDK run the backend. See [Architecture](docs/ARCHITECTURE.md) and [API reference](docs/API_REFERENCE.md).

The road illustration in the planner was generated with OpenAI image generation. Original code is under the [MIT license](LICENSE). Routing by [GraphHopper](https://www.graphhopper.com/) using [OpenStreetMap contributors’ data](https://www.openstreetmap.org/copyright). Forecasts and geocoding by [Open-Meteo](https://open-meteo.com/) and [GeoNames](https://www.geonames.org/) through Produck. Third-party data, tiles, fonts and libraries retain their own terms.
