import React from "react";
import { render, screen, within, waitFor, fireEvent, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const offices = [
  { id: 1, code: "WAW", name: "Warszawa", time_zone: "Europe/Warsaw", opens_at: "08:00", closes_at: "18:00" },
  { id: 2, code: "LIS", name: "Lisboa", time_zone: "Europe/Lisbon", opens_at: "08:00", closes_at: "18:00" },
];
const room = (id: number, office_id: number, name: string) => ({ id, office_id, name, capacity: 4, hourly_rate_minor: 4000, equipment: null, is_active: true, weekly_booking_count: 0 });
const rooms = [room(1, 1, "Wisła"), room(2, 1, "Odra"), room(5, 1, "Pilica"), room(4, 1, "Narew"), room(7, 2, "Tejo"), room(8, 2, "Douro")];
const b = (id: number, room_id: number, starts: string, ends: string, status = "confirmed") => ({ id, room_id, title: "Spotkanie", attendees_count: 2, starts_at_utc: starts, ends_at_utc: ends, status });
const bookings = [
  b(1, 1, "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z"),
  b(2, 1, "2026-12-17T08:00:00Z", "2026-12-17T09:00:00Z", "cancelled"),
  b(3, 2, "2026-12-18T11:00:00+00:00", "2026-12-18T12:00:00+00:00"),
  b(4, 5, "2026-12-19T09:00:00Z", "2026-12-19T10:00:00Z"),
  b(5, 4, "2026-12-16T09:00:00Z", "2026-12-16T10:00:00Z"),
  b(6, 7, "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z"),
  b(7, 8, "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z", "cancelled"),
];

function stubApi(data = { offices, rooms, bookings }) {
  vi.stubEnv("NEXT_PUBLIC_API_MODE", "api");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:5078");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/offices")) return json(data.offices);
    if (url.endsWith("/rooms")) return json(data.rooms);
    if (url.includes("/bookings")) return json(data.bookings);
    return new Response("not found", { status: 404 });
  }));
}

async function renderAdmin() {
  vi.resetModules();
  const { default: AdminPage } = await import("../components/AdminPage");
  render(<AdminPage />);
}

function roomsTable() {
  const card = screen.getByRole("heading", { name: "Sale biura" }).closest("section")!;
  return within(card).getByRole("table");
}
function nearestCell(name: string) {
  const row = within(roomsTable()).getByRole("row", { name: new RegExp(name) });
  return within(row).getAllByRole("cell")[4];
}

describe("admin page", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-17T12:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("shows the two manager screens", async () => {
    await renderAdmin();
    expect(screen.getByRole("heading", { name: "Sale biura" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rezerwacje biura" })).toBeInTheDocument();
  });

  it("adds the nearest booking column as the last column of the rooms table", async () => {
    await renderAdmin();
    expect(within(roomsTable()).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Sala", "Pojemność", "Stawka", "Wyposażenie", "Najbliższa rezerwacja"]);
  });

  it("shows the nearest confirmed booking in office time, and 'brak' otherwise", async () => {
    stubApi();
    await renderAdmin();
    await waitFor(() => expect(nearestCell("Wisła")).toHaveTextContent("18 gru, 10:00–11:00"));
    expect(nearestCell("Odra")).toHaveTextContent("18 gru, 12:00–13:00");
    expect(nearestCell("Pilica")).toHaveTextContent("19 gru, 10:00–11:00");
    expect(nearestCell("Narew")).toHaveTextContent("brak");
  });

  it("uses the Lisbon office time zone after switching office and ignores cancelled bookings", async () => {
    stubApi();
    await renderAdmin();
    await waitFor(() => expect(nearestCell("Wisła")).toHaveTextContent("18 gru"));
    fireEvent.click(screen.getByRole("button", { name: "Lizbona" }));
    expect(nearestCell("Tejo")).toHaveTextContent("18 gru, 10:00–11:00");
    expect(nearestCell("Douro")).toHaveTextContent("brak");
  });

  it("uses the office time zone from the API rather than the browser's", async () => {
    stubApi({ offices: [offices[0], { ...offices[1], time_zone: "Asia/Tokyo" }], rooms, bookings });
    await renderAdmin();
    await waitFor(() => expect(nearestCell("Wisła")).toHaveTextContent("18 gru"));
    fireEvent.click(screen.getByRole("button", { name: "Lizbona" }));
    expect(nearestCell("Tejo")).toHaveTextContent("18 gru, 19:00–20:00");
  });

  it("does not refresh the value as time passes", async () => {
    stubApi();
    await renderAdmin();
    await waitFor(() => expect(nearestCell("Wisła")).toHaveTextContent("18 gru, 10:00–11:00"));
    act(() => { vi.setSystemTime(new Date("2026-12-18T09:30:00Z")); });
    fireEvent.click(screen.getByRole("button", { name: "Lizbona" }));
    fireEvent.click(screen.getByRole("button", { name: "Warszawa" }));
    expect(nearestCell("Wisła")).toHaveTextContent("18 gru, 10:00–11:00");
  });

  it("keeps the error message when the data cannot be fetched", async () => {
    stubApi();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    await renderAdmin();
    expect(await screen.findByRole("alert")).toHaveTextContent("Nie udało się pobrać danych biura.");
  });
});
