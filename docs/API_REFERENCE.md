# Local API
See [interactive schemas](http://127.0.0.1:8000/docs). Vite forwards /api to this server.

- GET /api/health and /api/integrations/status return configured state, route IDs and cached schema names.
- GET /api/geocode?query=Munger returns places and trace. Select the result with admin1 Bihar. Repeat with Bhagalpur.
- POST /api/journeys/compare takes places (the two returned objects), departures (two ISO instants with offsets), mode (car, bike or foot) and rain (0–100). Use future hours. Errors include detail and trace.
- GET /api/demo returns the same report shape from the verified recording. Example excerpt at default settings follows.

```json
{"source":"Demo fixture","distance":59154.618,"time":5623199,"verdict":"Departure B has lower forecast exposure"}
```

For a complete real request and response pair, generate the replay via backend.tests.export_fixture. Use its places and options[].start as departures when replaying the historical run. Live validation rejects past dates. Each report includes observations, route points, shared coverage, attribution and limitations. Distance uses metres and time uses milliseconds.
