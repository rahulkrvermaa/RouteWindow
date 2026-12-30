import { it, expect, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./main";
import { instant, type Report } from "./types";
import Dashboard from "./Dashboard";
import fixture from "../../.validation/demo.json";

vi.mock("react-leaflet", () => ({
  MapContainer: () => null,
  TileLayer: () => null,
  Polyline: () => null,
  CircleMarker: () => null,
  Popup: () => null,
  useMap: () => null,
}));
vi.mock("recharts", () => ({
  ResponsiveContainer: () => null,
  LineChart: () => null,
  Line: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("rejects unresolved locations", async () => {
  render(<App />);
  fireEvent.click(screen.getByText("Compare departure times"));
  expect((await screen.findByRole("alert")).textContent).toContain("Select");
});
it("matches local date to UTC over midnight", () => {
  expect(instant("2027-01-01T00:30", "Asia/Kolkata")).toBe(
    "2026-12-31T19:00:00.000Z",
  );
  expect(() => instant("2027-03-14T02:30", "America/New_York")).toThrow();
});
it("selects a candidate and changes departure B", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ places: [fixture.places[0]], trace: [] }),
      }),
  );
  render(<App />);
  const origin = screen.getByLabelText("Starting point") as HTMLInputElement;
  fireEvent.change(origin, { target: { value: "Munger" } });
  expect(await screen.findByRole("status")).toBeTruthy();
  fireEvent.click(await screen.findByRole("option", { name: /Munger/ }));
  expect(origin.value).toContain("Bihar");
  const time = screen.getByLabelText("Departure B time") as HTMLInputElement;
  fireEvent.change(time, { target: { value: "16:20" } });
  expect(time.value).toBe("16:20");
});
it("surfaces a provider error", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        ok: false,
        json: async () => ({ detail: "Quota reached" }),
      }),
  );
  render(<App />);
  fireEvent.change(screen.getByLabelText("Starting point"), {
    target: { value: "Patna" },
  });
  expect(await screen.findByText("Quota reached")).toBeTruthy();
});
it("labels recorded data and renders both scores and missing values", () => {
  const data = structuredClone(fixture) as unknown as Report;
  data.options[0].rain = null;
  render(<Dashboard data={data} back={vi.fn()} activity={vi.fn()} />);
  expect(screen.getByText("Demo fixture")).toBeTruthy();
  expect(screen.getAllByText(/\/ 100/)).toHaveLength(2);
  expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  expect(screen.getByText(data.verdict)).toBeTruthy();
});
it("handles a demo server outage", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<App />);
  fireEvent.click(screen.getByText("Try demo"));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Demo unavailable",
  );
});
