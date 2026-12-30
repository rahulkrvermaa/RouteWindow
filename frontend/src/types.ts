export type Place = {
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
};
export type EventRow = {
  service: string;
  tool: string;
  status: string;
  ms: number;
  retries: number | null;
};
export type Obs = {
  passage: string;
  hour: string | null;
  rain: number | null;
  wind: number | null;
  temp: number | null;
  gust: number | null;
  code: number | null;
  mm: number | null;
};
export type Option = {
  start: string;
  observations: Obs[];
  rain: number | null;
  wind: number | null;
  peakRain: number | null;
  peakWind: number | null;
  gust: number | null;
  available: number;
  score: number | null;
};
export type Report = {
  mode: "car" | "bike" | "foot";
  id: string;
  source: string;
  places: Place[];
  options: Option[];
  samples: { elapsed: number; point: [number, number] }[];
  points: [number, number][];
  distance: number;
  time: number;
  approximate: boolean;
  retrieved: string | null;
  verdict: string;
  explanation: string;
  coverage: number;
  trace: EventRow[];
  sources: string[];
  limitations: string;
  rainWeight: number;
  minimum: number;
  scale: number;
  tie: number;
  warning?: string;
};
export const label = (p: Place) =>
  [p.name, p.admin1, p.country].filter(Boolean).join(", ");
export const local = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  })
    .format(date)
    .replace(" ", "T");
export function instant(value: string, zone: string) {
  if (!value) throw Error("Set both departure dates and times.");
  const utc = Date.parse(value + "Z");
  let guess = utc;
  for (let i = 0; i < 3; i++) {
    const delta = utc - Date.parse(local(new Date(guess), zone) + "Z");
    if (!delta) return new Date(guess).toISOString();
    guess += delta;
  }
  throw Error("Choose a valid local time for this time zone.");
}
export function defaults(zone: string) {
  const t = new Date();
  t.setUTCHours(t.getUTCHours() + 1, 0, 0, 0);
  return [0, 3].map((h) => local(new Date(+t + 3600000 * h), zone));
}
export async function api<T extends { trace: EventRow[] }>(
  url: string,
  record: (trace: EventRow[]) => void,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/" + url, {
    signal,
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json().catch(() => {
    throw Error("Planner server unavailable. Check the backend and retry.");
  });
  if (!signal?.aborted) record(data.trace || []);
  if (!res.ok) throw Error(data.detail || "Request failed. Try again.");
  return data;
}
