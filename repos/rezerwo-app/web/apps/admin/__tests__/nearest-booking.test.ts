import { describe, expect, it } from "vitest";
import type { Booking } from "@rezerwo/api-client";
import { nearestBookingByRoom } from "../components/nearest-booking";

const now = Date.parse("2026-12-17T12:00:00Z");
let seq = 0;
function booking(roomId: string, startsAt: string, endsAt: string, status: Booking["status"] = "confirmed"): Booking {
  return { id: `b${++seq}`, roomId, roomName: roomId, office: "Warszawa", startsAt, endsAt, title: "", attendees: 1, status };
}

describe("nearestBookingByRoom", () => {
  it("picks the earliest confirmed booking regardless of input order", () => {
    const later = booking("1", "2026-12-19T09:00:00Z", "2026-12-19T10:00:00Z");
    const earlier = booking("1", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z");
    expect(nearestBookingByRoom([later, earlier], now).get("1")).toBe(earlier);
  });

  it("skips cancelled bookings even when they are earlier", () => {
    const cancelled = booking("1", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", "cancelled");
    const confirmed = booking("1", "2026-12-19T09:00:00Z", "2026-12-19T10:00:00Z");
    expect(nearestBookingByRoom([cancelled, confirmed], now).get("1")).toBe(confirmed);
  });

  it("counts a booking in progress and ignores one that ends exactly now", () => {
    const ended = booking("1", "2026-12-17T11:00:00Z", "2026-12-17T12:00:00Z");
    const running = booking("1", "2026-12-17T11:30:00Z", "2026-12-17T12:30:00Z");
    const upcoming = booking("1", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z");
    expect(nearestBookingByRoom([ended, upcoming], now).get("1")).toBe(upcoming);
    expect(nearestBookingByRoom([upcoming, running, ended], now).get("1")).toBe(running);
  });

  it("counts a booking starting exactly now", () => {
    const starting = booking("1", "2026-12-17T12:00:00Z", "2026-12-17T13:00:00Z");
    expect(nearestBookingByRoom([starting], now).get("1")).toBe(starting);
  });

  it("has no entry for rooms with only past or cancelled bookings, or none", () => {
    const result = nearestBookingByRoom([
      booking("1", "2026-12-10T09:00:00Z", "2026-12-10T10:00:00Z"),
      booking("2", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", "cancelled"),
    ], now);
    expect(result.has("1")).toBe(false);
    expect(result.has("2")).toBe(false);
    expect(result.has("3")).toBe(false);
  });

  it("selects independently per room", () => {
    const a = booking("1", "2026-12-19T09:00:00Z", "2026-12-19T10:00:00Z");
    const b = booking("2", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z");
    const result = nearestBookingByRoom([a, b], now);
    expect(result.get("1")).toBe(a);
    expect(result.get("2")).toBe(b);
  });

  it("compares instants, not strings, across offset formats", () => {
    // "2026-12-18T09:30:00+00:00" sorts after "2026-12-18T09:30:00Z"-style strings lexically but the instants decide.
    const zulu = booking("1", "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z");
    const offset = booking("1", "2026-12-18T09:30:00+00:00", "2026-12-18T10:30:00+00:00");
    const shifted = booking("1", "2026-12-18T10:15:00+02:00", "2026-12-18T11:00:00+02:00");
    expect(nearestBookingByRoom([zulu, offset], now).get("1")).toBe(offset);
    expect(nearestBookingByRoom([zulu, offset, shifted], now).get("1")).toBe(shifted);
  });
});
