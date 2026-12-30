# RouteWindow demo · target 2:40

Record the running app. The 160-second plan leaves 20 seconds for transitions and slow responses under the three-minute limit.

## Before recording

- Start both services using the [README](../README.md). Confirm live access with the organizer-approved account. If allowed by your plan, start a fresh backend before the filmed run to clear the in-memory cache. Open a new planner tab so the activity panel starts empty.
- Show only the app window. Hide personal tabs, notifications, credentials, terminal history and downloaded file paths. Keep the map attribution visible.
- Use **Driving**, **Munger, Bihar, India** and **Bhagalpur, Bihar, India**. Use two future departures tomorrow, such as 11:30 and 19:30 in Asia/Kolkata. Keep the default weights. Rehearse the live outcome and read what the dashboard actually shows. If a wait runs long, cut the wait and label the edit.
- The recorded example has a separate label and fixed dates. Its trace contains four recorded execution timings. Use a live run for the search and execute walkthrough.

## Shot list and narration

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:15 | Start on the planner with the two towns visible. | “If I drive from Munger to Bhagalpur, should I leave before lunch or after dinner? The forecast at my destination tells me very little about the wind I’ll meet halfway there.” |
| 0:15–0:38 | Select the Bihar matches in the dropdowns. Show A, B and the origin time zone. Click **Compare departure times**. | “I’m comparing two departures on one road. I’ll keep the default preferences, which give rain sixty percent of the weight and wind forty. Now RouteWindow can compare the same places at different hours.” |
| 0:38–1:08 | Open **MCP activity**. Point to Places, Route and Weather. Show actual statuses and one request duration, then close. | “FastAPI connects to Produck. Search checks the parameters and access for each operation. Execute resolves both towns with Open-Meteo, gets a route from GraphHopper and sends nine coordinates together to Open-Meteo Forecast. You can see the elapsed time and whether each result was reused.” |
| 1:08–1:35 | Click a middle marker under **Departure A**, switch to **Departure B** and reopen that point. | “Here’s the same point on both journeys. The estimated passage time changes, so we match each trip to its nearest forecast hour. Both trips use the same geometry and estimated travel time. The marker shows the rain chance, wind and gusts.” |
| 1:35–2:00 | Select **Wind km/h** under **Along the route**. Point to the two scores and shared coverage. Use one of the lines below. | “We give each location weight according to the time spent nearby. A lower score means less exposure under my preferences.” Read one outcome line. |
| 2:00–2:20 | Expand **Passage times and hourly observations**. Show retrieval time, attribution and **JSON** or **Print report**. | “These rows show the forecasts behind the scores. Missing values stay blank or appear as a dash. We need eighty percent shared coverage to rank the two times. I can take the comparison with me as JSON or a printable report.” |
| 2:20–2:40 | **Edit journey** → **Try demo**. Show the **Demo fixture** label and original date, then the two wind means. | “This is a saved forecast for the Bihar drive. Both departures had zero percent mean rain probability. The evening option averaged 7.4 kilometres per hour of wind, down from 15. RouteWindow helps me choose when to leave while keeping the forecast and its limits visible.” |

### Pick one outcome line for the live result

- **Lower exposure** — “The lower score is here. The difference comes mainly from [read the displayed rain or wind difference].”
- **Comparable conditions** — “The scores are within two points, so the app treats the conditions as comparable.”
- **Insufficient forecast data** — “Too little of the trip has matching data for both departures. We can inspect the available readings, but there’s no ranking.”

If live access fails, show the actual error briefly, then choose **Try demo** explicitly. Say “This is a recorded response” before showing any values. Explain the live integration from [the client](../backend/app/produck_client.py) and [the validation report](ROUTEWINDOW_API_VALIDATION.md). Keep the recording label visible. Check the final exported duration is at most 3:00.
