# Verification

The commands in the README exercised 17 passing Python tests and 6 passing React tests. The React tests use the sanitized recording with simulated transport. Map and chart rendering were checked separately in the browser. TypeScript, ESLint and the Vite production build completed. Vite flagged the lazy dashboard chunk at 588 kB before compression.

The first live API smoke took 13.24 s including both searches. In the browser the Bihar route returned 59.2 km and 94 minutes. Both departures had all nine forecasts. The default times gave comparable conditions (10.4 and 8.7). Observed execution times were 1,114 and 11,607 ms for locations, 3,719 ms for routing and 733 ms for weather. No retries. The recorded daytime/evening example favored B.

Edge rendered the desktop form, real map tiles, markers and chart. At 390 px the original text crossed the sun. The revised layout cleared it. The 932 px layout retained side-by-side inputs. The in-app browser verified validation, selection, live comparison, map option B, wind chart and Produck activity on 127.0.0.1 port 5174. The initial localhost:5173 preview timed out. Missing weather and authentication errors were tested using doubles. After restarting FastAPI and Vite, a fresh live run on 127.0.0.1:5174 completed with nine samples and full coverage. The browser downloaded a 37,298-byte JSON report. Parsing confirmed both scores (10.4 and 8.7 rounded), route geometry and 18 forecast observations. The revised print style includes the observation table and removes the interactive map and chart from paper. Edge Save as PDF produced a single 221,910-byte A4 page from the labeled demo, with both departures, all 18 rows, limitations and sources. The saved file had a PDF header, one page object and an EOF marker. Physical printing and real provider outages remain unverified.

## Submission rehearsal

The first documented fixture export failed from the repository root with a module import error. The export helper now imports the backend package from the root. A temporary directory containing only Git-listed files, with Produck credentials removed from the process environment, passed the following checks:

| Check | Result |
| --- | --- |
| Fresh Python 3.14 environment and requirements installation via uv | Passed |
| Generate the browser test fixture from the checked-in Bihar response | Passed |
| Backend pytest | 17 passed |
| npm ci from the lockfile, with registry access | Passed |
| Vitest | 6 passed |
| TypeScript and Vite build | Passed |

Ruff and ESLint also passed in the working tree. A Starlette test client deprecation warning and the Vite size warning remain. An initial offline npm install lacked cached packages. The install with registry access succeeded. This rehearsal made no new live Produck requests. Earlier live results above are historical.

At default settings GET /api/demo returns two time-weighted wind means of 14.971 and 7.389 km/h, scores 11.977 and 5.911, and full shared coverage. The recorded data was retrieved on 30 December 2026 at 16:26 UTC. Its values describe the saved forecast for the next day.
