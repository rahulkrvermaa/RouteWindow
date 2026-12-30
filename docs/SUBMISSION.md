# RouteWindow

**Repository** · [rahulkrvermaa/RouteWindow](https://github.com/rahulkrvermaa/RouteWindow)

Would you leave Munger at 11:30 or 19:30 for the same drive to Bhagalpur? RouteWindow follows one route, estimates when each departure will reach nine locations and compares rain probability and wind at those times. Travellers can inspect a point on the map, compare the two wind profiles and export the result.

Our FastAPI backend uses Produck’s hosted MCP server. Its `search` tool inspects access and parameters for three known operations. Its `execute` tool calls Open-Meteo to resolve the towns, GraphHopper to calculate the route, then Open-Meteo to fetch hourly forecasts for all nine locations in one request. The MCP activity panel shows which calls ran live, which used cached responses and how long each took.

In the labelled Bihar replay, both departures had 0% mean rain probability. Mean wind fell from 15.0 to 7.4 km/h for the evening option. RouteWindow favored the later departure on wind alone. It reports comparable conditions for close scores and withholds a ranking when shared forecast coverage falls below 80%.
